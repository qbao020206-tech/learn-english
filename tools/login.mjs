import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

if (!process.stdin.isTTY) throw Error('Cần terminal tương tác để đăng nhập.')
const portable = join(
  process.env.LOCALAPPDATA || '',
  'Programs',
  'LearnEnglish-GitHubCLI',
  'bin',
  'gh.exe',
)
const gh =
  process.platform === 'win32' && existsSync(portable) ? portable : 'gh'
function ensureLogin(program, check, login) {
  const status = spawnSync(program, check, { stdio: 'ignore' })
  if (status.error) throw status.error
  if (status.status === 0) return true
  const result = spawnSync(program, login, { stdio: 'inherit' })
  if (result.error) throw result.error
  return result.status === 0
}
const github = ensureLogin(
  gh,
  ['auth', 'status', '--hostname', 'github.com'],
  [
    'auth',
    'login',
    '--hostname',
    'github.com',
    '--web',
    '--git-protocol',
    'https',
  ],
)
const supabase = ensureLogin(
  process.execPath,
  ['node_modules/supabase/dist/supabase.js', 'orgs', 'list'],
  ['node_modules/supabase/dist/supabase.js', 'login'],
)
if (!github || !supabase) process.exitCode = 1
else console.log('Đã đăng nhập GitHub CLI và Supabase CLI.')
