export const API: string = import.meta.env.VITE_VIDEO_API ?? (import.meta.env.DEV ? 'http://localhost:8000' : '')

export type Voice = { id: string; label: string }
type Counts = { soan: number; video: number }
export type Mascot = { id: string; label: string; name: string }
export type Config = { client_id: string; voices: Voice[]; mascots?: Mascot[]; estimate: Counts; quota: Counts; buy?: boolean }
export type User = { email: string; admin: boolean; left: Counts | null; pending?: boolean } // lượt còn lại (video = kim cương, soan = bút lông chim); quản trị: null
export type Scene = { id: string; part: string; say: string; subtitle: string; board: string[] }
export type Job = {
  id: string
  status: 'cho_soan' | 'dang_soan' | 'cho_duyet' | 'cho_dung' | 'dang_dung' | 'xong' | 'loi'
  step?: string
  title: string
  created: string
  error?: string
  warning?: string
  eta?: number | null
  elapsed?: number | null
  cost?: number
  download?: string
  drive_url?: string
  voice?: string // giọng đã chọn lúc soạn
  mascot?: string
  style?: string
  group?: string // mã đề nhiều bài
  label?: string // "Bài 2"
  part?: number
  owner?: string // chỉ có trong danh sách của quản trị viên
  merged?: boolean // video ghép từ nhiều bài
  script?: { scenes: Scene[] }
  review_notes?: string
  math_notes?: string[]
}

let token = sessionStorage.getItem('edukit_video_token') ?? ''

export function setToken(value: string) {
  token = value
  if (value) sessionStorage.setItem('edukit_video_token', value)
  else sessionStorage.removeItem('edukit_video_token')
}

export async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(API + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return read<T>(response)
}

export async function upload<T>(path: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch(API + path, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  return read<T>(response)
}

const FIELDS: Record<string, string> = { say: 'lời đọc', subtitle: 'phụ đề', board: 'ghi bảng', style: 'phong cách', voice: 'giọng đọc', problem: 'đề bài' }

/** Máy chủ báo lỗi dữ liệu theo từng ô: nói rõ ô nào của cảnh nào để thầy/cô sửa. */
function explain(detail: unknown): string {
  const first = Array.isArray(detail) ? (detail[0] as { loc?: (string | number)[]; msg?: string }) : undefined
  if (!first?.loc) return 'Máy chủ từ chối yêu cầu, hãy kiểm tra dữ liệu.'
  const scene = first.loc.findIndex((part) => part === 'scenes')
  const where = scene >= 0 && typeof first.loc[scene + 1] === 'number' ? `cảnh ${Number(first.loc[scene + 1]) + 1}, ` : ''
  const field = FIELDS[String(first.loc.find((part) => typeof part === 'string' && part in FIELDS) ?? '')] ?? first.loc.join(' ')
  return `Máy chủ từ chối: ${where}ô "${field}" chưa hợp lệ (${first.msg ?? 'sai dữ liệu'}). Thầy/cô sửa ô này rồi thử lại.`
}

async function read<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) setToken('')
    throw new Error(typeof data.detail === 'string' ? data.detail : explain(data.detail))
  }
  return data as T
}
