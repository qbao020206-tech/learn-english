import { app, db, $, esc, icon } from './shared.js'

function credentials(create) {
  return `<label>Email<input id="email" type="email" required maxlength="254" placeholder="ten@example.com" autocomplete="username"></label>
  <label for="password">Mật khẩu</label>
  <div class="passwordField">
    <input type="password" id="password" required autocomplete="${create ? 'new' : 'current'}-password" ${create ? 'minlength="12" placeholder="Ít nhất 12 ký tự"' : ''}>
    <button type="button" class="text" id="reveal" aria-label="Hiện mật khẩu">${icon('Eye')}</button>
  </div>`
}

function bindPassword(input = $('#password'), toggle = $('#reveal')) {
  toggle.onclick = (event) => {
    const show = input.type === 'password'
    input.type = show ? 'text' : 'password'
    event.currentTarget.innerHTML = icon(show ? 'EyeOff' : 'Eye')
    event.currentTarget.setAttribute(
      'aria-label',
      show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu',
    )
  }
}

export function showLogin(on, main) {
  $('#access').innerHTML = `<form id="signIn" method="post">
    ${credentials(false)}
    <p id="loginError" role="alert" hidden></p>
    <button class="wide">Đăng nhập</button>
    </form><div class="divider">hoặc</div>
    <button class="wide" id="login">Đăng nhập bằng GitHub</button>`
  bindPassword()
  on(
    $('#signIn'),
    async () => {
      const { error } = await db.auth.signInWithPassword({
        email: $('#email').value.trim(),
        password: $('#password').value,
      })
      $('#password').value = ''
      if (error) {
        const notice = $('#loginError')
        notice.hidden = false
        notice.textContent =
          error.status === 429
            ? 'Đã thử quá nhiều lần. Vui lòng đợi rồi đăng nhập lại.'
            : error.code === 'invalid_credentials'
              ? 'Email hoặc mật khẩu không đúng.'
              : 'Không thể đăng nhập. Kiểm tra kết nối hoặc liên hệ chủ trang.'
        return
      }
      await main()
    },
    'onsubmit',
  )
}

async function call(body) {
  const { data, error } = await db.functions.invoke('manage-admins', { body })
  if (!error) return data
  const messages = {
    owner: 'Chỉ Super Admin đăng nhập bằng GitHub được quản lý tài khoản.',
    session: 'Phiên đã hết hạn. Hãy đăng nhập lại bằng GitHub.',
    invalid: 'Kiểm tra tên, email và mật khẩu từ 12 ký tự, tối đa 72 byte.',
    duplicate: 'Email đã có tài khoản. Hãy dùng email khác.',
    create: 'Chưa tạo được tài khoản. Kiểm tra email và độ mạnh mật khẩu.',
    update: 'Chưa lưu được thay đổi. Hãy kiểm tra email và mật khẩu mới.',
    check_grant:
      'Tài khoản đã tạo. Hãy tải lại danh sách và kiểm tra quyền Admin.',
    account:
      'Tài khoản đã thay đổi hoặc không còn tồn tại. Hãy tải lại danh sách.',
  }
  const result = await error.context?.json?.().catch(() => null)
  throw Error(
    messages[result?.code] ||
      'Không thể xác nhận thao tác. Hãy tải lại danh sách và kiểm tra kết nối.',
  )
}

