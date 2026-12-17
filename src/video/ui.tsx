import { Home, Monitor, Moon, Sun, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTheme } from '../utils/useTheme'
import type { Job } from './api'

export const card = 'neon-frame rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5'
// chữ 16px trên điện thoại để iPhone không tự phóng to khi bấm vào ô nhập
export const field =
  'w-full rounded-xl border border-slate-300 bg-white p-2.5 text-base focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none md:text-sm'
export const primary =
  'btn btn-solid inline-flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 text-sm font-bold text-white disabled:from-slate-300 disabled:to-slate-300'
export const secondary =
  'btn inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-4 text-sm font-semibold text-slate-700'

export const STATUS: Record<Job['status'], string> = {
  cho_soan: 'Chờ soạn',
  dang_soan: 'Đang soạn lời giải',
  cho_duyet: 'Chờ duyệt',
  cho_dung: 'Chờ dựng video',
  dang_dung: 'Đang tạo video',
  xong: 'Đã xong',
  loi: 'Bị lỗi',
}

export const RUNNING: Job['status'][] = ['cho_soan', 'dang_soan', 'cho_dung', 'dang_dung']

const TONE: Record<Job['status'], string> = {
  cho_soan: 'bg-slate-100 text-slate-600',
  dang_soan: 'bg-blue-100 text-blue-700',
  cho_duyet: 'bg-amber-100 text-amber-800',
  cho_dung: 'bg-slate-100 text-slate-600',
  dang_dung: 'bg-blue-100 text-blue-700',
  xong: 'bg-emerald-100 text-emerald-700',
  loi: 'bg-red-100 text-red-700',
}

export function Chip({ status }: { status: Job['status'] }) {
  return (
    <span className={`inline-block shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status]}`}>
      {STATUS[status]}
    </span>
  )
}

const STEPS = ['Đề bài', 'Duyệt lời giải', 'Video']

/** Ba bước làm video, sáng bước đang ở. */
const FACES_LEFT = ['cu', 'meo', 'cao', 'tho'] // ảnh gốc nhìn sang trái: lật lại để chạy hướng về phía trước

/** Thanh tiến độ: mỗi 1% thời gian dự kiến thì dài thêm một đoạn, có số phần trăm. */
export function Progress({ job, label }: { job: Job; label?: string }) {
  const [now, setNow] = useState(() => Date.now())
  const [got, setGot] = useState(() => Date.now())
  useEffect(() => setGot(Date.now()), [job.elapsed, job.status, job.step])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  const waiting = job.elapsed == null
  const cost = Math.max(job.cost ?? 180, 30)
  const seconds = waiting ? 0 : (job.elapsed ?? 0) + Math.max(0, now - got) / 1000
  const pct = waiting ? 0 : Math.min(99, Math.floor((seconds / cost) * 100))
  return (
    <div className="mt-4">
      <div className="mb-1.5 flex items-end justify-between gap-3">
        <span className="text-sm font-medium text-blue-700">{waiting ? 'Đang chờ đến lượt...' : label || 'Đang xử lý...'}</span>
        <span className="text-2xl leading-none font-bold tabular-nums text-blue-700">
          {pct}
          <span className="text-sm font-semibold">%</span>
        </span>
      </div>
      <div className="relative pt-7">
        {/* linh thú nhỏ chạy ngay đầu thanh */}
        <div
          className="pointer-events-none absolute top-0 z-10 w-8 transition-[left] duration-700 ease-out"
          style={{ left: `clamp(14px, ${waiting ? 0 : Math.max(pct, 2)}%, calc(100% - 14px))`, transform: 'translateX(-50%)' }}
        >
          <span className="block" style={{ transform: FACES_LEFT.includes(job.mascot || 'cu') ? 'scaleX(-1)' : undefined }}>
            <img src={`${import.meta.env.BASE_URL}linhthu/${job.mascot || 'cu'}.png`} alt="" className="run-bob size-8 object-contain drop-shadow" />
          </span>
        </div>
      <div className="relative h-4 overflow-hidden rounded-full bg-blue-100 shadow-inner">
        <div
          className="relative h-full rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 shadow-[0_0_12px_rgba(59,130,246,.55)] transition-[width] duration-700 ease-out"
          style={{ width: `${waiting ? 0 : Math.max(pct, 2)}%` }}
        >
          <div className="absolute inset-0 animate-pulse bg-gradient-to-b from-white/40 to-transparent" />
        </div>
        {/* vạch chia: mỗi vạch là 1% */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, transparent 0, transparent calc(1% - 1px), rgba(255,255,255,.55) calc(1% - 1px), rgba(255,255,255,.55) 1%)' }}
        />
      </div>
      </div>
    </div>
  )
}

export function Stepper({ status }: { status?: Job['status'] }) {
  const now = !status ? 0 : ['cho_soan', 'dang_soan', 'cho_duyet', 'loi'].includes(status) ? 1 : 2
  return (
    <ol className="grid grid-cols-3 gap-2 text-center text-xs font-semibold sm:text-sm">
      {STEPS.map((name, i) => (
        <li
          key={name}
          aria-current={i === now ? 'step' : undefined}
          className={`rounded-xl border px-2 py-2 ${i === now ? 'border-blue-600 bg-blue-600 text-white' : i < now ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-400'}`}
        >
          {i + 1}. {name}
        </li>
      ))}
    </ol>
  )
}

const THEME = { light: 'Sáng', dark: 'Tối', system: 'Tự động' }
const headButton = 'btn inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-slate-700'

export function Shell({ email, badge, children }: { email?: string; badge?: ReactNode; children: ReactNode }) {
  const { preference, cycleTheme } = useTheme()
  const ThemeIcon = preference === 'light' ? Sun : preference === 'dark' ? Moon : Monitor
  return (
    <>
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href="/"
              aria-label="Về EduKit"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-lg text-white shadow-md shadow-blue-500/20"
            >
              🎬
            </a>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold sm:text-lg">Video giải Toán</h1>
              <p className="truncate text-xs text-slate-500">{email ?? 'EduKit dành cho giáo viên'}</p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {badge}
            <a href="/" className={headButton}>
              <Home size={16} /> Trang chủ
            </a>
            <button type="button" className={headButton} onClick={cycleTheme} title="Đổi giao diện: Sáng, Tối, Tự động theo máy">
              <ThemeIcon size={16} /> {THEME[preference]}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 p-3 pb-10 sm:p-5">{children}</main>
    </>
  )
}

/** Hộp thoại giữa màn hình: nền mờ, đầu hộp nền gradient cùng tông với thanh công cụ. keepMounted giữ nội dung khi đóng (nút Google cần). */
export function Modal({
  open,
  onClose,
  title,
  icon: Icon,
  tone = 'blue',
  keepMounted,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  icon: LucideIcon
  tone?: 'blue' | 'red'
  keepMounted?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open && !keepMounted) return null
  const head = tone === 'red' ? 'from-rose-600 via-red-600 to-orange-600' : 'from-blue-600 via-indigo-600 to-violet-700'
  return (
    <div
      className={`modal-backdrop fixed inset-0 z-50 items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm ${open ? 'flex' : 'hidden'}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className="modal-panel neon-frame w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/30">
        <div className={`relative flex items-center gap-3 bg-gradient-to-r ${head} px-5 py-4 text-white`}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/30">
            <Icon size={20} />
          </span>
          <h2 className="min-w-0 flex-1 text-lg font-extrabold">{title}</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} className="flex size-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/30">
            <X size={18} />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  )
}
