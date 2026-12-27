import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeBook, readSheets } from '../src/sheets.js'
import {
  parseRows,
  inspect,
  diff,
  cells,
  fields,
  merge,
  question,
  correct,
  generate,
  cloze,
  modes,
} from '../src/logic.js'
import { write } from 'xlsx'
const demo = JSON.parse(readFileSync('src/demo.json', 'utf8'))
const words = merge(demo.flatMap((l) => l.words))
const candidate = words[4]
test('Chuẩn hóa Unicode, giữ dấu và cho phép nhiều đáp án', () => {
  const q = question(candidate, 'en', words, true)
  for (const a of ['ỨNG VIÊN', ' người   nộp đơn '.normalize('NFD')])
    assert.ok(correct(q, a))
  for (const a of ['ung vien', 'ứng viênn', '']) assert.ok(!correct(q, a))
  const other = { ...candidate, word: 'applying person' }
  assert.ok(
    correct(question(candidate, 'vi', [candidate, other], true), other.word),
  )
})
test('Gộp đúng nghĩa, giữ nguồn và tránh đáp án nhiễu mơ hồ', () => {
  const book = { word: 'book', meaning_vi: ['sách'] }
  const reserve = { ...book, meaning_vi: ['đặt chỗ'] }
  const pool = merge([
    book,
    reserve,
    { ...book },
    { word: 'reserve', meaning_vi: ['đặt chỗ'] },
  ])
  assert.equal(pool.length, 3)
  assert.equal(pool[0].sources.length, 2)
  assert.equal(question(pool[0], 'choice', pool, true).type, 'en')
  assert.equal(question(candidate, 'choice', words, true).options.length, 4)
})
test('Mỗi dạng tạo đủ câu và chấm đúng kể cả ghép cặp', () => {
  for (const mode of Object.keys(modes)) {
    const pages = generate(words, mode, 10, true, true)
    assert.equal(new Set(pages.flat().map((q) => q.w.id)).size, 10, mode)
    for (const q of pages.flat()) {
      assert.ok(correct(q, q.accepted[0]))
      assert.ok(!correct(q, ''))
    }
  }
  assert.equal(generate(words, 'pairs', 10, false, true).length, 3)
  assert.equal(generate(words, 'audio', 1, false, false)[0][0].type, 'vi')
  assert.equal(generate(words, 'listen', 1, false, false)[0][0].type, 'choice')
  assert.equal(
    generate(
      [{ ...candidate, definition_en: '' }],
      'definition',
      1,
      false,
      true,
    ).length,
    0,
  )
})
test('Chữ ẩn, dấu nối, ranh giới từ và dạng chia', () => {
  const make = (word) => question({ ...candidate, word }, 'gap', words, true)
  assert.equal(make('I'), undefined)
  const gap = make("a-b c'd")
  assert.match(gap.mask, /[a-d]/)
  assert.equal(gap.mask.replace(/[a-d_]/g, ''), "- '")
  assert.ok(correct(gap, gap.missing || gap.help))
  assert.equal(
    cloze({ ...candidate, word: 'apply', example: 'I applied yesterday.' }),
    null,
  )
  assert.equal(
    cloze({ ...candidate, word: 'apply', example: 'Apply, then reapply.' }),
    '____, then reapply.',
  )
  assert.equal(
    cloze({ ...candidate, word: 'C++', example: 'Learn C++ now.' }),
    'Learn ____ now.',
  )
  assert.equal(cloze({ ...candidate, word: 'apply', example: 'apply.' }), null)
})
test('Đọc hai tab từ tài liệu, xuất rồi nhập lại không nhân bản', async () => {
  const spec = readFileSync('docs/Phuong_an_WEB_Learn_English.md', 'utf8')
  const sheets = [...spec.matchAll(/\*\*Tab (.+)\*\*\s+```tsv\s+([^`]+)/g)].map(
    (m) => ({
      title: m[1],
      rows: parseRows(
        m[2]
          .trim()
          .split(/\r?\n/)
          .map((line) => line.split('\t')),
      ),
    }),
  )
  assert.equal(sheets.length, 2)
  const book = await makeBook(sheets)
  const buffer = write(book, { type: 'array', bookType: 'xlsx' })
  const load = () => readSheets(new File([buffer], 'example.xlsx'))
  const parsed = await load()
  assert.equal(parsed.length, 2)
  for (const [i, s] of parsed.entries()) {
    assert.equal(s.rows.length, 5)
    assert.deepEqual(s.rows, sheets[i].rows)
    assert.deepEqual(diff(s.rows, sheets[i].rows), {
      added: [],
      edited: [],
      removed: [],
    })
  }
  book.Sheets[book.SheetNames[1]].B2 = { t: 'n', f: '1+1', v: 2 }
  const flagged = await readSheets(
    new File([write(book, { type: 'array', bookType: 'xlsx' })], 'test.xlsx'),
  )
  assert.equal(flagged[0].errors.length, 0)
  assert.match(flagged[1].errors[0], /B2/)
})
test('CSV tiếng Việt và báo cáo dòng lỗi, dòng trống, mã trùng', async () => {
  const [csv] = await readSheets(
    new File(['word,meaning_vi\nhire,thuê\n'], 'Tuyển dụng.csv'),
  )
  assert.equal(csv.rows[0].meaning_vi[0], 'thuê')
  assert.equal(csv.generated, 1)
  const row = cells(candidate)
  const data = inspect([fields, row, [], row, ['b', ...row.slice(1)]])
  assert.deepEqual(data.duplicates, [5])
  assert.equal(data.empty, 1)
  assert.match(data.errors[0], /Dòng 4/)
  assert.throws(() => parseRows([]))
})