function openProfile(account, refresh, owner = false) {
  const dialog = document.createElement('dialog')
  dialog.className = 'profileDialog'
  dialog.setAttribute('aria-labelledby', 'profileTitle')
  const date = (value, fallback) =>
    value
      ? new Date(value).toLocaleString('vi-VN', {
          dateStyle: 'short',
          timeStyle: 'short',
        })
      : fallback
  const active = owner || account.enabled
  dialog.innerHTML = `<form method="post">
    <div class="row">
      <span class="symbol">${icon(owner ? 'ShieldCheck' : 'Users')}</span>
      <span class="status ${active ? 'open' : ''}">${owner ? 'Super Admin · GitHub' : active ? 'Admin · Đang hoạt động' : 'Admin · Đã thu hồi quyền'}</span>
    </div>
    <h2 id="profileTitle">Thông tin tài khoản</h2>
    <dl><div><dt>Ngày tạo</dt><dd>${date(account.created_at, 'Chưa có dữ liệu')}</dd></div>
    <div><dt>Đăng nhập gần nhất</dt><dd>${date(account.last_sign_in_at, 'Chưa đăng nhập')}</dd></div></dl>
    <label>Tên hiển thị<input id="profileName" maxlength="80" required value="${esc(account.display_name)}" ${owner ? 'readonly' : ''}></label>
    <label>Email<input id="profileEmail" type="email" maxlength="254" autocomplete="off" required value="${esc(account.email)}" ${owner ? 'readonly' : ''}></label>
    ${
      owner
        ? `<p>Tài khoản chủ trang đăng nhập bằng GitHub. Bạn có thể chỉnh sửa hồ sơ trên GitHub.</p>`
        : `<label class="check"><input type="checkbox" id="resetPassword">Đặt mật khẩu mới</label>
      <div id="newPasswordFields" hidden>
        <label for="profilePassword">Mật khẩu mới</label>
        <div class="passwordField">
          <input type="password" id="profilePassword" autocomplete="new-password" minlength="12" placeholder="Ít nhất 12 ký tự" disabled>
          <button type="button" id="profileReveal" class="text" aria-label="Hiện mật khẩu">${icon('Eye')}</button>
        </div>
        <label>Nhập lại mật khẩu mới<input id="repeatPassword" type="password" autocomplete="new-password" disabled></label>
      </div>`
    }
    <p id="profileError" role="alert" hidden></p>
    <div class="actions">
      <button type="button" class="alt" id="closeProfile">${owner ? 'Đóng' : 'Hủy'}</button>
      ${owner ? '<a href="https://github.com/settings/profile" target="_blank" rel="noopener">Sửa trên GitHub ↗</a>' : '<button id="saveProfile">Lưu thay đổi</button>'}
    </div>
  </form>`
  app.append(dialog)
  dialog.onclose = () => dialog.remove()
  $('#closeProfile').onclick = () => dialog.close()
  dialog.showModal()
  if (owner) return
  const form = dialog.querySelector('form')
  const password = $('#profilePassword')
  const repeat = $('#repeatPassword')
  const reset = $('#resetPassword')
  const reveal = $('#profileReveal')
  const error = $('#profileError')
  bindPassword(password, reveal)
  reset.onchange = () => {
    $('#newPasswordFields').hidden = !reset.checked
    for (const field of [password, repeat]) {
      field.disabled = !reset.checked
      field.required = reset.checked
      field.value = ''
    }
    if (password.type === 'text') reveal.click()
    if (reset.checked) password.focus()
    error.hidden = true
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (form.inert) return
    error.hidden = true
    const name = $('#profileName').value.trim()
    const email = $('#profileEmail').value.trim().toLowerCase()
    const emailChanged = email !== account.email
    try {
      if (!name) throw Error('Hãy nhập tên hiển thị.')
      if (reset.checked) {
        if (
          password.value.trim().length < 12 ||
          new TextEncoder().encode(password.value).length > 72
        )
          throw Error('Mật khẩu mới cần từ 12 ký tự, tối đa 72 byte.')
        if (password.value !== repeat.value)
          throw Error('Hai mật khẩu chưa khớp.')
      }
      if (!emailChanged && !reset.checked && name === account.display_name) {
        dialog.close()
        return
      }
      if (
        emailChanged &&
        !confirm(
          'Đổi email đăng nhập từ ' +
            account.email +
            ' sang ' +
            email +
            '? Hãy xác minh địa chỉ với người nhận. Hệ thống không gửi thư xác nhận.',
        )
      )
        return
      if (reset.checked && !confirm('Đặt mật khẩu mới cho ' + email + '?'))
        return
      form.inert = true
      dialog.oncancel = (e) => e.preventDefault()
      await call({
        action: 'update',
        id: account.id,
        updated_at: account.updated_at,
        name,
        email,
        ...(reset.checked ? { password: password.value } : {}),
      })
      dialog.close()
      await refresh('Đã cập nhật tài khoản ' + name + '.')
    } catch (e) {
      error.textContent = e.message
      error.hidden = false
      error.scrollIntoView({ block: 'nearest' })
    } finally {
      form.inert = false
      dialog.oncancel = null
    }
  }
}

