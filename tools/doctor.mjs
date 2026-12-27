import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const portable = join(
  process.env.LOCALAPPDATA || '',
  'Programs',
  'LearnEnglish-GitHubCLI',
  'bin',
  'gh.exe',
)
const gh =
  process.platform === 'win32' && existsSync(portable) ? portable : 'gh'
function probe(name, args) {
  if (
    name === 'supabase' &&
    process.platform === 'win32' &&
    existsSync('node_modules/supabase/package.json')
  ) {
    const cli = JSON.parse(
      readFileSync('node_modules/supabase/package.json', 'utf8'),
    ).bin.supabase
    name = process.execPath
    args = [join('node_modules', 'supabase', cli), ...args]
  }
  return (
    spawnSync(name, args, {
      stdio: 'ignore',
      timeout: 12000,
      windowsHide: true,
    }).status === 0
  )
}
console.log('Node.js', process.version)
for (const [task, name, ...args] of [
  ['Git', 'git', '--version'],
  ['GitHub CLI', gh, '--version'],
  ['GitHub login', gh, 'auth', 'status', '--hostname', 'github.com'],
  ['Supabase CLI', 'supabase', '--version'],
])
  console.log(task, probe(name, args) ? 'OK' : 'Cần kiểm tra')
console.log(
  'Supabase CLI (npm)',
  existsSync('node_modules/supabase/package.json') ? 'Có' : 'Chưa cài',
)
console.log(
  'Cấu hình web',
  existsSync('.env.local')
    ? 'Đã có .env.local'
    : 'Chế độ mẫu nếu chưa đặt biến môi trường',
)
