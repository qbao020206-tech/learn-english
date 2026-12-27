import {
  app,
  db,
  catalog,
  getWords,
  request,
  esc,
  icon,
  $,
  cardBody,
} from './shared.js'
import { readSheets, download } from './sheets.js'
import { fields, cells, parseRows, diff } from './logic.js'
let lessons = [],
  pending = [],
  message = ''
function error(e) {
  const messages = {
    23505: 'Trùng tên buổi hoặc mã từ.',
    40001: 'Buổi đã thay đổi. Tải lại và đối chiếu trước khi lưu.',
    42501: 'Không có quyền thao tác.',
    PGRST116: 'Dữ liệu đã thay đổi. Hãy tải lại.',
  }
  alert(
    messages[e.code] ||
      e.message ||
      'Không thể hoàn tất. Kiểm tra kết nối rồi thử lại.',
  )
}
function on(el, fn, event = 'onclick') {
  el[event] = async (e) => {
    e.preventDefault()
    app.inert = true
    try {
      await fn(e)
    } catch (err) {
      error(err)
    } finally {
      app.inert = false
    }
  }
}
const button = (id, fn) => on($('#' + id), fn)
const status = (l) => (l.is_open ? 'Đang mở' : 'Đã khóa')
const describe = (w) =>
  esc(w.item_code + ' · ' + w.word + ' · ' + w.meaning_vi.join(' / '))
const date = (l) => new Date(l.updated_at).toLocaleString('vi-VN')
const nav = () =>
  `<div class="row"><button id="home" class="text">${icon('ChevronLeft')}Quản lý buổi học</button><button id="logout" class="alt">Đăng xuất</button></div>`
