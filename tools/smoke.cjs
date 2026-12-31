const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { existsSync } = require('node:fs')
const base = 'http://127.0.0.1:4173/'
async function run() {
  const { preview } = await import('vite')
  const server = await preview({
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  })
  let browser
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
    })
    const c = await browser.newContext()
    c.setDefaultTimeout(5000)
    const errors = []
    c.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
    c.on('request', (r) => {
      if (!r.url().startsWith(base) || r.method() !== 'GET')
        errors.push(r.method() + ' ' + r.url())
    })
    const a = await c.newPage(),
      b = await c.newPage()
    await b.setViewportSize({ width: 375, height: 812 })
    for (const [n, p] of [a, b].entries()) {
      await p.goto(base)
      await p.locator('.tile').first().click()
      await p.getByText('1 buổi · 5 từ').waitFor()
      await p.evaluate(() => document.fonts.ready)
      if (existsSync('private'))
        await p.screenshot({
          path: 'private/home' + n + '.png',
          fullPage: true,
        })
      assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
    }
    await a.click('#all')
    await a.getByText('2 buổi · 10 từ').waitFor()
    await a.click('#quiz')
    await a.selectOption('#kind', 'vi')
    await a.fill('#size', '5')
    await a.click('#start')
    await b.click('#start')
    assert.equal(await a.locator('#writing').count(), 0)
    const writing = b.locator('#writing')
    await writing.click()
    assert.equal(await b.locator('.writingSlot').count(), 5)
    await b.keyboard.type('az')
    assert.equal(await b.locator('.writingSlot.mistake').textContent(), 'z')
    await b.keyboard.press('Backspace')
    await b.keyboard.type('Pply')
    await b.getByText('Chính xác!', { exact: true }).waitFor()
    await b.waitForFunction(
      () => document.querySelector('#writing').value === '',
    )
    assert.ok(await writing.evaluate((el) => el === document.activeElement))
    assert.equal(await b.locator('.writingSlot:not(:empty)').count(), 0)
    await writing.fill('wrong')
    await b.getByText('Chưa đúng, thử lại nhé!').waitFor()
    await b.waitForFunction(
      () => document.querySelector('#writing').value === '',
    )
    await writing.fill('apply')
    await b.keyboard.type('ap')
    assert.equal(await writing.inputValue(), 'ap')
    assert.ok(await b.evaluate(() => document.body.scrollWidth <= innerWidth))
    if (existsSync('private'))
      await b.screenshot({ path: 'private/writing.png', fullPage: true })
    await b.click('#flip')
    assert.equal(await writing.inputValue(), 'ap')
    await writing.fill('apply')
    await b
      .locator('#meaning')
      .getByText(/ứng tuyển/)
      .waitFor()
    await b.click('#hard')
    await b.locator('h1').getByText('recruit').waitFor()
    assert.equal(await writing.inputValue(), '')
    assert.equal(await b.locator('.writingSlot').count(), 7)
    await b.click('#back')
    await b.click('#resume')
    await b.locator('h1').getByText('recruit').waitFor()
    for (const answer of [
      'apply',
      'recruit',
      'hire',
      'interview',
      'applicant',
    ]) {
      assert.equal(await a.locator('.response').count(), 0)
      await a.fill('#answer', answer)
      await a.click('#next')
    }
    await a.getByText(/5\/5 câu đúng/).waitFor()
    await a.click('#return')
    await a.getByText('1 bài', { exact: true }).waitFor()
    await b.click('#end')
    await b.getByText('0 bài', { exact: true }).waitFor()
    await a.getByText('1 bài', { exact: true }).waitFor()
    await a.click('#start')
    for (let i = 0; i < 5; i++) await a.click('#next')
    await a.getByText(/0\/5 câu đúng/).waitFor()
    await a.click('#wrong0')
    await a.locator('form').waitFor()
    await a.reload()
    await a.getByText('0 bài', { exact: true }).waitFor()
    await a.click('#all')
    await a.click('#start')
    await a.evaluate(() =>
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      ),
    )
    await a.getByText('0 buổi · 0 từ').waitFor()
    await a.click('#all')
    await a.evaluate(() => {
      if (window.speechSynthesis) speechSynthesis.getVoices = () => []
    })
    await a.selectOption('#kind', 'audio')
    await a.click('#start')
    await a.getByText(/Thiếu giọng tiếng Anh/).waitFor()
    await a.goto(base + 'admin.html')
    await a.getByText(/Chưa kết nối Supabase/).waitFor()
    await a.goBack()
    await a.getByText('0 buổi · 0 từ').waitFor()
    for (const p of [a, b])
      assert.equal(
        await p.evaluate(
          async () =>
            localStorage.length +
            sessionStorage.length +
            (await indexedDB.databases()).length,
        ),
        0,
      )
    // Concurrent students take identical quizzes in separate tabs.
    await Promise.all(
      [a, b].map(async (p, i) => {
        await p.click('#end')
        await p.locator('.tile').first().click()
        await p.click('#quiz')
        await p.selectOption('#kind', 'vi')
        await p.fill('#size', '1')
        await p.click('#start')
        await p.fill('#answer', i ? 'other tab' : 'apply')
        await p.click('#next')
        await p.getByText(i ? /0\/1 câu đúng/ : /1\/1 câu đúng/).waitFor()
      }),
    )
    await b.click('#end')
    await a.getByText(/1\/1 câu đúng/).waitFor()
    await b.getByText('0 bài', { exact: true }).waitFor()
    await b.close()
    const reopened = await c.newPage()
    await reopened.goto(base)
    await reopened.getByText('0 bài', { exact: true }).waitFor()
    assert.equal(await reopened.locator('input:checked').count(), 0)
    const mobile = await c.newPage()
    await mobile.setViewportSize({ width: 320, height: 740 })
    await mobile.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', {
        value: {
          getVoices: () => [{ lang: 'en-US', localService: true }],
          cancel: () => {},
          speak: (u) => (window.spoken = [u.text, u.rate]),
        },
      })
      window.SpeechSynthesisUtterance = class {
        constructor(text) {
          this.text = text
        }
      }
    })
    await mobile.goto(base)
    for (const type of [
      'en',
      'gap',
      'choice',
      'definition',
      'cloze',
      'audio',
      'listen',
      'pairs',
      'scramble',
      'mix',
    ]) {
      await mobile.click('#all')
      await mobile.click('#quiz')
      await mobile.selectOption('#kind', type)
      await mobile.fill('#size', type === 'pairs' ? '4' : '1')
      await mobile.click('#start')
      await mobile.locator('form').waitFor()
      if (['audio', 'listen'].includes(type)) {
        await mobile.click('#slow')
        assert.deepEqual(await mobile.evaluate(() => window.spoken), [
          'apply',
          0.7,
        ])
      }
      if (type === 'pairs') {
        const meanings = ['ứng tuyển', 'tuyển dụng', 'thuê', 'phỏng vấn']
        for (const [index, meaning] of meanings.entries())
          await mobile
            .locator('select')
            .nth(index)
            .selectOption({ label: meaning })
      } else if (await mobile.locator('input[type=radio]').count()) {
        await mobile.getByText('ứng tuyển', { exact: true }).click()
      } else await mobile.fill('#answer', type === 'en' ? 'nộp đơn' : 'apply')
      assert.ok(
        await mobile.evaluate(() => document.body.scrollWidth <= innerWidth),
      )
      await mobile.click('#next')
      await mobile.getByText(/câu đúng · 100%/).waitFor()
      await mobile.click('#end')
    }
    assert.deepEqual(errors, [])
    console.log(
      'OK: desktop + mobile, 2 tabs, retry, 5/5 and 0/5, reset, F5, pageshow, Back, no student writes',
    )
  } finally {
    await browser?.close()
    await server.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exit(1)
})
