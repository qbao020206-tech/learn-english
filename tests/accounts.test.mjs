import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { manage } from '../supabase/functions/manage-admins/handler.js'

const owner = '10000000-0000-4000-8000-000000000000'
const target = '20000000-0000-4000-8000-000000000000'
const origin = 'https://qbao020206-tech.github.io'

function setup({
  superAdmin = true,
  provider = 'github',
  method = 'oauth',
  invalid = false,
  duplicate = false,
} = {}) {
  const calls = []
  const service = createClient('https://mock.invalid', 'unit-test-only', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (url, opts) => {
        const path = new URL(url).pathname
        const body = opts.body && JSON.parse(opts.body)
        calls.push({ path, body, method: opts.method })
        if (path === '/auth/v1/user')
          return invalid
            ? Response.json({ message: 'invalid' }, { status: 401 })
            : Response.json({ id: owner, identities: [{ provider }] })
        if (path === '/rest/v1/admin_users') {
          const query = new URL(url).searchParams
          assert.equal(query.get('is_super_admin'), 'eq.true')
          assert.equal(query.get('user_id'), 'eq.' + owner)
          return Response.json(superAdmin ? [{ user_id: owner }] : [])
        }
        if (
          path === '/auth/v1/admin/users' ||
          (opts.method === 'PUT' && path === '/auth/v1/admin/users/' + target)
        )
          return duplicate
            ? Response.json(
                {
                  msg: 'email_exists',
                  code: 'email_exists',
                  error_code: 'email_exists',
                },
                {
                  status: 422,
                  headers: { 'x-supabase-api-version': '2024-01-01' },
                },
              )
            : Response.json({ id: target })
        if (path === '/rest/v1/rpc/managed_accounts')
          return Response.json(
            !body?.p_id || body.p_id === target
              ? [
                  {
                    id: target,
                    enabled: body?.p_enabled ?? false,
                    email: 'old@example.test',
                    display_name: 'Old',
                  },
                ]
              : [],
          )
        if (
          path === '/auth/v1/admin/users/' + target &&
          ['GET', 'DELETE'].includes(opts.method)
        )
          return Response.json({
            id: target,
            email: 'old@example.test',
            app_metadata: {
              learn_english_admin: true,
              learn_english_name: 'Old',
              private_field: 'hidden',
            },
            updated_at: 'stamp',
            created_at: 'created',
            last_sign_in_at: null,
          })
        return Response.json({}, { status: 400 })
      },
    },
  })
  const token =
    'mock.' +
    Buffer.from(JSON.stringify({ amr: [{ method }] })).toString('base64url') +
    '.test'
  const run = (body, headers = { origin, authorization: 'Bearer ' + token }) =>
    manage(
      new Request('https://mock.invalid', {
        method: 'POST',
        body: JSON.stringify(body),
        headers,
      }),
      service,
    )
  return { calls, run }
}

test('Only verified GitHub OAuth and current owner may call account operations', async () => {
  for (const [config, status] of [
    [{ invalid: true }, 401],
    [{ superAdmin: false }, 403],
    [{ provider: 'email' }, 403],
    [{ method: 'password' }, 403],
  ]) {
    const { run, calls } = setup(config)
    for (const action of [
      'list',
      'create',
      'delete',
      'setAccess',
      'details',
      'update',
    ])
      assert.equal(
        (await run({ action, id: target, enabled: true })).status,
        status,
      )
    assert.ok(
      calls.every((c) =>
        ['/auth/v1/user', '/rest/v1/admin_users'].includes(c.path),
      ),
    )
  }
  const { run, calls } = setup()
  assert.equal((await run({}, {})).status, 401)
  assert.equal((await run({}, { origin: 'https://other.invalid' })).status, 403)
  assert.equal(calls.length, 0)
})

