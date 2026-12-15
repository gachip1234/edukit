export const API: string = import.meta.env.VITE_VIDEO_API ?? (import.meta.env.DEV ? 'http://localhost:8000' : '')

export type Voice = { id: string; label: string }
type Counts = { soan: number; video: number }
export type Config = { client_id: string; voices: Voice[]; estimate: Counts; quota: Counts }
export type User = { email: string; admin: boolean; left: Counts | null } // lượt còn lại hôm nay; quản trị: null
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
  download?: string
  drive_url?: string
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

async function read<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) setToken('')
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Máy chủ từ chối yêu cầu, hãy kiểm tra dữ liệu.')
  }
  return data as T
}
