import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRows, grade } from '../src/logic.js'
const fields = ['Word', 'meaning_vi', 'item_code', 'aliases_en']
test('Giữ nhiều nghĩa, chấp nhận biến thể Anh–Mỹ', () => {
  const [entry] = parseRows([
    fields,
    ['center', 'trung tâm|tâm', 'X', 'centre'],
  ])
  assert.deepEqual(entry.meaning_vi, ['trung tâm', 'tâm'])
  assert.ok(grade(entry, '  CENTRE '))
  assert.ok(!grade(entry, 'sent'))
})
test('Từ chối mã trùng và dòng thiếu nghĩa', () => {
  assert.throws(
    () => parseRows([fields, ['job', 'việc', 'A'], ['work', 'làm', 'A']]),
    /Dòng 3/,
  )
  assert.throws(() => parseRows([fields, ['job', ' | ']]), /Dòng 2/)
})
