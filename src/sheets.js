import { inspect, fields, cells } from './logic.js'
export async function readSheets(file) {
  if (file.size > 5 * 1024 * 1024) throw Error('Chỉ nhận tệp tối đa 5 MB.')
  const { read, utils } = await import('xlsx')
  const csv = /\.csv$/i.test(file.name)
  const book = read(csv ? await file.text() : await file.arrayBuffer(), {
    sheetRows: 5002,
    type: csv ? 'string' : 'array',
    cellHTML: false,
    raw: true,
  })
  return book.SheetNames.map((name) => {
    const title = /\.csv$/i.test(file.name) ? file.name.slice(0, -4) : name
    const sheet = book.Sheets[name]
    try {
      const range = utils.decode_range(sheet['!ref'] || 'A1')
      if (sheet['!fullref'] || range.e.r > 5000 || range.e.c > 100)
        throw Error('Vượt giới hạn 5.000 dòng dữ liệu hoặc 101 cột.')
      for (const [key, cell] of Object.entries(sheet)) {
        if (cell?.f || cell?.t === 'e')
          throw Error(
            'Ô ' + key + ' có lỗi hoặc công thức. Hãy nhập giá trị tĩnh.',
          )
      }
      const data = inspect(
        utils.sheet_to_json(sheet, {
          header: 1,
          range: 0,
          defval: '',
          raw: false,
          blankrows: true,
        }),
      )
      return { title, ...data }
    } catch (e) {
      return {
        title,
        errors: [e.message],
        duplicates: [],
        rows: [],
        names: [],
        empty: 0,
      }
    }
  })
}
export async function makeBook(sheets) {
  const { utils } = await import('xlsx')
  const book = utils.book_new()
  for (const { title, rows } of sheets) {
    const name = title.replace(/[\\/?*:\[\]]/g, '-').slice(0, 31)
    const sheet = utils.aoa_to_sheet([fields, ...rows.map(cells)])
    utils.book_append_sheet(book, sheet, name, true)
  }
  return book
}
export async function download(sheets) {
  const { writeFile } = await import('xlsx')
  writeFile(await makeBook(sheets), 'learn-english.xlsx')
}
