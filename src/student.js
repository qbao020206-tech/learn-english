import { app, catalog, getWords, esc, icon, $, cardBody, db } from './shared.js'
import { merge, generate, modes, correct, question, shuffle } from './logic.js'
import { addWritingPractice } from './writing.js'

const synth = window.speechSynthesis
const voice = () =>
  synth?.getVoices().find((v) => /^en(-|_|$)/i.test(v.lang) && v.localService)
voice()
const keys = (w) => w.sources.map((s) => s.id + '@' + (s.revision || 1))
const unique = (items) => [...new Set(items)]
let lessons,
  selected,
  cache,
  words,
  history,
  progress,
  round,
  screen,
  notice,
  settings,
  busy
let stopWriting,
  epoch = 0,
  timer
const count = (l) => l.vocabulary?.[0]?.count || 0
const allWords = () => merge([...cache.values()].flat())
const total = (r) => r.pages.flat().length
const right = (rows) => rows.filter((x) => x.ok).length
const percentage = (rows) =>
  rows.length ? Math.round((right(rows) * 100) / rows.length) : 0
const title = (id) => lessons.find((l) => l.id === id)?.title || ''
const bind = (id, fn) => {
  const b = $('#' + id)
  if (b) b.onclick = fn
}
const alertBox = () =>
  notice ? `<div class="notice" role="status">${esc(notice)}</div>` : ''
const back = () =>
  `<button class="text" id="back">${icon('ChevronLeft')}Chọn buổi</button>`
