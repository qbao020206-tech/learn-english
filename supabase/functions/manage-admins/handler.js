const origins = new Set([
  'https://qbao020206-tech.github.io',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
])

function oauthSession(token) {
  // Only read claims after Auth has verified this exact access token.
  const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(atob(encoded)).amr?.some((item) => item.method === 'oauth')
}

function accountFields(input, creating) {
  const name = typeof input.name === 'string' && input.name.trim()
  const email =
    typeof input.email === 'string' && input.email.trim().toLowerCase()
  const password = input.password
  if (
    !name ||
    name.length > 80 ||
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    return null
  if (
    (creating || password !== undefined) &&
    (typeof password !== 'string' ||
      password.trim().length < 12 ||
      new TextEncoder().encode(password).length > 72)
  )
    return null
  return { name, email, password }
}

function authError(error, fallback) {
  return ['email_exists', 'user_already_exists'].includes(error?.code)
    ? 'duplicate'
    : fallback
}

export async function manage(req, service) {
  const origin = req.headers.get('origin')
  if (origin && !origins.has(origin)) return new Response(null, { status: 403 })
  const headers = {
    'Access-Control-Allow-Origin':
      origin || 'https://qbao020206-tech.github.io',
    'Access-Control-Allow-Headers':
      'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  }
  const reply = (body, status = 200) => Response.json(body, { status, headers })
  const fail = (code, status) => reply({ code }, status)
  if (req.method === 'OPTIONS')
    return new Response(null, { headers, status: 204 })
  if (req.method !== 'POST') return fail('method', 405)
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return fail('session', 401)

  try {
    const {
      data: { user },
      error,
    } = await service.auth.getUser(token)
    if (error || !user) return fail('session', 401)
    if (
      !user.identities?.some((i) => i.provider === 'github') ||
      !oauthSession(token)
    )
      return fail('owner', 403)
    const role = await service
      .from('admin_users')
      .select('user_id')
      .eq('user_id', user.id)
      .eq('is_super_admin', true)
      .maybeSingle()
    if (role.error) return fail('service', 503)
    if (!role.data) return fail('owner', 403)

    const input = await req.json().catch(() => null)
    if (input?.action === 'list') {
      const result = await service.rpc('managed_accounts')
      if (result.error) return fail('service', 503)
      return reply({
        accounts: result.data,
        owner: {
          display_name:
            user.user_metadata?.full_name ||
            user.user_metadata?.user_name ||
            'GitHub',
          email: user.email,
          created_at: user.created_at,
          last_sign_in_at: user.last_sign_in_at,
        },
      })
    }
    if (input?.action === 'create') {
      const fields = accountFields(input, true)
      if (!fields) return fail('invalid', 400)
      const { name, email, password } = fields
      const created = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { learn_english_admin: true, learn_english_name: name },
      })
      if (created.error || !created.data.user)
        return fail(authError(created.error, 'create'), 422)
      // Never grant access to an existing account by matching email.
      const grant = await service.rpc('managed_accounts', {
        p_id: created.data.user.id,
        p_enabled: true,
      })
      if (grant.error || !grant.data?.[0]?.enabled)
        return fail('check_grant', 503)
      return reply({ ok: true })
    }

    const id = input?.id
    if (
      typeof id !== 'string' ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
      id.toLowerCase() === user.id
    )
      return fail('invalid', 400)
    if (input.action === 'setAccess' && typeof input.enabled === 'boolean') {
      const result = await service.rpc('managed_accounts', {
        p_id: id,
        p_enabled: input.enabled,
      })
      if (result.error || !result.data?.length) return fail('account', 409)
      return reply({ ok: true })
    }
    if (['details', 'update', 'delete'].includes(input.action)) {
      const target = await service.rpc('managed_accounts', { p_id: id })
      const account = target.data?.[0]
      if (target.error || account?.id !== id) return fail('account', 409)
      if (input.action !== 'delete') {
        const result = await service.auth.admin.getUserById(id)
        const current = result.data?.user
        if (
          result.error ||
          current?.id !== id ||
          current.app_metadata?.learn_english_admin !== true ||
          !current.updated_at ||
          current.email !== account.email ||
          current.app_metadata.learn_english_name !== account.display_name
        )
          return fail('account', 409)
        if (input.action === 'details') {
          return reply({
            account: {
              id,
              email: account.email,
              display_name: account.display_name,
              enabled: account.enabled,
              created_at: current.created_at,
              last_sign_in_at: current.last_sign_in_at,
              updated_at: current.updated_at,
            },
          })
        }
        if (input.updated_at !== current.updated_at) return fail('account', 409)
        const fields = accountFields(input, false)
        if (!fields) return fail('invalid', 400)
        const changes = {}
        if (fields.name !== account.display_name)
          changes.app_metadata = { learn_english_name: fields.name }
        if (fields.email !== account.email) {
          changes.email = fields.email
          changes.email_confirm = true
        }
        if (fields.password !== undefined) changes.password = fields.password
        if (!Object.keys(changes).length) return reply({ ok: true })
        const saved = await service.auth.admin.updateUserById(id, changes)
        if (saved.error || saved.data?.user?.id !== id)
          return fail(authError(saved.error, 'update'), 422)
        return reply({ ok: true })
      }
      const result = await service.auth.admin.deleteUser(id)
      if (result.error) return fail('account', 409)
      return reply({ ok: true })
    }
    return fail('invalid', 400)
  } catch {
    return fail('service', 503)
  }
}