function actions() {
  if ($('#home')) button('home', () => dashboard())
  button('logout', async () => {
    const { error: e } = await db.auth.signOut({ scope: 'local' })
    if (e) throw e
    location.replace('./admin.html')
  })
}
async function main() {
  app.innerHTML = `<div class="focused box"><div class="tag">LEARN ENGLISH</div><h1>Quản lý buổi học</h1><div id="access"></div></div>`
  if (!db) {
    $('#access').textContent =
      'Chưa kết nối Supabase. Bản mẫu chỉ hỗ trợ học viên.'
    return
  }
  const { session } = await request(db.auth.getSession())
  if (!session) {
    $('#access').innerHTML =
      '<p>Đăng nhập bằng tài khoản GitHub được cấp quyền quản trị.</p><button id="login">Đăng nhập bằng GitHub</button>'
    button('login', () =>
      request(
        db.auth.signInWithOAuth({
          provider: 'github',
          options: { redirectTo: new URL('admin.html', location.href).href },
        }),
      ),
    )
    return
  }
  $('#access').innerHTML = '<button class="alt" id="logout">Đăng xuất</button>'
  actions()
  const member = await request(
    db
      .from('admin_users')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle(),
  )
  if (!member) {
    $('#access').insertAdjacentHTML(
      'beforeend',
      `<p>Tài khoản chưa được cấp quyền quản trị.</p><p>ID của bạn · ${esc(session.user.id)}</p>`,
    )
    return
  }
  await dashboard()
}
async function dashboard() {
  lessons = await catalog()
  app.innerHTML = `<div class="row"><h1>Quản lý buổi học</h1><button id="logout" class="alt">Đăng xuất</button></div>
 ${message ? `<div class="notice">${esc(message)}</div>` : ''}
 <section class="box"><h2>${icon('FileSpreadsheet')}Nhập Excel hoặc CSV</h2>
 <p>Mỗi tab là một buổi. Cần cột word và meaning_vi. Dùng dấu | để tách các nghĩa. Buổi mới luôn khóa.</p>
 <input type="file" accept=".xlsx,.csv" aria-label="Chọn tệp"><div id="preview"></div></section>
 <section class="box"><div class="row"><h2>Danh sách buổi</h2><button id="export" class="alt" ${lessons.length ? '' : 'disabled'}>Xuất Excel</button></div>
 ${
   lessons
     .map(
       (
         l,
         i,
       ) => `<hr><div class="row"><div><b>${esc(l.title)}</b><br><small>${status(l)} · ${l.vocabulary[0].count} từ · ${date(l)}</small></div>
 <div class="actions"><button class="text" id="sort${i}">Thứ tự ${l.sort_order}</button><button class="alt" id="edit${i}">Xem và sửa</button>
 <button id="lock${i}">${l.is_open ? 'Khóa buổi' : 'Mở buổi'}</button></div></div>`,
     )
     .join('') || '<p>Chưa có buổi học.</p>'
 }</section>`
  message = ''
  actions()
  button('export', async () => {
    const sheets = []
    for (const l of lessons)
      sheets.push({ title: l.title, rows: await getWords([l.id]) })
    await download(sheets)
  })
  lessons.forEach((l, i) => {
    button('lock' + i, async () => {
      if (
        !l.is_open &&
        !confirm('Công khai từ vựng của ' + l.title + ' cho mọi người?')
      )
        return
      await update(l, { is_open: !l.is_open })
    })
    button('sort' + i, async () => {
      const value = prompt(
        'Nhập thứ tự hiển thị. Số nhỏ đứng trước.',
        l.sort_order,
      )
      if (value === null) return
      if (!/^-?\d+$/.test(value)) throw Error('Hãy nhập một số nguyên.')
      await update(l, { sort_order: Number(value) })
    })
    button('edit' + i, async () => editor(l, await getWords([l.id])))
  })
  on(
    $('input[type=file]'),
    async (e) => {
      const file = e.target.files[0]
      pending = []
      $('#preview').replaceChildren()
      if (file) {
        pending = await readSheets(file)
        preview()
      }
    },
    'onchange',
  )
  preview()
}
async function update(l, values) {
  await request(
    db
      .from('lessons')
      .update(values)
      .eq('id', l.id)
      .eq('updated_at', l.updated_at)
      .select('id')
      .single(),
  )
  await dashboard()
}
function preview() {
  const area = $('#preview')
  area.innerHTML = pending
    .map(
      (s, i) => `<article><hr><h3>${esc(s.title)}</h3>
 <p>${s.rows.length} dòng hợp lệ · ${s.empty} dòng trống · ${s.duplicates.length} từ trùng · ${s.errors.length} lỗi</p>
 <small>Cột nhận diện · ${esc(s.names.filter((n) => fields.includes(n)).join(', '))}</small>
 ${s.duplicates.length ? `<p>Trùng từ và nghĩa ở dòng ${s.duplicates.join(', ')}</p>` : ''}
 ${s.generated ? `<p>${s.generated} mã tự tạo theo dòng. Khi nhập lại, dùng mã từ bản xuất Excel để giữ đúng ID.</p>` : ''}
 ${s.errors.map((err) => `<div class="bad">${esc(err)}</div>`).join('')}
 ${
   s.errors.length
     ? ''
     : `<details><summary>Xem các dòng</summary>${s.rows.map((w) => `<p>${describe(w)}</p>`).join('')}</details>
 <label>Đích nhập<select id="target${i}"><option value="">Tạo buổi mới</option>${lessons.map((l, j) => `<option value="${j}" ${l.title === s.title ? 'selected' : ''}>Cập nhật · ${esc(l.title)} (${status(l)})</option>`).join('')}</select></label>
 <button class="alt" id="compare${i}">Đối chiếu</button><div id="changes${i}"></div>`
 }</article>`,
    )
    .join('')
  pending.forEach((s, i) => {
    if (s.errors.length) return
    const target = $('#target' + i),
      changes = $('#changes' + i)
    target.onchange = () => changes.replaceChildren()
    button('compare' + i, async () => {
      const l = lessons[target.value]
      const old = l ? await getWords([l.id]) : []
      const d = diff(old, s.rows)
      changes.innerHTML = `<p>Thêm ${d.added.length} · Sửa ${d.edited.length} · Loại bỏ ${d.removed.length}</p>
 <details><summary>Chi tiết thay đổi</summary>
 ${d.added.map((w) => `<p>+ ${describe(w)}</p>`).join('')}
 ${d.edited.map(([a, b]) => `<p>${esc(a.item_code)} · ${fields.flatMap((k, n) => (cells(a)[n] === cells(b)[n] ? [] : [esc(k + ' ' + cells(a)[n] + ' → ' + cells(b)[n])])).join(' · ')}</p>`).join('')}
 ${d.removed.map((w) => `<p>− ${describe(w)}</p>`).join('')}</details>
 <button id="save${i}">${l ? 'Cập nhật buổi' : 'Tạo buổi khóa'}</button>`
      button('save' + i, async () => {
        if (
          !confirm(
            `Nhập ${s.title} vào ${l?.title || 'buổi mới'}? Loại bỏ ${d.removed.length} từ. ${l?.is_open ? 'Thay đổi sẽ công khai ngay.' : ''}`,
          )
        )
          return
        if (l) await save(l, s.rows, d.removed.length)
        else
          await request(
            db.rpc('import_new_lesson', { p_title: s.title, p_rows: s.rows }),
          )
        pending.splice(i, 1)
        message = 'Đã lưu ' + (l?.title || s.title) + '.'
        await dashboard()
      })
    })
  })
}
async function save(l, rows, removed) {
  await request(
    db.rpc('update_lesson', {
      p_id: l.id,
      p_version: l.updated_at,
      p_rows: rows,
      p_remove: removed,
      p_publish: l.is_open,
    }),
  )
}
function editor(l, rows) {
  app.innerHTML = `${nav()}<h1>${esc(l.title)}</h1><p>${status(l)} · ${rows.length} từ · ${date(l)}</p>
 <div id="card"></div><section class="box"><h2>Từ vựng</h2>
 ${rows.map((w, i) => `<hr><div class="row"><span>${describe(w)}</span><div class="actions"><button id="show${i}" class="alt">Xem thẻ</button><button id="change${i}">Sửa</button></div></div><div id="form${i}"></div>`).join('')}</section>`
  actions()
  rows.forEach((w, i) => {
    button('show' + i, () => {
      $('#card').innerHTML =
        `<div class="box card">${cardBody(w)}<button id="flip">Lật thẻ</button></div>`
      button('flip', () => ($('#meaning').hidden = !$('#meaning').hidden))
      $('#card').scrollIntoView()
    })
    button('change' + i, () => {
      $('#form' + i).innerHTML =
        `<form class="editor">${fields.map((k, n) => `<label>${k}<input value="${esc(cells(w)[n])}" ${n === 0 ? 'readonly' : ''}></label>`).join('')}<button>Lưu từ</button></form>`
      on(
        $('#form' + i + ' form'),
        async (e) => {
          const changed = [...rows]
          changed[i] = parseRows([
            fields,
            Array.from(e.target.querySelectorAll('input'), (el) => el.value),
          ])[0]
          if (
            l.is_open &&
            !confirm('Công khai thay đổi này ngay cho học viên?')
          )
            return
          await save(l, changed, 0)
          message = 'Đã cập nhật ' + w.item_code
          await dashboard()
        },
        'onsubmit',
      )
    })
  })
}
main().catch((e) => {
  error(e)
  app.insertAdjacentHTML(
    'beforeend',
    '<p>Không thể tải trang quản trị. Vui lòng tải lại.</p>',
  )
})
