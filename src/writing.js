import { esc, icon } from './shared.js'

const letter = /[\p{L}\p{N}]/u
const letters = (text) =>
  Array.from(text.normalize('NFC')).filter((c) => letter.test(c))

export function addWritingPractice(card, word) {
  const expected = letters(word)
  if (!expected.length) return
  const groups = word
    .normalize('NFC')
    .trim()
    .split(/\s+/)
    .map(
      (part) =>
        `<span>${Array.from(part, (char) =>
          letter.test(char) ? '<span class="writingSlot"></span>' : esc(char),
        ).join('')}</span>`,
    )
  card.insertAdjacentHTML(
    'afterend',
    `<section class="box writing">
    <div class="row"><h2>${icon('Pencil')}Luyện viết</h2><small>${expected.length} chữ</small></div>
    <label class="writingField">
      <input id="writing" type="text" lang="en" aria-label="Gõ lại từ trên thẻ" aria-describedby="writingHint"
        autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
      <span class="writingLine" aria-hidden="true">${groups.join('')}</span>
    </label>
    <small id="writingHint" role="status"></small>
  </section>`,
  )
  const panel = card.nextElementSibling
  const input = panel.querySelector('input')
  const slots = panel.querySelectorAll('.writingSlot')
  const hint = panel.querySelector('#writingHint')
  const prompt = 'Gõ đủ chữ, ô sẽ tự xóa để bạn viết lại.'
  let timer
  let completed = ''

  function render() {
    clearTimeout(timer)
    // Keep the first keystroke of a new attempt even during the feedback delay.
    const value =
      completed &&
      input.value.length > completed.length &&
      input.value.startsWith(completed)
        ? input.value.slice(completed.length)
        : input.value
    const typed = letters(value).slice(0, expected.length)
    if (input.value !== typed.join('')) input.value = typed.join('')
    const full = typed.length === expected.length
    completed = full ? input.value : ''
    let correct = true
    slots.forEach((slot, i) => {
      const char = typed[i] || ''
      const wrong = !!char && char.toLowerCase() !== expected[i].toLowerCase()
      if (wrong) correct = false
      slot.textContent = char
      slot.classList.toggle('mistake', wrong)
      slot.classList.toggle('current', i === typed.length)
    })
    panel.dataset.result = full ? (correct ? 'correct' : 'wrong') : ''
    const message = !full
      ? prompt
      : correct
        ? 'Chính xác!'
        : 'Chưa đúng, thử lại nhé!'
    if (hint.textContent !== message) hint.textContent = message
    if (full)
      timer = setTimeout(() => {
        input.value = ''
        render()
      }, 650)
  }
  input.oninput = (event) => {
    if (!event.isComposing) render()
  }
  input.onclick = () =>
    input.setSelectionRange(input.value.length, input.value.length)
  input.addEventListener('compositionstart', () => clearTimeout(timer))
  input.addEventListener('compositionend', render)
  render()
  if (matchMedia('(pointer: fine)').matches)
    queueMicrotask(() => input.focus({ preventScroll: true }))
  return () => clearTimeout(timer)
}
