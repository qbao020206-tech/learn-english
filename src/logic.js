export const norm = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
export const fields = [
  'item_code',
  'word',
  'meaning_vi',
  'pos',
  'definition_en',
  'example',
  'ipa',
  'aliases_en',
]
export const cells = (w) =>
  fields.map((k) => (Array.isArray(w[k]) ? w[k].join('|') : (w[k] ?? '')))
export const signature = (w) =>
  JSON.stringify([norm(w.word), [...new Set(w.meaning_vi.map(norm))].sort()])
export const english = (w) => [w.word, ...(w.aliases_en || [])]
export const grade = (word, answer) =>
  english(word).some((s) => norm(s) === norm(answer))
export function inspect(grid) {
  const names = (grid[0] || []).map(norm)
  const rows = [],
    errors = [],
    duplicates = [],
    codes = new Set(),
    seen = new Set()
  let empty = 0,
    generated = 0
  if (!['word', 'meaning_vi'].every((k) => names.includes(k)))
    errors.push('Thiếu cột word hoặc meaning_vi')
  if (fields.some((k) => names.indexOf(k) !== names.lastIndexOf(k)))
    errors.push('Tên cột bị trùng')
  if (!errors.length)
    grid.slice(1).forEach((line, i) => {
      if (!line.some((v) => String(v ?? '').trim())) {
        empty++
        return
      }
      const w = Object.fromEntries(
        fields.map((k) => [k, String(line[names.indexOf(k)] ?? '').trim()]),
      )
      for (const k of ['meaning_vi', 'aliases_en'])
        w[k] = [
          ...new Set(
            w[k]
              .split('|')
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ]
      if (!w.item_code) {
        generated++
        w.item_code = 'R' + String(i + 2).padStart(5, '0')
      }
      if (!w.word || !w.meaning_vi.length || codes.has(w.item_code)) {
        errors.push(
          `Dòng ${i + 2} thiếu từ, nghĩa hoặc trùng mã ${w.item_code}`,
        )
        return
      }
      codes.add(w.item_code)
      if (seen.has(signature(w))) duplicates.push(i + 2)
      seen.add(signature(w))
      rows.push(w)
    })
  if (!rows.length || rows.length > 5000)
    errors.push('Mỗi buổi cần từ 1 đến 5.000 mục')
  return { rows, errors, duplicates, empty, generated, names }
}
export function parseRows(grid) {
  const { rows, errors } = inspect(grid)
  if (errors.length) throw Error(errors.join(' · '))
  return rows
}
export function diff(old, rows) {
  const prev = new Map(old.map((w) => [w.item_code, w]))
  const added = [],
    edited = []
  for (const w of rows) {
    const before = prev.get(w.item_code)
    if (!before) added.push(w)
    else if (JSON.stringify(cells(before)) !== JSON.stringify(cells(w)))
      edited.push([before, w])
    prev.delete(w.item_code)
  }
  return { added, edited, removed: [...prev.values()] }
}
export function merge(words) {
  const groups = new Map()
  for (const w of words) {
    const key = signature(w)
    const entry = groups.get(key)
    if (entry) {
      entry.sources.push(w)
      entry.aliases_en = [
        ...new Set([...entry.aliases_en, ...(w.aliases_en || [])]),
      ]
      for (const k of ['ipa', 'pos', 'definition_en', 'example'])
        entry[k] ||= w[k]
    } else
      groups.set(key, { ...w, aliases_en: w.aliases_en || [], sources: [w] })
  }
  return [...groups.values()]
}
export const modes = {
  cards: 'Thẻ ghi nhớ',
  vi: 'Việt → Anh',
  en: 'Anh → Việt',
  gap: 'Điền chữ',
  choice: 'Trắc nghiệm',
  definition: 'Định nghĩa tiếng Anh',
  cloze: 'Điền từ trong câu',
  audio: 'Nghe chép từ',
  listen: 'Nghe chọn nghĩa',
  pairs: 'Ghép cặp',
  scramble: 'Đảo chữ',
  mix: 'Đề trộn',
}
export function shuffle(values) {
  const a = [...values]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export function cloze(w) {
  if (!w.word.trim()) return null
  const re = new RegExp(
    '(?<![\\p{L}\\p{N}])' +
      w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
      '(?![\\p{L}\\p{N}])',
    'giu',
  )
  const sentence = (w.example || '').replace(re, '____')
  return sentence.includes('____') &&
    sentence !== w.example &&
    /\p{L}/u.test(sentence)
    ? sentence
    : null
}
function letters(word, scramble) {
  const chars = Array.from(word)
  const indices = chars
    .map((c, i) => (/\p{L}/u.test(c) ? i : -1))
    .filter((i) => i >= 0)
  if (indices.length < 2) return
  const hidden = scramble
    ? indices
    : shuffle(indices)
        .slice(0, Math.ceil(indices.length / 3))
        .sort((a, b) => a - b)
  const answer = hidden.map((i) => chars[i])
  const mixed = shuffle(answer)
  if (scramble && norm(mixed.join('')) === norm(answer.join('')))
    mixed.push(mixed.shift())
  hidden.forEach((n, i) => (chars[n] = scramble ? mixed[i] : '_'))
  if (chars.join('') === word) return
  return { mask: chars.join(''), missing: answer.join('') }
}
const overlap = (a, b) => a.some((v) => b.some((u) => norm(v) === norm(u)))
const conflict = (a, b) =>
  overlap(english(a), english(b)) || overlap(a.meaning_vi, b.meaning_vi)
// Build lookup tables once for each immutable set of selected words.
const indexes = new WeakMap()
function indexPool(pool) {
  if (indexes.has(pool)) return indexes.get(pool)
  const en = new Map(),
    vi = new Map(),
    pos = new Map()
  function add(map, key, w) {
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(w)
  }
  for (const w of pool) {
    for (const s of english(w)) add(en, norm(s), w)
    for (const s of w.meaning_vi) add(vi, norm(s), w)
    add(pos, w.pos, w)
  }
  const index = { en, vi, pos }
  indexes.set(pool, index)
  return index
}
function* candidates(list) {
  const offset = Math.floor(Math.random() * list.length)
  for (let i = 0; i < list.length; i++) yield list[(offset + i) % list.length]
}
export function question(w, type, pool, voice) {
  const { en, vi, pos } = indexPool(pool)
  const related = (map, values) => [
    ...new Set([w, ...values.flatMap((s) => map.get(norm(s)) || [])]),
  ]
  let note = ''
  if (['listen', 'audio'].includes(type) && !voice) {
    type = type === 'listen' ? 'choice' : 'vi'
    note = 'Thiếu giọng tiếng Anh trên máy. Đã chuyển sang câu có chữ.'
  }
  let prompt = w.meaning_vi.join(' · '),
    accepted = english(w),
    options,
    mask,
    help
  switch (type) {
    case 'cards':
      prompt = w.word
      break
    case 'vi':
      accepted = related(vi, w.meaning_vi).flatMap(english)
      break
    case 'en':
      prompt = w.word
      accepted = related(en, english(w)).flatMap((x) => x.meaning_vi)
      break
    case 'gap':
    case 'scramble': {
      const item = letters(w.word, type === 'scramble')
      if (!item) return
      mask = item.mask
      if (type === 'gap') {
        accepted = [item.missing, w.word]
        help = item.missing
      }
      break
    }
    case 'definition':
      if (!w.definition_en) return
      prompt = w.definition_en
      break
    case 'cloze':
      prompt = cloze(w)
      if (!prompt) return
      break
    case 'audio':
      prompt = 'Nghe và viết lại từ'
      help = w.meaning_vi[0]
      break
    case 'listen':
    case 'choice': {
      const set = related(en, english(w))
      options = [w.meaning_vi[0]]
      outer: for (const list of [pos.get(w.pos) || [], pool])
        for (const x of candidates(list)) {
          if (!set.some((y) => conflict(x, y))) {
            set.push(x)
            options.push(x.meaning_vi[0])
          }
          if (options.length === 4) break outer
        }
      if (options.length === 1)
        return {
          ...question(w, 'en', pool, voice),
          note: note + ' Không đủ lựa chọn. Hãy gõ nghĩa.',
        }
      prompt = type === 'listen' ? 'Nghe và chọn nghĩa' : w.word
      accepted = w.meaning_vi
      options = shuffle(options)
      break
    }
  }
  return {
    w,
    type,
    prompt,
    accepted: [...new Set(accepted)],
    mask,
    options,
    help,
    note,
  }
}
export function correct(q, answer) {
  const value =
    q.type === 'gap' ? norm(answer).replace(/\s/g, '') : norm(answer)
  return (
    value !== '' &&
    q.accepted.some(
      (s) =>
        (q.type === 'gap' ? norm(s).replace(/\s/g, '') : norm(s)) === value,
    )
  )
}
const mix = [
  'choice',
  'gap',
  'vi',
  'audio',
  'cloze',
  'choice',
  'gap',
  'en',
  'audio',
  'choice',
  'cloze',
  'gap',
  'vi',
  'audio',
  'choice',
  'en',
  'gap',
  'cloze',
  'audio',
  'choice',
]
export function generate(words, type, count, random, voice, pool = words) {
  const order = random ? shuffle(words) : [...words]
  const pages = []
  if (type === 'pairs') {
    while (order.length && count > 0) {
      const group = [order.shift()]
      for (let i = 0; i < order.length && group.length < Math.min(4, count);) {
        if (group.some((x) => conflict(x, order[i]))) i++
        else group.push(order.splice(i, 1)[0])
      }
      if (group.length < 2) pages.push([question(group[0], 'en', pool, voice)])
      else
        pages.push(
          group.map((w) => ({
            ...question(w, 'pairs', pool, voice),
            prompt: w.word,
            accepted: w.meaning_vi,
          })),
        )
      count -= group.length
    }
  } else
    for (const w of order) {
      if (pages.length >= count) break
      const target = type === 'mix' ? mix[pages.length % mix.length] : type
      const q =
        question(w, target, pool, voice) ||
        (type === 'mix' ? question(w, 'vi', pool, voice) : null)
      if (q) pages.push([q])
    }
  return pages
}