function display(html) {
  stopWriting?.()
  stopWriting = undefined
  synth?.cancel()
  clearInterval(timer)
  app.innerHTML = html
  bind('back', () => sync(home))
  bind('end', reset)
  bind('results', () => sync(results))
  bind('resume', () => sync(() => (round ? render() : home())))
}
function reset() {
  ++epoch
  busy = false
  lessons = []
  selected = new Set()
  cache = new Map()
  words = []
  history = []
  progress = new Map()
  round = null
  notice = ''
  settings = {
    quiz: false,
    type: 'cards',
    testType: 'mix',
    quizSize: 10,
    practiceSize: null,
    minutes: 0,
    random: false,
  }
  screen = 'home'
  display('Đang tải buổi học…')
  sync(home)
}
function track(q, ok) {
  for (const key of keys(q.w)) {
    const item = progress.get(key) || { events: [] }
    item.review = !ok
    item.events.push({ type: q.type, ok })
    progress.set(key, item)
  }
}
function seen(w) {
  return keys(w).some((k) => progress.has(k))
}
function review(w) {
  return keys(w).some((k) => progress.get(k)?.review)
}
function available() {
  words = merge(
    lessons
      .filter((l) => selected.has(l.id))
      .flatMap((l) => cache.get(l.id) || []),
  )
}
function prune() {
  const live = new Map(
    [...cache.values()].flat().map((w) => [w.id + '@' + (w.revision || 1), w]),
  )
  for (const k of progress.keys()) if (!live.has(k)) progress.delete(k)
  const match = (w) =>
    merge(
      keys(w)
        .map((k) => live.get(k))
        .filter(Boolean),
    )[0]
  // Keep only surviving sources, even when a word occurred in several lessons.
  for (const h of history) {
    h.rows = h.rows.filter((q) => match(q.w))
    const pool = h.rows.map((q) => match(q.w))
    for (const [i, q] of h.rows.entries()) {
      q.w = pool[i]
      if (
        [
          'vi',
          'en',
          'audio',
          'choice',
          'listen',
          'definition',
          'cloze',
        ].includes(q.type)
      ) {
        const fresh = question(q.w, q.type, pool, true)
        q.accepted = fresh?.type === q.type ? fresh.accepted : q.w.meaning_vi
      }
      delete q.options
    }
  }
  history = history.filter((h) => h.rows.length)
  if (!round) return
  const r = round
  const current = r.pages[r.index]
  r.pool = r.pool.map(match).filter(Boolean)
  const pages = []
  let index = 0
  for (const [i, page] of r.pages.entries()) {
    const remaining = []
    for (const q of page) {
      const w = match(q.w)
      if (!w) continue
      if (!['gap', 'scramble', 'pairs'].includes(q.type)) {
        const fresh = question(w, q.type, r.pool, !!voice())
        if (!fresh) continue
        if (q.type !== fresh.type && q.answer) continue
        Object.assign(q, fresh)
      }
      q.w = w
      remaining.push(q)
    }
    if (remaining.length) {
      pages.push(remaining)
      if (i < r.index) index++
    } else if (page === current) r.feedback = false
  }
  r.pages = pages
  r.index = index
  const valid = new Set(pages.flat())
  r.rows = r.rows.filter((q) => valid.has(q))
  if (!pages.length) {
    round = null
    notice = 'Không còn câu hợp lệ. Lượt này đã hủy.'
  } else if (!pages[index]) finish()
}
async function sync(next, load = false) {
  const ticket = ++epoch
  busy = true
  app.inert = true
  clearInterval(timer)
  synth?.cancel()
  try {
    const fresh = await catalog()
    if (ticket !== epoch) return
    const ids = new Set(fresh.filter((l) => l.is_open).map((l) => l.id))
    const removed = [...selected].filter((id) => !ids.has(id))
    const changed = new Set(
      [...cache.keys()].filter(
        (id) =>
          !ids.has(id) ||
          fresh.find((l) => l.id === id)?.updated_at !==
            lessons.find((l) => l.id === id)?.updated_at,
      ),
    )
    const download = fresh
      .filter(
        (l) =>
          l.is_open &&
          (changed.has(l.id) ||
            (load && selected.has(l.id) && !cache.has(l.id))),
      )
      .map((l) => l.id)
    const batch = download.length ? await getWords(download) : []
    if (ticket !== epoch) return
    lessons = fresh
    for (const id of removed) selected.delete(id)
    for (const id of changed) cache.delete(id)
    for (const id of download)
      cache.set(
        id,
        batch.filter((w) => w.lesson_id === id),
      )
    available()
    if (changed.size || removed.length) {
      settings.practiceSize = null
      notice =
        'Có buổi đã khóa hoặc thay đổi. Đã loại nội dung không còn hợp lệ.'
      const activeTest = round?.quiz
      const oldLatest = history[0]
      prune()
      if (activeTest && !round)
        return history.length && history[0] !== oldLatest ? results() : home()
      if (load) return home()
    }
    if (round?.deadline && Date.now() >= round.deadline) {
      finish()
      return results()
    }
    next()
  } catch (e) {
    if (ticket !== epoch) return
    console.error('Không thể tải dữ liệu', e.code || e.name)
    display(
      `<section class="box"><h2>Tạm dừng</h2><p>Không tải được dữ liệu. Kiểm tra kết nối để tiếp tục phiên này.</p><button id="retry">Thử lại</button></section>`,
    )
    bind('retry', () => sync(next, load))
  } finally {
    if (ticket === epoch) {
      busy = false
      app.inert = false
    }
  }
}
const header = $('header .frame')
header.insertAdjacentHTML(
  'beforeend',
  `<button class="end" id="end">${icon('LogOut')}Kết thúc phiên</button>`,
)
if (db) $('#mode').hidden = true
function stats() {
  const loaded = allWords()
  const learned = loaded.filter(seen)
  const events = learned.flatMap(
    (w) =>
      keys(w)
        .map((k) => progress.get(k))
        .find(Boolean)?.events || [],
  )
  const pct = percentage(events)
  const bySkill = unique(events.map((e) => e.type))
    .map((type) => {
      const scores = events.filter((e) => e.type === type)
      return `<p>${modes[type]} · ${right(scores)}/${scores.length}</p>`
    })
    .join('')
  const goal = Math.min(5, loaded.length || 5)
  return `<aside class="box"><h2>${icon('Trophy')}Phiên học của bạn</h2>
 <div class="summary"><div class="ring" style="--pct:${pct}%"><b>${pct}%</b></div><div><b>Tỷ lệ đúng</b><br><small>${right(events)} / ${events.length} lượt trả lời</small></div></div>
 <div class="metrics"><div>${icon('BookOpen')}Đã học <b>${learned.length} / ${loaded.length} từ</b></div>
 <div>${icon('RotateCcw')}Cần ôn <b>${learned.filter(review).length} từ</b></div>
 <div>${icon('ClipboardList')}Kiểm tra <b>${history.length} bài</b></div></div>
 ${bySkill ? `<details><summary>Theo kỹ năng</summary>${bySkill}</details>` : ''}
 ${learned.some(review) ? '<button id="review">Ôn từ chưa nhớ</button>' : ''}
 <div class="milestone"><b>${learned.length >= goal ? 'Đã đạt mục tiêu!' : `Mục tiêu đầu tiên · ${goal} từ`}</b>
 <div aria-label="Đã học ${learned.length} từ">${Array.from({ length: goal }, (_, i) => `<span class="${i < learned.length ? 'earned' : ''}">${icon('Star')}</span>`).join('')}</div></div>
 <button id="results" class="alt wide">${icon('History')}Lịch sử kiểm tra</button>
 <p class="hint">Tiến độ chỉ có trong tab này. Tải lại trang hoặc kết thúc phiên sẽ xóa tiến độ.</p></aside>`
}
function home() {
  screen = 'home'
  const open = lessons.filter((l) => l.is_open)
  const ready = words.length > 0
  const s = settings
  const kind = s.quiz ? s.testType : s.type
  const limitKey = s.quiz ? 'quizSize' : 'practiceSize'
  const size = Math.min(s[limitKey] ?? words.length, words.length)
  const selectedAll = open.every((l) => selected.has(l.id))
  display(`<section class="hero"><div class="tag">${icon('Sparkles')} GÓC HỌC TỪ VỰNG</div><h1>Hôm nay bạn học gì?</h1><p>Chọn một hoặc nhiều buổi để học cùng lúc.</p></section>
 ${alertBox()}${round ? `<div class="box row"><b>${round.quiz ? 'Bài kiểm tra' : 'Lượt học'} đang làm · ${round.index + 1}/${round.pages.length}</b><button id="resume">Tiếp tục</button></div>` : ''}
 <div class="layout"><div>
 <section class="box"><div class="row"><h2><span class="step">1</span>Chọn buổi học</h2>
 ${open.length ? `<button id="all" class="text">${selectedAll ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</button>` : ''}</div>
 <div class="grid">${
   lessons
     .map(
       (l, i) => `<label class="tile">
 <span class="symbol">${icon(!l.is_open ? 'LockKeyhole' : /tuyển/i.test(l.title) ? 'BriefcaseBusiness' : /văn phòng/i.test(l.title) ? 'Building2' : 'BookOpen')}</span>
 <div><small>BUỔI ${String(i + 1).padStart(2, '0')} · ${l.is_open ? count(l) + ' TỪ' : 'ĐÃ KHÓA'}</small>
 <strong>${esc(l.title)}</strong></div>
 <input type="checkbox" value="${esc(l.id)}" ${selected.has(l.id) ? 'checked' : ''} ${l.is_open ? '' : 'disabled'}></label>`,
     )
     .join('') || '<p>Chưa có buổi học.</p>'
 }</div>
 <div class="row"><span id="selection">Đã chọn <b>${selected.size} buổi · ${words.length} từ</b></span>${selected.size && !ready ? '<small>Chưa có từ để học.</small>' : ''}</div></section>
 <section class="box settings"><h2><span class="step">2</span>Chọn cách học</h2>
 <div class="switch"><button id="study" aria-pressed="${!s.quiz}">${icon('GraduationCap')}Luyện tập</button><button id="quiz" aria-pressed="${s.quiz}">${icon('NotebookPen')}Kiểm tra</button></div>
 <div class="controls">
 <label>Dạng câu hỏi<select id="kind">${Object.entries(modes)
   .filter(([k]) => !s.quiz || k !== 'cards')
   .map(
     ([k, v]) =>
       `<option value="${k}" ${k === kind ? 'selected' : ''}>${v}</option>`,
   )
   .join('')}</select></label>
 <div class="amount"><label for="size">Số ${kind === 'cards' ? 'thẻ' : 'câu'}</label>
 <div class="counter"><button id="less" aria-label="Giảm số lượng">${icon('Minus')}</button><input id="size" required type="number" min="${ready ? 1 : 0}" max="${words.length}" value="${size}" ${ready ? '' : 'disabled'}><button id="more" aria-label="Tăng số lượng">${icon('Plus')}</button></div></div>
 ${s.quiz ? `<label>Phút (0 = tắt)<input id="minutes" type="number" min="0" max="180" value="${s.minutes}"></label>` : ''}</div>
 <div class="row"><label class="check"><input type="checkbox" id="random" ${s.random ? 'checked' : ''}>Trộn thứ tự</label>
 <button id="start" ${ready ? '' : 'disabled'}>${s.quiz ? 'Bắt đầu kiểm tra' : 'Bắt đầu học'}${icon('ArrowRight')}</button></div></section></div>${stats()}</div>`)
  app.querySelectorAll('.tile input').forEach(
    (c) =>
      (c.onchange = () => {
        s.practiceSize = null
        c.checked ? selected.add(c.value) : selected.delete(c.value)
        notice = ''
        sync(home, true)
      }),
  )
  bind('all', () => {
    s.practiceSize = null
    selected = new Set(selectedAll ? [] : open.map((l) => l.id))
    notice = ''
    sync(home, true)
  })
  bind('study', () => {
    if (s.quiz) s.practiceSize = null
    s.quiz = false
    home()
  })
  bind('quiz', () => {
    s.quiz = true
    home()
  })
  $('#kind').onchange = (e) => {
    if (!s.quiz) s.practiceSize = null
    s[s.quiz ? 'testType' : 'type'] = e.target.value
    home()
  }
  $('#random').onchange = (e) => (s.random = e.target.checked)
  const amount = $('#size')
  function limits() {
    $('#less').disabled = !ready || Number(amount.value) <= 1
    $('#more').disabled = !ready || Number(amount.value) >= words.length
  }
  limits()
  amount.oninput = () => {
    if (amount.validity.valid) s[limitKey] = Number(amount.value)
    limits()
  }
  for (const [id, delta] of [
    ['less', -1],
    ['more', 1],
  ])
    bind(id, () => {
      amount.value = Math.min(
        words.length,
        Math.max(1, Number(amount.value) + delta),
      )
      amount.oninput()
    })
  if ($('#minutes'))
    $('#minutes').oninput = (e) => (s.minutes = Number(e.target.value))
  bind('start', () => {
    for (const el of app.querySelectorAll('input[type=number]'))
      if (!el.value || !el.reportValidity()) {
        el.focus()
        return
      }
    start(kind, s.quiz)
  })
  bind('review', () => start('mix', false, allWords().filter(review)))
  tick()
}
function start(type, quiz, subset) {
  if (round && !confirm('Bỏ lượt đang làm để bắt đầu lượt mới?')) return
  notice = ''
  sync(() => {
    const requestedKeys = new Set(subset?.flatMap(keys))
    const pool = subset
      ? allWords().filter((w) => keys(w).some((k) => requestedKeys.has(k)))
      : words
    const requested = subset
      ? pool.length
      : Math.min(
          (quiz ? settings.quizSize : settings.practiceSize) ?? pool.length,
          pool.length,
        )
    if (!quiz && !subset) settings.practiceSize = null
    const pages = generate(pool, type, requested, settings.random, !!voice())
    if (!pages.length) {
      notice = 'Chưa có từ phù hợp. Hãy chọn dạng khác hoặc thêm buổi.'
      return home()
    }
    const size = pages.flat().length
    if (size < requested) notice = `Chỉ có ${size} câu đủ dữ liệu.`
    const notes = unique(
      pages
        .flat()
        .map((q) => q.note)
        .filter(Boolean),
    )
    if (notes.length) notice += ' ' + notes.join(' ')
    round = {
      type,
      pages,
      quiz,
      pool,
      index: 0,
      rows: [],
      repeated: new Set(),
      deadline:
        quiz && settings.minutes ? Date.now() + settings.minutes * 60000 : 0,
    }
    render()
  }, true)
}
function tick() {
  clearInterval(timer)
  if (!round?.deadline) return
  timer = setInterval(() => {
    const left = Math.ceil((round.deadline - Date.now()) / 1000)
    if (left <= 0) return submit()
    if ($('#timer'))
      $('#timer').textContent =
        Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  }, 250)
}
function submit() {
  sync(() => {
    if (round) finish()
    results()
  })
}
function finish() {
  const r = round
  if (!r) return
  if (r.quiz) {
    r.rows = r.pages.flat().map((q) => ({ ...q, ok: correct(q, q.answer) }))
    r.rows.forEach((q) => track(q, q.ok))
    if (r.rows.length)
      history.unshift({
        type: r.type,
        rows: r.rows,
        time: new Date().toLocaleTimeString('vi-VN'),
      })
  }
  round = null
}
function next() {
  const r = round
  if (
    r.quiz &&
    (r.index === r.pages.length - 1 || (r.deadline && Date.now() >= r.deadline))
  )
    return submit()
  r.index++
  r.feedback = false
  notice = ''
  if (r.index < r.pages.length) return render()
  sync(() => {
    if (round) finish()
    display(`${back()}${alertBox()}<section class="box done">${icon('Trophy')}<h1>Hoàn tất luyện tập</h1><p>${right(r.rows)}/${r.rows.length} lượt đúng không cần gợi ý</p>
 ${r.rows.length ? details(r.rows) : ''}<button id="return">Về chọn buổi</button></section>`)
    screen = 'summary'
    bind('return', home)
  })
}
function audioButtons() {
  return voice()
    ? `<button class="alt" type="button" id="voice">${icon('Volume2')}Nghe</button> <button class="alt" type="button" id="slow">Nghe chậm</button>`
    : '<p>Thiết bị chưa có giọng tiếng Anh ngoại tuyến.</p>'
}
function speak(q, speed) {
  const v = voice()
  const failed = () => {
    if (!round || !round.pages[round.index]?.includes(q)) return
    notice = 'Không phát được âm thanh. Hãy kiểm tra giọng đọc trên máy.'
    if (q.type === 'audio' || q.type === 'listen') {
      Object.assign(q, question(q.w, q.type, round.pool, false))
      notice += ' Đã chuyển sang câu có chữ.'
    }
    render()
  }
  if (!v) return failed()
  synth.cancel()
  const u = new SpeechSynthesisUtterance(q.w.word)
  u.lang = v.lang
  u.voice = v
  u.rate = speed
  u.onerror = (e) => {
    if (!['canceled', 'interrupted'].includes(e.error)) failed()
  }
  try {
    synth.speak(u)
  } catch {
    failed()
  }
}
function render() {
  if (!round) return home()
  screen = 'round'
  const r = round,
    page = r.pages[r.index],
    q = page[0],
    w = q.w
  if (['audio', 'listen'].includes(q.type) && !voice()) {
    Object.assign(q, question(w, q.type, r.pool, false))
    notice = q.note
  }
  const last = r.index === r.pages.length - 1
  const cards = q.type === 'cards'
  const pairs = q.type === 'pairs'
  const listen = ['audio', 'listen'].includes(q.type)
  const before = r.pages.slice(0, r.index).flat().length
  const head = `<div class="row">${back()}<b>${r.quiz ? 'Kiểm tra' : 'Luyện tập'} · ${before + 1}${page.length > 1 ? '–' + (before + page.length) : ''} / ${total(r)}</b>${r.deadline ? '<b id="timer">…</b>' : ''}</div>
 <progress max="${total(r)}" value="${before + page.length}"></progress>${alertBox()}`
  let body
  if (cards) {
    body = `${cardBody(w)}<div class="actions">${audioButtons()}</div>
 <button id="flip" type="button">Lật thẻ</button><div id="assess" hidden><button class="alt" type="button" id="hard">Cần ôn</button> <button type="button" id="easy">Đã nhớ</button></div>`
  } else if (pairs) {
    page.choices ??= shuffle(page.map((item) => item.w.meaning_vi[0]))
    body = page
      .map(
        (item, i) =>
          `<label class="pair">${esc(item.prompt)}<select data-i="${i}"><option value="">Chọn nghĩa</option>${page.choices.map((s) => `<option ${item.answer === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`,
      )
      .join('')
  } else {
    body = `<h1>${esc(q.prompt)}</h1>
 ${listen ? audioButtons() : ''}${q.type === 'audio' ? `<p>Gợi nghĩa · ${esc(q.help)}</p>` : ''}
 ${q.mask ? `<h2 class="mask">${esc(q.mask)}</h2>` : ''}
 ${
   q.options
     ? `<div class="options">${q.options.map((o, i) => `<label><input type="radio" name="choice" value="${i}" ${q.answer === o ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div>`
     : `<input id="answer" aria-label="Đáp án" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${esc(q.answer)}" placeholder="${q.type === 'gap' ? 'Gõ các chữ còn thiếu' : q.type === 'en' ? 'Nhập nghĩa tiếng Việt' : 'Nhập từ tiếng Anh'}">`
 }
 ${!r.quiz && q.type === 'gap' ? `<button type="button" class="text" id="hint">Gợi ý từng chữ</button><p id="clue">${esc(q.help.slice(0, q.hints || 0))}</p>` : ''}`
  }
  const action = last ? (r.quiz ? 'Nộp bài' : 'Hoàn tất') : 'Tiếp theo'
  display(`<div class="focused">${head}<form autocomplete="off" class="box card ${cards ? 'flash' : ''}"><div class="tag">${icon(cards ? 'Layers' : listen ? 'Headphones' : 'NotebookPen')} ${modes[q.type]}</div>
 ${r.feedback ? `${feedback(page)}<button id="next">${action}</button>` : `${body}${cards ? '' : `<div class="actions"><button id="next">${r.quiz ? action : 'Kiểm tra đáp án'}</button></div>`}`}</form></div>`)
  if (cards && !r.feedback && !r.quiz)
    stopWriting = addWritingPractice($('.flash'), w.word)
  tick()
  bind('voice', () => speak(q, 1))
  bind('slow', () => speak(q, 0.7))
  bind('flip', () => {
    $('#meaning').hidden = false
    $('.flash').classList.add('flipped')
    $('#flip').hidden = true
    $('#assess').hidden = false
    q.flipped = true
  })
  if (q.flipped && $('#flip')) $('#flip').click()
  bind('hard', () => assess(false))
  bind('easy', () => assess(true))
  bind('hint', () => {
    q.hints = (q.hints || 0) + 1
    $('#clue').textContent = q.help.slice(0, q.hints)
  })
  if ($('#answer')) {
    $('#answer').oninput = (e) => (q.answer = e.target.value)
    $('#answer').focus()
  }
  app
    .querySelectorAll('[name=choice]')
    .forEach((el) => (el.onchange = () => (q.answer = q.options[el.value])))
  app
    .querySelectorAll('[data-i]')
    .forEach(
      (el) => (el.onchange = () => (page[el.dataset.i].answer = el.value)),
    )
  $('form').onsubmit = (e) => {
    e.preventDefault()
    if (r.feedback || r.quiz) return next()
    if (!cards) assess()
  }
  function assess(self) {
    for (const item of page) {
      item.ok = self ?? (!item.hints && correct(item, item.answer))
      if (cards) item.answer = self ? 'Đã nhớ' : 'Cần ôn'
      track(item, item.ok)
      r.rows.push(item)
      if (!item.ok && !r.repeated.has(item.w.id)) {
        r.repeated.add(item.w.id)
        const retry = question(
          item.w,
          cards
            ? 'cards'
            : item.type === 'vi'
              ? 'en'
              : item.w.definition_en
                ? 'definition'
                : 'vi',
          r.pool,
          !!voice(),
        )
        r.pages.splice(r.index + 3, 0, [retry])
      }
    }
    if (cards) return next()
    r.feedback = true
    render()
  }
}
function feedback(rows) {
  return rows
    .map(
      (
        q,
      ) => `<div class="response ${q.ok ? 'good' : 'bad'}"><b>${q.ok ? '✓ Đúng' : q.hints ? 'Đã dùng gợi ý' : q.type === 'cards' ? 'Cần ôn' : 'Chưa khớp đáp án'} · ${esc(q.w.word)}</b>
 <p>${esc(q.w.meaning_vi.join(' · '))} · ${modes[q.type]}</p>
 ${q.type !== 'cards' ? `<div>Bạn trả lời · ${esc(q.answer || 'Bỏ trống')}</div><div>Chấp nhận · ${esc(q.accepted.join(' / '))}</div>` : ''}
 <i>${esc(q.w.example)}</i></div>`,
    )
    .join('')
}
function details(rows) {
  const skills = unique(rows.map((q) => q.type))
  const ids = unique(rows.flatMap((q) => q.w.sources.map((x) => x.lesson_id)))
  const score = (label, list) =>
    `<div class="row"><span>${esc(label)}</span><b>${right(list)}/${list.length}</b></div>`
  return `<div class="breakdown">${skills
    .map((k) =>
      score(
        modes[k],
        rows.filter((q) => q.type === k),
      ),
    )
    .join('')}<hr>
 ${ids
   .map((id) =>
     score(
       title(id),
       rows.filter((q) => q.w.sources.some((w) => w.lesson_id === id)),
     ),
   )
   .join('')}</div>
 <details><summary>Xem đáp án · ${rows.length - right(rows)} câu cần ôn</summary>${feedback([...rows].sort((a, b) => Number(a.ok) - Number(b.ok)))}</details>`
}
function results() {
  screen = 'results'
  display(`<div class="focused">${back()}${alertBox()}<h1>Lịch sử kiểm tra</h1>${round ? '<button id="resume">Tiếp tục</button>' : ''}
 ${
   history
     .map(
       (
         { rows, time },
         i,
       ) => `<section class="box"><small>Lần ${history.length - i} · ${time}</small>
 <h2>${right(rows)}/${rows.length} câu đúng · ${percentage(rows)}%</h2>${details(rows)}
 <div class="actions">${rows.some((q) => !q.ok) ? `<button id="wrong${i}">Luyện lại từ sai</button>` : ''}
 <button class="alt" id="again${i}">Kiểm tra lại</button></div></section>`,
     )
     .join('') || '<p>Chưa có bài kiểm tra trong phiên này.</p>'
 }
 <button id="return">Về chọn buổi</button></div>`)
  bind('return', () => sync(home))
  history.forEach(({ rows, type }, i) => {
    bind('wrong' + i, () =>
      start(
        'mix',
        false,
        rows.filter((q) => !q.ok).map((q) => q.w),
      ),
    )
    bind('again' + i, () =>
      start(
        type,
        true,
        rows.map((q) => q.w),
      ),
    )
  })
  tick()
}
window.addEventListener('pageshow', (event) => {
  if (event.persisted) reset()
})
window.addEventListener('pagehide', () => {
  ++epoch
  stopWriting?.()
  stopWriting = undefined
  clearInterval(timer)
  synth?.cancel()
  app.replaceChildren()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    synth?.cancel()
    return
  }
  if (!busy)
    sync(
      () =>
        screen === 'round'
          ? render()
          : screen === 'results'
            ? results()
            : home(),
      screen === 'home',
    )
})
reset()
