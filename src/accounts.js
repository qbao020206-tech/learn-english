import { app, db, $, esc, icon } from './shared.js'

function credentials(create) {
  return `<label>Email<input id="email" type="email" required maxlength="254" placeholder="ten@example.com" autocomplete="username"></label>
  <label for="password">Mật khẩu</label>
  <div class="passwordField">
    <input type="password" id="password" required autocomplete="${create ? 'new' : 'current'}-password" ${create ? 'minlength="12" placeholder="Ít nhất 12 ký tự"' : ''}>
    <button type="button" class="text" id="reveal" aria-label="Hiện mật khẩu">${icon('Eye')}</button>
  </div>`
}

function bindPassword() {
  const input = $('#password')
  $('#reveal').onclick = (event) => {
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
    <div class="row accountRow"><b>${icon('ShieldCheck')} Bạn · GitHub</b><span class="status open">Super Admin</span></div>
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
    try {
      accounts = (await call({ action: 'list' })).accounts
    } catch (e) {
      directory.textContent = e.message
      return
    }
    directory.innerHTML =
      accounts
        .map(
          (a, i) => `<article class="row accountRow">
      <div><b>${esc(a.display_name)}</b><small>${esc(a.email)}</small></div>
      <span class="status ${a.enabled ? 'open' : ''}">${a.enabled ? 'Admin' : 'Đã thu hồi'}</span>
      <div class="actions"><button class="alt" id="access${i}">${a.enabled ? 'Thu hồi quyền' : 'Cấp lại quyền'}</button>
      <button class="smallBtn danger" id="remove${i}" aria-label="Xóa tài khoản ${esc(a.email)}">${icon('Trash2')}</button></div>
      </article>`,
        )
        .join('') || '<p>Chưa có Admin khác.</p>'
    accounts.forEach((a, i) => {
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
