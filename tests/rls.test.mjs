import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

test('Phân quyền Supabase trên PostgreSQL tạm với auth.uid giả lập', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const admin = '10000000-0000-4000-8000-000000000000'
  const other = '20000000-0000-4000-8000-000000000000'
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, email text, raw_app_meta_data jsonb);
    insert into auth.users values ('${admin}'),('${other}');
    create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('app.uid',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated;`)
  await db.exec(
    readFileSync(
      'supabase/migrations/20261228000100_learn_english.sql',
      'utf8',
    ),
  )
  await db.exec(
    readFileSync(
      'supabase/migrations/20261228000200_update_lesson.sql',
      'utf8',
    ),
  )
  await db.exec(
    readFileSync('supabase/migrations/20261228000300_import_title.sql', 'utf8'),
  )
  await db.exec(
    readFileSync(
      'supabase/migrations/20261228000400_admin_accounts.sql',
      'utf8',
    ),
  )
  const rows = async (sql) => (await db.query(sql)).rows
  const words = () => rows('select word from public.vocabulary')
  const item = { word: 'applicant', meaning_vi: ['ứng viên'], item_code: '01' }
  const add = (title, data) =>
    db.query('select public.import_new_lesson($1,$2::jsonb)', [
      title,
      JSON.stringify(data),
    ])
  await db.exec(
    `insert into public.admin_users values ('${admin}');set role authenticated;set app.uid='${admin}'`,
  )
  await add('A', [item])
  await assert.rejects(add('B', [item, item]), (e) => e.code === '23505')
  assert.equal((await rows('select * from public.lessons')).length, 1)
  assert.equal((await words()).length, 1)
  await db.exec("set role anon;set app.uid=''")
  assert.deepEqual(await words(), [])
  await assert.rejects(
    db.exec('update public.lessons set is_open=true'),
    (e) => e.code === '42501',
  )
  await assert.rejects(add('C', [item]), (e) => e.code === '42501')
  await db.exec(
    `set role authenticated;set app.uid='${other}';update public.lessons set is_open=true`,
  )
  assert.deepEqual(await words(), [])
  await assert.rejects(
    db.exec(`insert into public.admin_users values ('${other}')`),
    (e) => e.code === '42501',
  )
  await assert.rejects(add('D', [item]), (e) => e.code === '42501')
  await db.exec(
    `set app.uid='${admin}';update public.lessons set is_open=true;set role anon;set app.uid=''`,
  )
  assert.deepEqual(await words(), [{ word: 'applicant' }])
  await db.exec(
    `set role authenticated;set app.uid='${admin}';update public.lessons set is_open=false;set role anon;set app.uid=''`,
  )
  assert.deepEqual(await words(), [])
  const version = async () =>
    (
      await rows(
        "select updated_at::text as stamp from public.lessons where title='A'",
      )
    )[0].stamp
  const original = await version()
  const update = (stamp, data, remove = 0, publish = false) =>
    db.query(
      "select public.update_lesson(id,$1,$2,$3,$4) from public.lessons where title='A'",
      [stamp, JSON.stringify(data), remove, publish],
    )
  await assert.rejects(update(original, [item]), (e) => e.code === '42501')
  await db.exec("set role authenticated; set app.uid='" + other + "'")
  await assert.rejects(update(original, [item]), (e) => e.code === '42501')
  await db.exec("set app.uid='" + admin + "'")
  const snapshot = () =>
    rows(
      'select id,item_code,word,revision from public.vocabulary order by item_code',
    )
  const before = await snapshot()
  await update(original, [{ ...item, ipa: 'IPA' }])
  assert.deepEqual(await snapshot(), before)
  await assert.rejects(update(original, [item]), (e) => e.code === '40001')
  const newer = await version()
  await update(newer, [
    { ...item, meaning_vi: ['người nộp đơn'] },
    { ...item, item_code: '02' },
  ])
  const changed = await snapshot()
  assert.equal(changed.length, 2)
  assert.equal(changed[0].id, before[0].id)
  assert.equal(changed[0].revision, 2)
  const latest = await version()
  await assert.rejects(update(latest, [item]), /Unexpected removals/)
  await assert.rejects(update(latest, [{ ...item, word: '' }], 1))
  assert.deepEqual(await snapshot(), changed)
  await db.exec('update public.lessons set is_open=true')
  const open = await version()
  await assert.rejects(update(open, [item], 1), /Confirm publishing/)
  await update(open, [item], 1, true)
  assert.equal((await snapshot()).length, 1)
  await db.exec("set app.uid='" + other + "'")
  assert.deepEqual(await words(), [{ word: 'applicant' }])
  await db.exec('delete from public.vocabulary; delete from public.lessons')
  assert.equal((await words()).length, 1)
  const rename = async (title) =>
    db.query(
      "select public.import_lesson_revision(id,updated_at,$1::jsonb,0,true,$2) from public.lessons where title='A'",
      [JSON.stringify([{ ...item, word: 'changed' }]), title],
    )
  await assert.rejects(rename('Other'), (e) => e.code === '42501')
  await db.exec("set role anon;set app.uid=''")
  await assert.rejects(rename('Other'), (e) => e.code === '42501')
  await assert.rejects(
    db.exec('delete from public.lessons'),
    (e) => e.code === '42501',
  )
  await db.exec("set role authenticated; set app.uid='" + admin + "'")
  await add('Keep', [item])
  const stamp = await version()
  await assert.rejects(rename('Keep'), (e) => e.code === '23505')
  assert.equal(await version(), stamp)
  assert.equal((await words()).filter((w) => w.word === 'changed').length, 0)
  await rename('New')
  assert.equal((await words()).filter((w) => w.word === 'changed').length, 1)
  const stale = await db.query(
    "delete from public.lessons where title='New' and updated_at=$1 returning id",
    [stamp],
  )
  assert.equal(stale.rows.length, 0)
  await db.exec("delete from public.lessons where title='New'")
  assert.deepEqual(await words(), [{ word: 'applicant' }])
  await add('New', [item])
  assert.equal((await words()).length, 2)
  const list = () => rows('select * from public.managed_accounts()')
  const toggle = (id, active) =>
    rows(`select * from public.managed_accounts('${id}', ${active})`)
  const denied = (err) => err.code === '42501'
  await db.exec(`reset role;
    update public.admin_users set is_super_admin = true;
    update auth.users set email='admin@example.test',raw_app_meta_data='{"learn_english_admin":true,"learn_english_name":"Admin"}' where id='${other}';
    set role anon`)
  await assert.rejects(list(), denied)
  await db.exec('set role authenticated')
  await assert.rejects(list(), denied)
  await assert.rejects(toggle(other, true), denied)
  await db.exec('set role service_role')
  await assert.rejects(toggle(admin, false), denied)
  assert.deepEqual(await list(), [
    {
      id: other,
      email: 'admin@example.test',
      display_name: 'Admin',
      enabled: false,
    },
  ])
  assert.equal((await toggle(other, true))[0].enabled, true)
  await db.exec(`set role authenticated;set app.uid='${other}'`)
  assert.deepEqual(await rows('select * from public.admin_users'), [
    { user_id: other, is_super_admin: false },
  ])
  await add('Granted', [item])
  await assert.rejects(list(), denied)
  await assert.rejects(toggle(other, false), denied)
  await assert.rejects(
    db.exec('update public.admin_users set is_super_admin=true'),
    denied,
  )
  await db.exec('set role service_role')
  assert.equal((await toggle(other, false))[0].enabled, false)
  await db.exec('set role authenticated')
  await assert.rejects(add('Revoked', [item]), denied)
  await db.exec('set role service_role')
  await toggle(other, true)
  await db.exec(`reset role;delete from auth.users where id='${other}'`)
  assert.deepEqual(await list(), [])
  assert.deepEqual(await rows('select * from public.admin_users'), [
    { user_id: admin, is_super_admin: true },
  ])
  assert.equal(
    (await rows("select * from public.lessons where title='Granted'")).length,
    1,
  )
})
