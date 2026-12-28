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
import { showLogin, showAccounts } from './accounts.js'
let owner = false
let activeUser
db?.auth.onAuthStateChange((event, session) => {
  if (
    activeUser &&
    (event === 'SIGNED_OUT' || (session && session.user.id !== activeUser))
  ) {
    app.replaceChildren()
    location.replace('./admin.html')
  }
})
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
  if (owner && $('#accounts'))
    button('accounts', () => showAccounts({ nav, actions, on }))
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
    showLogin(on, main)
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
  activeUser = session.user.id
  $('#access').innerHTML = '<button class="alt" id="logout">Đăng xuất</button>'
  actions()
  const member = await request(
    db
      .from('admin_users')
      .select('user_id,is_super_admin')
      .eq('user_id', session.user.id)
      .maybeSingle(),
  )
  if (!member) {
    $('#access').insertAdjacentHTML(
      'beforeend',
      `<p>Tài khoản chưa được cấp quyền quản trị hoặc quyền đã bị thu hồi. Hãy liên hệ chủ trang.</p><p>ID của bạn · ${esc(session.user.id)}</p>`,
    )
    return
  }
  owner = member.is_super_admin === true
  $('#mode').textContent = owner ? 'Super Admin' : 'Admin'
  await dashboard()
}
function validTitle(value, lesson) {
  const title = value.trim().normalize('NFC')
  if (!title || title.length > 160)
    throw Error('Tên buổi cần từ 1 đến 160 ký tự.')
  if (
    lessons.some(
      (l) =>
        l.id !== lesson?.id &&
        l.title.normalize('NFC').toLowerCase() === title.toLowerCase(),
    )
  )
    throw Error(
      'Tên buổi đã tồn tại. Chọn tên khác hoặc cập nhật buổi hiện có.',
    )
  return title
}
function manage(l, remove) {
  const dialog = document.createElement('dialog')
  dialog.setAttribute('aria-labelledby', 'dialogTitle')
  dialog.innerHTML = `<form>
 <span class="symbol ${remove ? 'danger' : ''}">${icon(remove ? 'Trash2' : 'Pencil')}</span>
 <h2 id="dialogTitle">${remove ? 'Xóa buổi học?' : 'Đổi tên buổi học'}</h2>
 ${remove ? `<p>Buổi <b>${esc(l.title)}</b> và toàn bộ <b>${l.vocabulary[0].count} từ</b> trong buổi sẽ bị xóa vĩnh viễn. Hãy xuất Excel trước nếu cần bản sao.</p>` : `<label>Tên buổi<input required maxlength="160" value="${esc(l.title)}" autofocus></label>`}
 <div class="actions"><button id="cancel" type="button" class="alt" ${remove ? 'autofocus' : ''}>Hủy</button>
 <button id="confirm" class="${remove ? 'destructive' : ''}">${remove ? 'Xóa vĩnh viễn' : 'Lưu tên'}</button></div></form>`
  document.body.append(dialog)
  dialog.onclose = () => dialog.remove()
  $('#cancel').onclick = () => dialog.close()
  on(
    dialog.querySelector('form'),
    async () => {
      const title = remove
        ? l.title
        : validTitle(dialog.querySelector('input').value, l)
      const confirmButton = $('#confirm')
      if (confirmButton.disabled) return
      confirmButton.disabled = true
      dialog.oncancel = (e) => e.preventDefault()
      $('#cancel').disabled = true
      try {
        const table = db.from('lessons')
        const query = remove ? table.delete() : table.update({ title })
        await request(
          query
            .eq('id', l.id)
            .eq('updated_at', l.updated_at)
            .select('id')
            .single(),
        )
      } finally {
        confirmButton.disabled = false
        dialog.oncancel = null
        dialog.querySelector('#cancel').disabled = false
      }
      dialog.close()
      message = remove
        ? 'Đã xóa buổi “' + title + '”.'
        : 'Đã đổi tên thành “' + title + '”.'
      await dashboard()
    },
    'onsubmit',
  )
  dialog.showModal()
}
async function dashboard() {
  lessons = await catalog()
  const opened = lessons.filter((l) => l.is_open).length
  const total = lessons.reduce((sum, l) => sum + l.vocabulary[0].count, 0)
  app.innerHTML = `<div class="row page-title"><h1>Quản lý buổi học</h1><div class="actions">${owner ? `<button id="accounts" class="alt">${icon('Users')}Quản lý tài khoản</button>` : ''}<a href="./" target="_blank" rel="noopener">Trang học viên ${icon('ArrowUpRight')}</a><button id="logout" class="end">${icon('LogOut')}Đăng xuất</button></div></div>
 ${message ? `<div class="notice">${esc(message)}</div>` : ''}
 <section class="inventory">
 ${[
   [lessons.length, 'Buổi học', 'LibraryBig'],
   [total, 'Từ vựng', 'BookOpen'],
   [opened, 'Đang mở', 'Unlock'],
   [lessons.length - opened, 'Đã khóa', 'LockKeyhole'],
 ]
   .map(
     ([num, label, img]) =>
       `<div><span class="symbol">${icon(img)}</span><div><strong>${num}</strong><small>${label}</small></div></div>`,
   )
   .join('')}
 </section>
 <section class="box importer"><div class="dropzone"><div><h2>${icon('FileSpreadsheet')}Nhập Excel hoặc CSV</h2>
 <p>Mỗi sheet là một buổi. Bạn có thể đổi tên trước khi lưu.</p>
 <small>Cần cột <b>word</b> và <b>meaning_vi</b> · Tối đa 5 MB</small></div>
 <label class="upload">${icon('UploadCloud')}<span><b>Chọn tệp</b> hoặc kéo thả vào đây</span>
 <input type="file" accept=".xlsx,.csv" aria-label="Chọn tệp"></label></div><div id="preview"></div></section>
 <section class="box listing"><div class="row"><h2>${icon('FolderOpen')}Danh sách buổi</h2><button id="export" class="alt" ${lessons.length ? '' : 'disabled'}>${icon('Download')}Xuất Excel</button></div>
 <div class="filters"><label>${icon('Search')}<input id="search" type="search" aria-label="Tìm buổi" placeholder="Tìm buổi theo tên…"></label>
 <select id="filter" aria-label="Lọc trạng thái"><option value="">Tất cả trạng thái</option><option value="open">Đang mở</option><option value="closed">Đã khóa</option></select></div>
 <p id="noMatches" hidden>Không tìm thấy buổi phù hợp.</p>
 ${
   lessons
     .map(
       (l, i) => `<article class="lesson">
 <div class="lessonInfo"><span class="symbol">${icon('BookOpen')}</span><div><h3>${esc(l.title)}</h3>
 <small>${l.vocabulary[0].count} từ · ${date(l)}</small></div></div>
 <span class="status ${l.is_open ? 'open' : ''}">${status(l)}</span>
 <div class="actions"><button class="text" id="sort${i}">Thứ tự ${l.sort_order}</button><button class="alt" id="edit${i}">Xem và sửa</button>
 <button class="toggle" id="lock${i}">${icon(l.is_open ? 'LockKeyhole' : 'Unlock')}${l.is_open ? 'Khóa buổi' : 'Mở buổi'}</button>
 <button class="smallBtn" id="rename${i}" title="Đổi tên" aria-label="Đổi tên ${esc(l.title)}">${icon('Pencil')}</button>
 <button class="smallBtn danger" id="delete${i}" title="Xóa buổi" aria-label="Xóa buổi ${esc(l.title)}">${icon('Trash2')}</button></div></article>`,
     )
     .join('') || '<p>Chưa có buổi học.</p>'
 }</section>`
  message = ''
  actions()
  function filter() {
    let visible = 0
    const query = $('#search').value.trim().toLowerCase()
    const state = $('#filter').value
    app.querySelectorAll('.lesson').forEach((el, i) => {
      const l = lessons[i]
      el.hidden =
        !l.title.toLowerCase().includes(query) ||
        (!!state && l.is_open !== (state === 'open'))
      if (!el.hidden) visible++
    })
    $('#noMatches').hidden = visible > 0 || !lessons.length
  }
  $('#search').oninput = filter
  $('#filter').onchange = filter
  button('export', async () => {
    const sheets = []
    for (const l of lessons)
      sheets.push({ title: l.title, rows: await getWords([l.id]) })
    await download(sheets)
  })
  lessons.forEach((l, i) => {
    button('rename' + i, () => manage(l, false))
    button('delete' + i, () => manage(l, true))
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
      e.target.value = ''
      pending = []
      $('#preview').replaceChildren()
      if (file) {
        pending = (await readSheets(file)).map((s) => ({
          ...s,
          draft: s.title,
          targetId: lessons.find((l) => l.title === s.title)?.id ?? '',
        }))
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
      (s, i) => `<article><h3>Sheet · ${esc(s.title)}</h3>
 <p>${s.rows.length} dòng hợp lệ · ${s.empty} dòng trống · ${s.duplicates.length} từ trùng · ${s.errors.length} lỗi</p>
 <small>Cột nhận diện · ${esc(s.names.filter((n) => fields.includes(n)).join(', '))}</small>
 ${s.duplicates.length ? `<p>Trùng từ và nghĩa ở dòng ${s.duplicates.join(', ')}</p>` : ''}
 ${s.generated ? `<p>${s.generated} mã tự tạo theo dòng. Khi nhập lại, dùng mã từ bản xuất Excel để giữ đúng ID.</p>` : ''}
 ${s.errors.map((err) => `<div class="bad">${esc(err)}</div>`).join('')}
 ${
   s.errors.length
     ? ''
     : `<details><summary>Xem các dòng</summary>${s.rows.map((w) => `<p>${describe(w)}</p>`).join('')}</details>
 <div class="importFields"><label>Đích nhập<select id="target${i}"><option value="">Tạo buổi mới</option>${lessons.map((l, j) => `<option value="${j}" ${l.id === s.targetId ? 'selected' : ''}>Cập nhật · ${esc(l.title)} (${status(l)})</option>`).join('')}</select></label><label>Tên buổi học<input id="title${i}" maxlength="160" required value="${esc(s.draft)}"></label></div>
 <button class="alt" id="compare${i}">Đối chiếu</button><div id="changes${i}"></div>`
 }</article>`,
    )
    .join('')
  pending.forEach((s, i) => {
    if (s.errors.length) return
    const target = $('#target' + i),
      changes = $('#changes' + i)
    const name = $('#title' + i)
    name.oninput = () => {
      s.draft = name.value
      changes.replaceChildren()
    }
    target.onchange = () => {
      const chosen = lessons[target.value]
      s.targetId = chosen?.id ?? ''
      name.value = s.draft = chosen?.title ?? s.title
      changes.replaceChildren()
    }
    button('compare' + i, async () => {
      const l = lessons[target.value]
      const title = validTitle(name.value, l)
      const old = l ? await getWords([l.id]) : []
      const d = diff(old, s.rows)
      changes.innerHTML = `<p>${l && l.title !== title ? esc(l.title) + ' → ' : ''}<b>${esc(title)}</b></p><p>Thêm ${d.added.length} · Sửa ${d.edited.length} · Loại bỏ ${d.removed.length}</p>
 <details><summary>Chi tiết thay đổi</summary>
 ${d.added.map((w) => `<p>+ ${describe(w)}</p>`).join('')}
 ${d.edited.map(([a, b]) => `<p>${esc(a.item_code)} · ${fields.flatMap((k, n) => (cells(a)[n] === cells(b)[n] ? [] : [esc(k + ' ' + cells(a)[n] + ' → ' + cells(b)[n])])).join(' · ')}</p>`).join('')}
 ${d.removed.map((w) => `<p>− ${describe(w)}</p>`).join('')}</details>
 <button id="save${i}">${l ? 'Cập nhật buổi' : 'Tạo buổi khóa'}</button>`
      button('save' + i, async () => {
        if (
          !confirm(
            l
              ? `Cập nhật buổi “${l.title}” từ sheet “${s.title}”? ${l.title !== title ? 'Tên mới là “' + title + '”. ' : ''}Loại bỏ ${d.removed.length} từ. ${l.is_open ? 'Thay đổi sẽ công khai ngay.' : ''}`
              : `Tạo buổi “${title}” từ sheet “${s.title}” với ${s.rows.length} từ?`,
          )
        )
          return
        if (l) await save(l, s.rows, d.removed.length, title)
        else
          await request(
            db.rpc('import_new_lesson', { p_title: title, p_rows: s.rows }),
          )
        pending.splice(i, 1)
        message = 'Đã lưu ' + title + '.'
        await dashboard()
      })
    })
  })
}
async function save(l, rows, removed, title = l.title) {
  await request(
    db.rpc(title === l.title ? 'update_lesson' : 'import_lesson_revision', {
      ...(title !== l.title ? { p_title: title } : {}),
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