test('Create only a new Admin and do not return credentials or promote duplicates', async () => {
  const { run, calls } = setup()
  const form = {
    action: 'create',
    email: 'EXAMPLE@example.test',
    name: ' Admin ',
    password: 'example only 123',
    is_super_admin: true,
  }
  assert.equal((await run({ ...form, password: 'short' })).status, 400)
  const response = await run(form)
  assert.deepEqual(await response.json(), { ok: true })
  assert.deepEqual(calls.at(-2).body.app_metadata, {
    learn_english_admin: true,
    learn_english_name: 'Admin',
  })
  assert.equal(calls.at(-2).body.email, 'example@example.test')
  assert.deepEqual(calls.at(-1).body, { p_id: target, p_enabled: true })
  const other = setup({ duplicate: true })
  assert.equal((await other.run(form)).status, 422)
  assert.equal(other.calls.at(-1).path, '/auth/v1/admin/users')
})

test('List, revoke, restore and delete managed users only', async () => {
  const { run, calls } = setup()
  assert.equal((await run({ action: 'list' })).status, 200)
  for (const enabled of [false, true]) {
    assert.equal(
      (await run({ action: 'setAccess', id: target, enabled })).status,
      200,
    )
    assert.deepEqual(calls.at(-1).body, { p_id: target, p_enabled: enabled })
  }
  assert.equal((await run({ action: 'delete', id: owner })).status, 400)
  assert.equal(
    (await run({ action: 'delete', id: target.replace('2', '3') })).status,
    409,
  )
  assert.ok(!calls.some((c) => c.method === 'DELETE'))
  assert.equal((await run({ action: 'delete', id: target })).status, 200)
  assert.equal(calls.at(-1).method, 'DELETE')
})

test('Account details only include profile fields, editing a revoked account preserves its role', async () => {
  const { run, calls } = setup()
  const response = await run({ action: 'details', id: target })
  assert.deepEqual(await response.json(), {
    account: {
      id: target,
      email: 'old@example.test',
      display_name: 'Old',
      enabled: false,
      updated_at: 'stamp',
      created_at: 'created',
      last_sign_in_at: null,
    },
  })
  const input = {
    action: 'update',
    id: target,
    name: '  Updated ',
    email: 'old@example.test',
    updated_at: 'stamp',
    enabled: true,
    is_super_admin: true,
    app_metadata: { learn_english_admin: false },
    role: 'service_role',
  }
  assert.equal((await run(input)).status, 200)
  assert.equal(calls.at(-1).method, 'PUT')
  assert.deepEqual(calls.at(-1).body, {
    app_metadata: { learn_english_name: 'Updated' },
  })
  const password = 'test fixture 123'
  const result = await run({
    ...input,
    name: 'Old',
    email: 'New@example.test',
    password,
  })
  assert.deepEqual(await result.json(), { ok: true })
  assert.deepEqual(calls.at(-1).body, {
    email: 'new@example.test',
    email_confirm: true,
    password,
  })
  assert.ok(
    calls
      .filter((c) => c.path.includes('managed_accounts'))
      .every((c) => c.body.p_enabled === undefined),
  )
})

test('Refuse unmanaged, stale or invalid updates and report duplicate email', async () => {
  const { run, calls } = setup()
  const input = {
    action: 'update',
    id: target,
    name: 'Name',
    email: 'new@example.test',
    updated_at: 'stamp',
  }
  for (const action of ['details', 'update']) {
    assert.equal((await run({ ...input, action, id: owner })).status, 400)
    assert.equal(
      (await run({ ...input, action, id: target.replace('2', '3') })).status,
      409,
    )
  }
  assert.equal((await run({ ...input, updated_at: 'stale' })).status, 409)
  for (const invalid of [
    { name: ' ' },
    { email: 'invalid' },
    { password: '' },
    { password: 'short' },
    { password: 'ê'.repeat(37) },
  ])
    assert.equal((await run({ ...input, ...invalid })).status, 400)
  assert.ok(!calls.some((c) => c.method === 'PUT'))
  const duplicate = await setup({ duplicate: true }).run(input)
  assert.equal(duplicate.status, 422)
  assert.deepEqual(await duplicate.json(), { code: 'duplicate' })
})