export async function showAccounts({ nav, actions, on }) {
  app.innerHTML = `${nav()}
    <h1>Quản lý tài khoản</h1>
    <div class="accountLayout">
    <section class="box"><h2>${icon('UserPlus')}Tạo tài khoản Admin</h2>
    <p>Admin được nhập, sửa, khóa và xóa buổi học. Chỉ bạn có quyền quản lý tài khoản.</p>
    <form method="post" id="newAdmin">
      <label>Tên hiển thị<input id="displayName" maxlength="80" required></label>
      ${credentials(true)}
      <small>Dùng email bạn đã xác minh với người nhận. Hệ thống không gửi thư xác nhận.</small>
      <button class="wide">${icon('Plus')}Tạo và cấp quyền</button>
    </form></section>
    <section class="box"><div class="row"><h2>${icon('Users')}Danh sách tài khoản</h2>
    <button class="text" id="refresh">${icon('RotateCcw')}Tải lại</button></div>
    <p id="accountStatus" role="status" hidden></p>
    <button class="accountLink accountRow" id="ownerProfile" hidden><b>${icon('ShieldCheck')} Bạn · GitHub</b><span class="status open">Super Admin</span></button>
    <div id="directory"></div></section></div>`
  actions()
  bindPassword()
  const status = $('#accountStatus')
  async function refresh(message = '') {
    const directory = $('#directory')
    directory.textContent = 'Đang tải…'
    status.hidden = !message
    status.textContent = message
    let accounts
    const self = $('#ownerProfile')
    self.hidden = true
    try {
      const result = await call({ action: 'list' })
      accounts = result.accounts
      if (result.owner) {
        self.hidden = false
        self.onclick = () => openProfile(result.owner, refresh, true)
      }
    } catch (e) {
      directory.textContent = e.message
      return
    }
    directory.innerHTML =
      accounts
        .map(
          (a, i) => `<article class="row accountRow">
      <button class="accountLink" id="profile${i}" aria-label="Xem và sửa ${esc(a.display_name)}">
      <span><b>${esc(a.display_name)} ${icon('Pencil')}</b><small>${esc(a.email)}</small></span>
      <span class="status ${a.enabled ? 'open' : ''}">${a.enabled ? 'Admin' : 'Đã thu hồi'}</span>
      </button>
      <div class="actions"><button class="alt" id="access${i}">${a.enabled ? 'Thu hồi quyền' : 'Cấp lại quyền'}</button>
      <button class="smallBtn danger" id="remove${i}" aria-label="Xóa tài khoản ${esc(a.email)}">${icon('Trash2')}</button></div>
      </article>`,
        )
        .join('') || '<p>Chưa có Admin khác.</p>'
    accounts.forEach((a, i) => {
      const profile = $('#profile' + i)
      profile.onclick = async () => {
        if (app.inert) return
        app.inert = true
        try {
          const { account } = await call({ action: 'details', id: a.id })
          app.inert = false
          if (profile.isConnected) openProfile(account, refresh)
        } catch (e) {
          status.textContent = e.message
          status.hidden = false
        } finally {
          app.inert = false
        }
      }
      on($('#access' + i), async () => {
        const label = a.enabled ? 'Thu hồi quyền' : 'Cấp lại quyền'
        if (!confirm(label + ' quản trị cho ' + a.email + '?')) return
        await call({ action: 'setAccess', id: a.id, enabled: !a.enabled })
        await refresh(
          a.enabled
            ? 'Đã thu hồi quyền quản trị.'
            : 'Đã cấp lại quyền quản trị.',
        )
      })
      on($('#remove' + i), async () => {
        if (
          !confirm(
            'Xóa vĩnh viễn tài khoản ' +
              a.email +
              '? Các buổi học vẫn được giữ lại.',
          )
        )
          return
        await call({ action: 'delete', id: a.id })
        await refresh('Đã xóa tài khoản.')
      })
    })
  }
  on($('#refresh'), () => refresh())
  on(
    $('#newAdmin'),
    async (e) => {
      const name = $('#displayName').value.trim()
      const email = $('#email').value.trim()
      const password = $('#password').value
      if (
        !name ||
        password.trim().length < 12 ||
        new TextEncoder().encode(password).length > 72
      )
        throw Error('Nhập tên và mật khẩu từ 12 ký tự, tối đa 72 byte.')
      if (
        !confirm(
          'Cấp quyền Admin cho ' +
            name +
            ' (' +
            email +
            ')? Người này có thể xóa buổi học.',
        )
      )
        return
      try {
        await call({ action: 'create', name, email, password })
      } finally {
        $('#password').value = ''
        if ($('#password').type === 'text') $('#reveal').click()
      }
      e.target.reset()
      await refresh(
        'Đã cấp quyền cho ' +
          email +
          '. Hãy gửi thông tin đăng nhập qua kênh riêng.',
      )
    },
    'onsubmit',
  )
  await refresh()
}
