import { chromium } from 'playwright'
import { build, preview } from 'vite'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { write } from 'xlsx'
import { makeBook } from '../src/sheets.js'

const data = JSON.parse(readFileSync('src/demo.json', 'utf8'))
const url = 'http://127.0.0.1:4174/'
const backend = 'https://mock.invalid'
const config = {
  envDir: false,
  logLevel: 'error',
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(backend),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
      'sb_publishable_test_only',
    ),
  },
  build: { outDir: 'dist-test' },
}
await build(config)
const server = await preview({
  ...config,
  preview: { port: 4174, host: '127.0.0.1', strictPort: true },
})
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
})
try {
  const context = await browser.newContext()
  context.setDefaultTimeout(5000)
  const errors = []
  const requests = []
  let lessons = [],
    member = false,
    owner = false,
    accounts = [],
    offline = false
  const local = async (p) => {
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/*', async (route) => {
      const req = route.request(),
        u = new URL(req.url())
      if (req.url().startsWith(url)) return route.continue()
      if (u.origin !== backend) {
        errors.push(u.origin)
        return route.abort()
      }
      const path = u.pathname.replace('/rest/v1/', '')
      const method = req.method()
      const json = (data, status = 200) =>
        route.fulfill({
          status,
          json: data,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-headers': '*',
          },
        })
      requests.push({ path, method, url: req.url(), body: req.postData() })
      if (offline) return json({ message: 'Offline' }, 400)
      if (path === '/auth/v1/token') {
        const { password } = req.postDataJSON()
        if (password === 'incorrect')
          return json(
            { error_code: 'invalid_credentials', msg: 'invalid_credentials' },
            400,
          )
        return json({
          access_token: 'fake.session.only',
          refresh_token: 'local',
          user: { id: 'test' },
          expires_in: 3600,
          token_type: 'bearer',
        })
      }
      if (path === '/functions/v1/manage-admins') {
        if (!owner) return json({ code: 'owner' }, 403)
        const body = req.postDataJSON()
        if (body.action === 'list')
          return json({
            accounts,
            owner: { display_name: 'Owner', email: 'owner@example.test' },
          })
        if (body.action === 'details')
          return json({
            account: {
              ...accounts[0],
              updated_at: 'stamp',
              created_at: '2026-12-28T01:00:00Z',
              last_sign_in_at: null,
            },
          })
        if (body.action === 'update') {
          if (body.email === 'used@example.test')
            return json({ code: 'duplicate' }, 422)
          if (body.id !== 'new' || body.updated_at !== 'stamp')
            return json({ code: 'account' }, 409)
          accounts[0].email = body.email
          accounts[0].display_name = body.name
        }
        if (body.action === 'create')
          accounts.push({
            id: 'new',
            email: body.email,
            display_name: body.name,
            enabled: true,
          })
        if (body.action === 'setAccess') accounts[0].enabled = body.enabled
        if (body.action === 'delete') accounts = []
        return json({ ok: true })
      }
      if (path === 'admin_users')
        return json(member ? [{ user_id: 'test', is_super_admin: owner }] : [])
      if (path === 'lessons' && method === 'GET')
        return json(
          lessons.map(({ words, ...l }) => ({
            ...l,
            vocabulary: [{ count: l.is_open || member ? words.length : 0 }],
          })),
        )
      if (path === 'vocabulary')
        return json(
          lessons
            .filter(
              (l) =>
                u.searchParams.get('lesson_id').includes(l.id) &&
                (l.is_open || member),
            )
            .flatMap((l) => l.words),
        )
      if (path === 'lessons' && method === 'DELETE') {
        const index = lessons.findIndex(
          (l) =>
            'eq.' + l.id === u.searchParams.get('id') &&
            'eq.' + l.updated_at === u.searchParams.get('updated_at'),
        )
        if (index < 0) return json({ code: 'PGRST116' }, 406)
        const [removed] = lessons.splice(index, 1)
        return json({ id: removed.id })
      }
      const body = req.postDataJSON()
      if (path === 'lessons' && method === 'PATCH') {
        const l = lessons.find((l) => 'eq.' + l.id === u.searchParams.get('id'))
        Object.assign(l, body)
        return json({ id: l.id })
      }
      if (path === 'rpc/import_new_lesson') {
        lessons.push({
          id: String(lessons.length),
          title: body.p_title,
          sort_order: 0,
          is_open: false,
          words: body.p_rows,
          updated_at: new Date().toISOString(),
        })
        return json('id')
      }
      if (
        path === 'rpc/update_lesson' ||
        path === 'rpc/import_lesson_revision'
      ) {
        const l = lessons.find((l) => l.id === body.p_id)
        if (path === 'rpc/import_lesson_revision') l.title = body.p_title
        l.words = body.p_rows
        return json(l.id)
      }
      errors.push(path)
      return json({}, 400)
    })
  }
  const a = await context.newPage()
  await local(a)
  await a.goto(url)
  await a.getByText('Chưa có buổi học.').waitFor()
  const big = structuredClone(data[0])
  big.words = Array.from({ length: 53 }, (_, i) => ({
    ...big.words[0],
    word: 'word-' + i,
    id: 'test' + i,
  }))
  big.words.push({ ...big.words[0], id: 'duplicate' })
  big.words[1].word = "don't give up"
  big.words[2].word = 'internationalization'
  lessons = [big, structuredClone(data[1])]
  await a.reload()
  await a.locator('.tile').first().click()
  await a.getByText('1 buổi · 53 từ').waitFor()
  assert.equal(await a.inputValue('#size'), '53')
  await a.click('#less')
  assert.equal(await a.inputValue('#size'), '52')
  await a.click('#more')
  assert.equal(await a.inputValue('#size'), '53')
  await a.fill('#size', '3')
  await a.click('#start')
  await a.getByText(/1 \/ 3$/).waitFor()
  const beforeWriting = requests.length
  await a.locator('#writing').waitFor()
  assert.ok(await a.evaluate(() => document.activeElement.id === 'writing'))
  await a.keyboard.type('word-0')
  await a.getByText('Chính xác!', { exact: true }).waitFor()
  await a.click('#flip')
  await a.click('#easy')
  await a.fill('#writing', 'dontgiveup')
  await a.getByText('Chính xác!', { exact: true }).waitFor()
  await a.waitForFunction(() => document.querySelector('#writing').value === '')
  await a.fill('#writing', "don't give up")
  await a.getByText('Chính xác!', { exact: true }).waitFor()
  await a.click('#flip')
  await a.click('#easy')
  await a.setViewportSize({ width: 320, height: 700 })
  await a.fill('#writing', 'internat')
  assert.equal(await a.locator('.writingSlot').count(), 20)
  assert.ok(await a.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.equal(requests.length, beforeWriting)
  await a.setViewportSize({ width: 1280, height: 800 })
  await a.click('#end')
  assert.equal(await a.locator('#writing').count(), 0)
  await a.click('#all')
  await a.getByText('2 buổi · 58 từ').waitFor()
  assert.equal(await a.inputValue('#size'), '58')
  await a.click('#quiz')
  assert.equal(await a.inputValue('#size'), '10')
  await a.fill('#size', '2')
  await a.click('#study')
  assert.equal(await a.inputValue('#size'), '58')
  await a.fill('#size', '1')
  await a.locator('.tile').last().click()
  await a.getByText('1 buổi · 53 từ').waitFor()
  assert.equal(await a.inputValue('#size'), '53')
  await a.click('#start')
  await a.getByText(/1 \/ 53$/).waitFor()
  lessons = structuredClone(data)
  lessons[1].is_open = false
  await a.reload()
  await a.locator('.tile').first().waitFor()
  assert.ok(await a.locator('.tile input').last().isDisabled())
  offline = true
  await a.click('#all')
  await a.locator('#retry').waitFor()
  offline = false
  lessons[1].is_open = true
  await a.click('#retry')
  await a.click('#all')
  await a.getByText('2 buổi · 10 từ').waitFor()
  lessons[1].is_open = false
  await a.click('#start')
  await a.getByText('1 buổi · 5 từ').waitFor()
  lessons[1].is_open = true
  await a.reload()
  await a.click('#all')
  await a.click('#quiz')
  await a.selectOption('#kind', 'vi')
  await a.click('#start')
  const before = requests.length
  for (const answer of ['apply', 'recruit', 'hire', 'interview', 'applicant']) {
    await a.fill('#answer', answer)
    await a.click('#next')
  }
  assert.equal(requests.length, before)
  lessons[1].is_open = false
  await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await a.getByText(/5\/5 câu đúng/).waitFor()
  await a.click('#return')
  await a.click('#end')
  await a.click('#all')
  await a.click('#quiz')
  await a.selectOption('#kind', 'vi')
  await a.fill('#minutes', '1')
  await a.clock.install()
  await a.click('#start')
  await a.fill('#answer', 'apply')
  await a.clock.fastForward(61000)
  await a.getByText(/1\/5 câu đúng/).waitFor()
  assert.ok(
    requests.every(
      (r) =>
        r.method === 'GET' &&
        !r.body &&
        !r.url.includes('apply') &&
        ['lessons', 'vocabulary'].includes(r.path),
    ),
  )
  assert.equal(
    await a.evaluate(() => localStorage.length + sessionStorage.length),
    0,
  )
  await a.close()
  console.log(
    'OK: empty, locked, offline/retry, 10 → 5, timer, read-only requests',
  )
  const p = await context.newPage()
  await local(p)
  await p.setViewportSize({ width: 375, height: 800 })
  await p.goto(url + 'admin.html')
  await p.locator('#login').waitFor()
  await p.fill('#email', 'example@example.test')
  await p.fill('#password', 'incorrect')
  await p.click('#reveal')
  assert.equal(await p.getAttribute('#password', 'type'), 'text')
  await p.click('#reveal')
  await p.click('#signIn button.wide')
  await p.locator('#loginError:visible').waitFor()
  assert.equal(await p.inputValue('#password'), '')
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  await p.fill('#password', 'mock password only')
  await p.click('#signIn button.wide')
  await p.getByText(/chưa được cấp quyền/).waitFor()
  assert.equal(await p.locator('input').count(), 0)
  lessons = []
  member = true
  await p.reload()
  p.on('dialog', async (d) => {
    if (d.type() !== 'confirm') errors.push(d.message())
    await d.accept()
  })
  const book = await makeBook(
    data.map((l) => ({ title: l.title, rows: l.words })),
  )
  const upload = async () =>
    p.setInputFiles('input[type=file]', {
      name: 'example.xlsx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: write(book, { type: 'buffer', bookType: 'xlsx' }),
    })
  await upload()
  await p.fill('#title1', 'Văn phòng mới')
  for (let i = 0; i < 2; i++) {
    await p.click('#compare0')
    await p.getByText(/Thêm 5 · Sửa 0 · Loại bỏ 0/).waitFor()
    await p.click('#save0')
    await p.locator('#lock' + i).waitFor()
  }
  assert.ok(lessons.every((l) => !l.is_open))
  assert.equal(lessons[1].title, 'Văn phòng mới')
  await p.click('#rename1')
  await p.fill('dialog input', 'Văn phòng')
  await p.click('#confirm')
  await p.getByText(/Đã đổi tên/).waitFor()
  assert.equal(lessons[1].title, 'Văn phòng')
  await p.click('#lock0')
  await p.getByText('Khóa buổi').waitFor()
  if (existsSync('private')) {
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: 'private/admin-mobile.png', fullPage: true })
    await p.setViewportSize({ width: 1280, height: 850 })
    await p.screenshot({ path: 'private/admin.png', fullPage: true })
    await p.setViewportSize({ width: 375, height: 800 })
  }
  await p.click('#edit0')
  await p.click('#show0')
  await p.click('#flip')
  await p.getByText('ứng tuyển · nộp đơn').waitFor()
  await p.click('#change0')
  await p.locator('#form0 input').nth(2).fill('nộp đơn')
  await p.click('#form0 button')
  await p.getByText(/Đã cập nhật A01/).waitFor()
  assert.deepEqual(lessons[0].words[0].meaning_vi, ['nộp đơn'])
  await upload()
  await p.click('#compare0')
  await p.getByText(/Thêm 0 · Sửa 1 · Loại bỏ 0/).waitFor()
  await p.fill('#title0', 'Tuyển dụng mới')
  assert.equal(await p.locator('#save0').count(), 0)
  await p.click('#compare0')
  await p.click('#save0')
  await p.getByText(/Đã lưu Tuyển dụng/).waitFor()
  assert.equal(lessons.length, 2)
  assert.equal(lessons[0].words.length, 5)
  assert.equal(lessons[0].title, 'Tuyển dụng mới')
  await p.fill('#search', 'Văn phòng')
  assert.equal(await p.locator('.lesson:visible').count(), 1)
  await p.fill('#search', '')
  await p.click('#delete1')
  await p.click('#cancel')
  assert.equal(lessons.length, 2)
  await p.click('#delete1')
  await p.click('#confirm')
  await p.getByText(/Đã xóa buổi/).waitFor()
  assert.equal(lessons.length, 1)
  assert.equal(lessons[0].title, 'Tuyển dụng mới')
  await p.click('#compare0')
  await p.click('#save0')
  await p.getByText(/Đã lưu Văn phòng/).waitFor()
  assert.equal(lessons.length, 2)
  const downloaded = p.waitForEvent('download')
  await p.click('#export')
  assert.equal((await downloaded).suggestedFilename(), 'learn-english.xlsx')
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.equal(await p.locator('#accounts').count(), 0)
  owner = true
  await p.reload()
  await p.click('#accounts')
  await p.getByText('Chưa có Admin khác.').waitFor()
  await p.fill('#displayName', 'Thầy Nam <b>')
  await p.fill('#email', 'nam@example.test')
  await p.fill('#password', 'fake test password')
  await p.click('#newAdmin button.wide')
  await p.getByText('Thầy Nam <b>').waitFor()
  assert.equal(await p.inputValue('#password'), '')
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  if (existsSync('private')) {
    await p.screenshot({ path: 'private/accounts.png', fullPage: true })
  }
  await p.click('#access0')
  await p.getByText('Đã thu hồi', { exact: true }).waitFor()
  await p.click('#ownerProfile')
  assert.equal(await p.locator('#profileEmail').isEditable(), false)
  assert.equal(await p.locator('#saveProfile').count(), 0)
  await p.click('#closeProfile')
  await p.getByText('Thầy Nam <b>').click()
  await p.getByText('Chưa đăng nhập').waitFor()
  assert.equal(await p.inputValue('#profileEmail'), 'nam@example.test')
  assert.equal(await p.inputValue('#profileName'), 'Thầy Nam <b>')
  await p.fill('#profileName', 'Canceled')
  await p.keyboard.press('Escape')
  await p.click('#profile0')
  assert.equal(await p.inputValue('#profileName'), 'Thầy Nam <b>')
  await p.fill('#profileName', 'Cô Lan')
  await p.fill('#profileEmail', 'used@example.test')
  await p.click('#saveProfile')
  await p.getByText(/Email đã có tài khoản/).waitFor()
  await p.fill('#profileEmail', 'lan@example.test')
  await p.click('#saveProfile')
  await p.getByText('Đã cập nhật tài khoản Cô Lan.').waitFor()
  const edits = () =>
    requests.filter(
      (r) =>
        r.path === '/functions/v1/manage-admins' &&
        JSON.parse(r.body).action === 'update',
    )
  assert.ok(!('password' in JSON.parse(edits().at(-1).body)))
  assert.equal(accounts[0].enabled, false)
  await p.getByText('lan@example.test', { exact: true }).click()
  await p.check('#resetPassword')
  await p.fill('#profilePassword', 'test value only')
  await p.fill('#repeatPassword', 'mismatch value')
  await p.click('#saveProfile')
  await p.getByText('Hai mật khẩu chưa khớp.').waitFor()
  assert.ok(
    await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth),
  )
  if (existsSync('private')) {
    await p.screenshot({ path: 'private/profile-mobile.png' })
    await p.setViewportSize({ width: 1366, height: 850 })
    await p.screenshot({ path: 'private/profile-desktop.png' })
  }
  await p.fill('#repeatPassword', 'test value only')
  await p.click('#saveProfile')
  await p.locator('dialog').waitFor({ state: 'detached' })
  assert.equal(edits().length, 3)
  assert.equal(JSON.parse(edits().at(-1).body).password, 'test value only')
  assert.equal(accounts[0].enabled, false)
  await p.click('#profile0')
  assert.equal(await p.inputValue('#profilePassword'), '')
  await p.click('#closeProfile')
  await p.click('#access0')
  await p.getByText('Đã cấp lại quyền quản trị.').waitFor()
  await p.click('#remove0')
  await p.getByText('Chưa có Admin khác.').waitFor()
  await p.click('#home')
  await p.locator('#export').waitFor()
  assert.equal(accounts.length, 0)
  assert.equal(lessons.length, 2)
  console.log(
    'OK: email login, denied access, owner, create, revoke, restore, remove Admin',
  )
  assert.deepEqual(errors, [])
  console.log(
    'OK: simulated API, guest, member, admin import ×2, toggle, preview, edit, diff, update, export',
  )
} finally {
  await browser.close()
  await server.close()
}
