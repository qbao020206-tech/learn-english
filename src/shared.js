import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const app = document.querySelector('#app')
export const adminPage = location.pathname.endsWith('/admin.html')
export const db =
  url && key
    ? createClient(url, key, {
        global: {
          fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
        },
        auth: {
          persistSession: adminPage,
          autoRefreshToken: adminPage,
          detectSessionInUrl: adminPage,
          storageKey: adminPage ? 'learn-admin' : 'learn-guest',
          flowType: 'pkce',
        },
      })
    : null
document.querySelector('#mode').textContent = db
  ? adminPage
    ? 'Quản trị'
    : 'Học viên'
  : 'Bản mẫu trên máy'
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export async function request(query) {
  const { data, error } = await query
  if (error) throw error
  return data
}
export async function catalog() {
  if (!url)
    return (await import('./demo.json')).default.map((l) => ({
      ...l,
      vocabulary: [{ count: l.words.length }],
    }))
  const rows = []
  for (let i = 0; ; i += 500) {
    const page = await request(
      db
        .from('lessons')
        .select('id,title,is_open,sort_order,updated_at,vocabulary(count)')
        .order('sort_order')
        .order('title')
        .range(i, i + 499),
    )
    rows.push(...page)
    if (page.length < 500) return rows
  }
}
export async function getWords(ids) {
  if (!ids.length) return []
  if (ids.length > 100) {
    const batch = []
    for (let i = 0; i < ids.length; i += 100)
      batch.push(...(await getWords(ids.slice(i, i + 100))))
    return batch
  }
  if (!url)
    return (await catalog())
      .filter((l) => ids.includes(l.id))
      .flatMap((l) => l.words)
  const result = []
  for (let i = 0; ; i += 500) {
    const batch = await request(
      db
        .from('vocabulary')
        .select('*')
        .in('lesson_id', ids)
        .order('lesson_id')
        .order('item_code')
        .range(i, i + 499),
    )
    result.push(...batch)
    if (batch.length < 500) return result
  }
}
import {
  createElement,
  Eye,
  EyeOff,
  Users,
  ShieldCheck,
  UserPlus,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  LibraryBig,
  LockKeyhole,
  ArrowRight,
  Layers,
  Sparkles,
  Trophy,
  Star,
  Pencil,
  Trash2,
  Download,
  UploadCloud,
  Unlock,
  Search,
  Plus,
  Minus,
  FolderOpen,
  ArrowUpRight,
  LogOut,
  Headphones,
  NotebookPen,
  RotateCcw,
  ChevronLeft,
  History,
  Volume2,
  GraduationCap,
  ClipboardList,
  FileSpreadsheet,
} from 'lucide'
const icons = {
  Eye,
  EyeOff,
  Users,
  ShieldCheck,
  UserPlus,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  LibraryBig,
  LockKeyhole,
  ArrowRight,
  Layers,
  Sparkles,
  Trophy,
  Star,
  Pencil,
  Trash2,
  Download,
  UploadCloud,
  Unlock,
  Search,
  Plus,
  Minus,
  FolderOpen,
  ArrowUpRight,
  LogOut,
  Headphones,
  NotebookPen,
  RotateCcw,
  ChevronLeft,
  History,
  Volume2,
  GraduationCap,
  ClipboardList,
  FileSpreadsheet,
}
export const icon = (name) =>
  createElement(icons[name], { 'aria-hidden': 'true' }).outerHTML
export const $ = (selector) => document.querySelector(selector)
$('header strong').innerHTML = `<span>${icon('BookOpen')}</span>Learn English`
export function cardBody(w) {
  return `<h1 lang="en">${esc(w.word)}</h1><div id="meaning" hidden>
 <h2>${esc(w.meaning_vi.join(' · '))}</h2><p>${esc([w.ipa, w.pos].filter(Boolean).join(' · '))}</p>
 <p lang="en">${esc(w.definition_en)}</p><i lang="en">${esc(w.example)}</i></div>`
}
