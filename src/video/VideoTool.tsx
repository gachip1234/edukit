import { Download, Feather, Gem, LogIn, Mic, RotateCcw, Send, ShieldCheck, ShoppingCart, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { API, call, setToken, upload, type Config, type Job, type Scene, type User } from './api'
import MathText from './MathText'
import ProblemBox from './ProblemBox'
import { splitExam, type Problem } from './problems'
import Review from './Review'
import { card, Chip, field, Modal, primary, Progress, RUNNING, secondary, Shell, STATUS, Stepper } from './ui'

const STYLE_PRESETS = [
  { key: '', label: 'Vui nhộn', text: '' },
  { key: 'kechuyen', label: 'Kể chuyện', text: 'kể chuyện phiêu lưu hấp dẫn, gọi học sinh là các nhà thám hiểm' },
  { key: 'onthi', label: 'Ôn thi nghiêm túc', text: 'nghiêm túc, rõ ràng, chậm rãi, ít đùa, nhắc lỗi hay mất điểm' },
  { key: 'nhenhang', label: 'Nhẹ nhàng', text: 'dịu dàng, kiên nhẫn, động viên học sinh, gọi các con' },
  { key: 'bac', label: 'Giọng Bắc', text: 'giọng miền Bắc, thân thiện, hóm hỉnh' },
]

// tệp mẫu có sẵn cho từng giọng và phong cách (may-chu-video/tao_mau_giong.py); phong cách tự gõ thì nghe mẫu mặc định
function playSample(voice: string, style: string) {
  const key = STYLE_PRESETS.find((preset) => preset.text === style)?.key
  void new Audio(`${import.meta.env.BASE_URL}giong/${voice}${key ? `-${key}` : ''}.mp3?v=2`).play()
}

const STEPS: Record<string, string> = { ve: 'đang vẽ tranh minh họa', giong: 'đang tạo giọng đọc', soat: 'đang soát giọng đọc', dung: 'đang dựng hình' }

const MAX_ESSAY = 7 // số bài tự luận tối đa trong một đề; phần trắc nghiệm gộp thành một bài riêng
const MAX_PARTS = MAX_ESSAY + 1 // khớp máy chủ: số phần tối đa ghép thành một video

const minutes = (seconds: number) => Math.max(1, Math.round(seconds / 60))

/** Cùng một đề thì theo số bài, khác đề thì theo thời gian tạo. */
const orderForMerge = (items: Job[]) =>
  [...items].sort((a, b) => (a.group && a.group === b.group ? (a.part ?? 0) - (b.part ?? 0) : a.created.localeCompare(b.created)))

export default function VideoTool() {
  const [config, setConfig] = useState<Config | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [job, setJob] = useState<Job | null>(null)
  const [scenes, setScenes] = useState<Scene[]>([])
  const [problem, setProblem] = useState('')
  const [list, setList] = useState<Problem[]>([]) // đề nhiều bài: chọn bài rồi mỗi bài một video
  const [editing, setEditing] = useState(-1) // bài đang sửa trong danh sách
  const [voice, setVoice] = useState('Puck')
  const [mascot, setMascot] = useState('cu')
  const [style, setStyle] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [fromFile, setFromFile] = useState(false)
  const [fileNote, setFileNote] = useState('')
  const [reading, setReading] = useState(false)
  const [picked, setPicked] = useState<string[]>([]) // video đã xong được chọn để ghép
  const googleButton = useRef<HTMLDivElement>(null)
  const [loginOpen, setLoginOpen] = useState(true)
  const [redoing, setRedoing] = useState<Job | null>(null) // bài đang chờ xác nhận soạn lại
  const [askCredits, setAskCredits] = useState(false) // hộp xin cấp thêm lượt
  const [creditNote, setCreditNote] = useState('')
  const [asking, setAsking] = useState<{ ids: string[]; what: string } | null>(null) // bài đang chờ xác nhận xóa
  const jobBox = useRef<HTMLDivElement>(null)
  const loaded = useRef('') // mã việc đang sửa lời giải, để không ghi đè khi hỏi lại trạng thái

  const run = useCallback(async (action: () => Promise<void>) => {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(e instanceof TypeError ? 'Không kết nối được máy chủ tạo video.' : (e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [])

  const refresh = useCallback(async () => {
    setUser(await call<User>('/me'))
    setJobs(await call<Job[]>('/jobs'))
  }, [])

  useEffect(() => {
    if (!API) return
    void run(async () => {
      setConfig(await call<Config>('/config'))
      await refresh().catch(() => undefined) // chưa đăng nhập thì hiện nút đăng nhập
    })
  }, [run, refresh])

  // nút đăng nhập Google
  useEffect(() => {
    if (user || !config?.client_id) return
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onload = () => {
      const google = (window as unknown as { google: any }).google
      google.accounts.id.initialize({
        client_id: config.client_id,
        callback: (response: { credential: string }) => {
          setToken(response.credential)
          void run(refresh)
        },
      })
      google.accounts.id.renderButton(googleButton.current, { theme: 'filled_blue', size: 'large', locale: 'vi' })
    }
    document.head.appendChild(script)
    return () => script.remove()
  }, [user, config, run, refresh])

  const show = useCallback((next: Job) => {
    setJob(next)
    if (next.script && loaded.current !== next.id) {
      loaded.current = next.id
      setScenes(next.script.scenes)
    }
  }, [])

  // bài đang mở còn chạy thì hỏi lại máy chủ mỗi 5 giây
  useEffect(() => {
    if (!job || !RUNNING.includes(job.status)) return
    const timer = window.setTimeout(async () => {
      try {
        const next = await call<Job>(`/jobs/${job.id}`)
        show(next)
        if (!RUNNING.includes(next.status)) await refresh()
      } catch {
        setJob({ ...job }) // mất mạng tạm thời: thử lại ở lượt sau
      }
    }, 5000)
    return () => window.clearTimeout(timer)
  }, [job, show, refresh])

  // các bài khác trong danh sách còn chạy thì cập nhật thưa hơn
  useEffect(() => {
    if (!jobs.some((item) => RUNNING.includes(item.status))) return
    const timer = window.setTimeout(() => void refresh().catch(() => setJobs((old) => [...old])), 12000)
    return () => window.clearTimeout(timer)
  }, [jobs, refresh])

  const reveal = () => window.setTimeout(() => jobBox.current?.scrollIntoView({ behavior: 'smooth' }), 50)

  const open = (id: string) =>
    run(async () => {
      loaded.current = ''
      setScenes([])
      show(await call<Job>(`/jobs/${id}`))
      reveal()
    })

  const readFile = async (file: File | undefined) => {
    if (!file || reading) return
    setFromFile(false)
    setFileNote('')
    if (file.size > 10 * 1024 * 1024) return setError('Tệp lớn hơn 10 MB.')
    setReading(true)
    await run(async () => {
      const result = await upload<{ problems: { label: string; text: string }[]; warning: string }>('/extract', file)
      const several = result.problems.length > 1
      setList(several ? result.problems.map((item) => ({ ...item, on: false })) : [])
      setEditing(-1)
      setProblem(several ? '' : result.problems[0].text)
      setFromFile(true)
      setFileNote(result.warning)
    })
    setReading(false)
  }

  // mỗi đề nhiều bài một ngăn riêng, mới nhất ở trên; bài làm riêng lẻ và video ghép có ngăn riêng
  const exams = Object.entries(
    jobs.reduce<Record<string, Job[]>>((all, item) => (item.group && !item.merged ? { ...all, [item.group]: [...(all[item.group] ?? []), item] } : all), {}),
  )
    .map(([group, parts]) => [group, [...parts].sort((a, b) => (a.part ?? 0) - (b.part ?? 0))] as const)
    .sort(([, a], [, b]) => b[0].created.localeCompare(a[0].created))
  const singles = jobs.filter((item) => !item.group && !item.merged)
  const merged = jobs.filter((item) => item.merged)

  const chosen = list.filter((item) => item.on)
  const texts = list.length ? chosen.map((item) => item.text) : [problem]
  const mcq = (item: Problem) => /trắc nghiệm/i.test(item.label)
  const tooMany = list.length ? chosen.filter(mcq).length > 1 || chosen.filter((item) => !mcq(item)).length > MAX_ESSAY : texts.length > MAX_PARTS
  const found = list.length ? [] : splitExam(problem)
  const tooShort = !texts.length || tooMany || texts.some((text) => text.trim().length < 15)
  const tooLong = texts.some((text) => text.length > 9000)

  const change = (index: number, patch: Partial<Problem>) =>
    setList((old) => old.map((item, i) => (i === index ? { ...item, ...patch } : item)))

  // mỗi bài một video: gửi lần lượt, hết lượt thì dừng và giữ lại các bài chưa gửi
  const createJobs = () =>
    run(async () => {
      setNote('')
      let first: Job | null = null
      let sent = 0
      try {
        // đề nhiều bài: báo vị trí từng bài để lời giảng nối liền khi ghép các video
        const group = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
        const names = list.length ? chosen.map((item) => item.label) : texts.map((_, i) => `Bài ${i + 1}`)
        for (const [i, text] of texts.entries()) {
          const seq = texts.length > 1 ? { group, i: i + 1, n: texts.length, label: names[i], prev: names[i - 1] ?? '', next: names[i + 1] ?? '' } : undefined
          const created = await call<Job>('/jobs', 'POST', { problem: text, voice, style, mascot, seq })
          first ??= created
          sent += 1
          if (list.length) setList((old) => old.map((item) => (item.text === text ? { ...item, on: false } : item)))
        }
      } finally {
        if (first) {
          loaded.current = ''
          setScenes([])
          show(first)
          reveal()
          if (texts.length > 1) setNote(`Đã gửi ${sent}/${texts.length} bài. Duyệt và tạo video từng bài ở "Video của tôi", xong hết thì bấm "Ghép cả đề".`)
        }
        await refresh()
      }
    })

  const approve = () =>
    run(async () => {
      // giữ đúng giọng và phong cách đã chọn lúc soạn (ô chọn ở trên chỉ dành cho đề mới)
      const body = { voice: job!.voice || voice, style: job!.voice ? (job!.style ?? '') : style, scenes: scenes.map(({ say, subtitle, board }) => ({ say, subtitle, board })) }
      show(await call<Job>(`/jobs/${job!.id}/approve`, 'PUT', body))
      await refresh()
      reveal()
    })

  const removeJobs = (items: Job[], what: string) => {
    const ids = items.filter((item) => !RUNNING.includes(item.status)).map((item) => item.id)
    if (ids.length) setAsking({ ids, what })
  }

  const confirmRemove = () => {
    const ids = asking?.ids ?? []
    setAsking(null)
    return run(async () => {
      for (const id of ids) await call(`/jobs/${id}`, 'DELETE')
      setPicked((old) => old.filter((id) => !ids.includes(id)))
      if (job && ids.includes(job.id)) {
        setJob(null)
        setScenes([])
      }
      await refresh()
    })
  }

  const redo = (item: Job) =>
    run(async () => {
      setRedoing(null)
      loaded.current = ''
      setScenes([])
      show(await call<Job>(`/jobs/${item.id}/resoan`, 'POST'))
      await refresh()
      reveal()
    })

  const sendCreditRequest = () =>
    run(async () => {
      await call('/credits/request', 'POST', { note: creditNote })
      setAskCredits(false)
      setCreditNote('')
      setNote('Đã gửi yêu cầu cho quản trị viên. Khi được cấp lượt, số lượt trên đầu trang sẽ tăng.')
      await refresh()
    })

  const mergeJobs = (ids: string[]) =>
    run(async () => {
      const created = await call<{ id: string }>('/merge', 'POST', { jobs: ids })
      setPicked([])
      loaded.current = ''
      setScenes([])
      show(await call<Job>(`/jobs/${created.id}`))
      await refresh()
      reveal()
    })

  const edit = (index: number, patch: Partial<Scene>) =>
    setScenes(scenes.map((scene, i) => (i === index ? { ...scene, ...patch } : scene)))

  const jobRow = (item: Job) => (
    <li key={item.id} className="flex items-start gap-1.5">
      {item.status === 'xong' && !item.merged ? (
        <input
          type="checkbox"
          className="mt-4 size-5 shrink-0 accent-violet-600"
          checked={picked.includes(item.id)}
          onChange={(e) => setPicked(e.target.checked ? [...picked, item.id] : picked.filter((id) => id !== item.id))}
          aria-label={`Chọn để ghép: ${item.label || item.title}`}
        />
      ) : (
        <span className="w-5 shrink-0" />
      )}
      <button
        type="button"
        className={`btn min-w-0 flex-1 rounded-xl bg-white p-3 text-left text-sm ${job?.id === item.id ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200'}`}
        onClick={() => open(item.id)}
        aria-label={`${STATUS[item.status]}: ${item.title}`}
      >
        <span className="line-clamp-2 break-words">
          {item.label && <b className="mr-1 text-violet-700">{item.label} ·</b>}
          <MathText text={item.title} />
        </span>
        <span className="mt-1.5 flex items-center justify-between gap-2">
          <Chip status={item.status} />
          <span className="text-xs text-slate-400">{item.created.slice(5)}</span>
        </span>
      </button>
      {!RUNNING.includes(item.status) && !item.merged && (
        <button
          type="button"
          className="btn mt-2 flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-400 hover:text-blue-600"
          onClick={() => (item.status === 'cho_duyet' ? void redo(item) : setRedoing(item))}
          aria-label={`Soạn lại lời giải: ${item.label || item.title}`}
          title="Soạn lại lời giải bài này"
        >
          <RotateCcw size={16} />
        </button>
      )}
      {!RUNNING.includes(item.status) && (
        <button
          type="button"
          className="btn mt-2 flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-400 hover:text-red-600"
          onClick={() => void removeJobs([item], 'bài này')}
          aria-label={`Xóa: ${item.label || item.title}`}
          title="Xóa bài này"
        >
          <Trash2 size={16} />
        </button>
      )}
    </li>
  )

  if (!API)
    return (
      <Shell>
        <div className={card}>Công cụ tạo video đang được cài đặt. Thầy/cô quay lại sau nhé.</div>
      </Shell>
    )

  const badge = user && (
    <span className="flex shrink-0 items-center gap-1.5 text-xs font-bold">
      {user.left ? (
        <>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 ${user.left.video === 0 ? 'bg-red-100 text-red-700' : 'bg-sky-100 text-sky-700'}`} title="Lượt tạo video">
            <Gem size={14} /> {user.left.video}
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 ${user.left.soan === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`} title="Lượt soạn lời giải">
            <Feather size={14} /> {user.left.soan}
          </span>
        </>
      ) : (
        <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-emerald-700">Quản trị · không giới hạn</span>
      )}
    </span>
  )

  return (
    <Shell email={user?.email} badge={badge}>
      <Modal open={!user && loginOpen} keepMounted={!user} onClose={() => setLoginOpen(false)} title="Đăng nhập EduKit" icon={LogIn}>
        <p className="text-sm text-slate-600">Dùng tài khoản Google đã được cấp quyền giáo viên để tạo và tải video giải Toán.</p>
        <div ref={googleButton} className="mt-5 flex min-h-11 justify-center" />
        <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <ShieldCheck size={14} /> Chỉ dùng email để nhận diện tài khoản.
        </p>
      </Modal>
      <Modal open={askCredits} onClose={() => setAskCredits(false)} title="Xin cấp thêm lượt" icon={Send}>
        <p className="text-sm text-slate-600">Tin nhắn sẽ gửi đến quản trị viên trong trang này. Thầy/cô có thể ghi thêm lý do (không bắt buộc).</p>
        <textarea className={`${field} mt-3`} rows={3} maxLength={300} value={creditNote} onChange={(e) => setCreditNote(e.target.value)} placeholder="Ví dụ: em cần làm video cho đề ôn tập cuối kỳ" />
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setAskCredits(false)}>
            Đóng
          </button>
          <button type="button" className={primary} onClick={() => void sendCreditRequest()}>
            <Send size={16} className="mr-2" /> Gửi yêu cầu
          </button>
        </div>
      </Modal>
      <Modal open={!!redoing} onClose={() => setRedoing(null)} title="Soạn lại lời giải bài này?" icon={RotateCcw}>
        <p className="text-sm text-slate-600">
          Máy sẽ soạn lại lời giải từ đề đã lưu, <b>không cần tải lại đề</b>. Giọng đọc, phong cách và linh thú giữ nguyên. Video và lời giải đã sửa của bài này sẽ bị thay thế, và tính một lượt soạn.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setRedoing(null)}>
            Giữ lại
          </button>
          <button type="button" className={primary} onClick={() => redoing && void redo(redoing)}>
            <RotateCcw size={16} className="mr-2" /> Soạn lại
          </button>
        </div>
      </Modal>
      <Modal open={!!asking} onClose={() => setAsking(null)} title="Xóa bài đã chọn?" icon={Trash2} tone="red">
        <p className="text-sm text-slate-600">
          Thầy/cô sắp xóa <b>{asking?.what}</b>. Việc này không hoàn tác được; bản đã lưu trên Drive thì vẫn còn.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setAsking(null)}>
            Giữ lại
          </button>
          <button type="button" className="btn btn-solid inline-flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-5 text-sm font-bold text-white" onClick={() => void confirmRemove()}>
            <Trash2 size={16} className="mr-2" /> Xóa
          </button>
        </div>
      </Modal>
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      {!user ? (
        <section className="neon-frame mx-auto grid max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-blue-900/10 md:grid-cols-[1.1fr_1fr]">
          <div className="relative overflow-hidden bg-gradient-to-br from-blue-700 via-indigo-700 to-violet-800 p-7 text-white sm:p-9">
            <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-10 size-56 rounded-full bg-fuchsia-400/20 blur-2xl" />
            <p className="relative text-xs font-bold tracking-widest text-blue-100 uppercase">EduKit · Dành cho giáo viên</p>
            <h2 className="relative mt-3 text-2xl leading-snug font-extrabold sm:text-3xl">Biến lời giải Toán thành video sinh động</h2>
            <ul className="relative mt-6 space-y-3 text-sm text-blue-50">
              {[
                [Sparkles, 'Soạn lời giải từng bước, vẽ hình đúng tỉ lệ'],
                [Mic, 'Giọng đọc tự nhiên, nhiều vùng miền và phong cách'],
                [Download, 'Tải video về, ghép cả đề thành một video'],
              ].map(([Icon, text]) => (
                <li key={text as string} className="flex items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
                    <Icon size={16} />
                  </span>
                  {text as string}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center p-7 text-center sm:p-9">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-500/30">
              <LogIn size={24} />
            </span>
            <h2 className="mt-4 text-xl font-extrabold">Đăng nhập</h2>
            <p className="mt-1 mb-5 text-sm text-slate-500">Dùng tài khoản Google đã được cấp quyền giáo viên.</p>
            <button type="button" className={`${primary} mx-auto`} onClick={() => setLoginOpen(true)}>
              <LogIn size={16} className="mr-2" /> Đăng nhập bằng Google
            </button>
            <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-400">
              <ShieldCheck size={14} /> Chỉ dùng email để nhận diện tài khoản.
            </p>
          </div>
        </section>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            <Stepper status={job?.status} />

            {user?.left && (user.left.video === 0 || user.left.soan === 0) && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="status">
                <span className="flex gap-1.5">
                  <Gem size={18} className={user.left.video === 0 ? 'text-red-600' : 'text-sky-600'} />
                  <Feather size={18} className={user.left.soan === 0 ? 'text-red-600' : 'text-amber-600'} />
                </span>
                <p className="min-w-0 flex-1">
                  Thầy/cô đã hết lượt {user.left.soan === 0 ? 'soạn lời giải (bút lông chim)' : 'tạo video (kim cương)'}.
                  {user.pending ? ' Yêu cầu cấp lượt đã được gửi, quản trị viên sẽ xử lý sớm.' : ' Gửi yêu cầu để quản trị viên cấp thêm.'}
                </p>
                <button type="button" className={secondary} onClick={() => setAskCredits(true)}>
                  <Send size={15} className="mr-2" /> {user.pending ? 'Nhắc lại' : 'Xin cấp thêm lượt'}
                </button>
                {config?.buy && (
                  <button type="button" className={primary}>
                    <ShoppingCart size={15} className="mr-2" /> Mua thêm lượt
                  </button>
                )}
              </div>
            )}

            <section className={card}>
              <h2 className="mb-3 font-bold">Đề bài</h2>
              <label
                className="mb-3 block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 p-4 text-center text-sm transition hover:border-blue-500 hover:bg-blue-50 focus-within:border-blue-500"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  void readFile(e.dataTransfer.files[0])
                }}
                onPaste={(e) => void readFile(e.clipboardData.files[0])}
                tabIndex={0}
              >
                <b className="text-blue-700">{reading ? 'Đang đọc đề trong tệp, khoảng 1 phút...' : '📎 Tải đề từ PDF, Word hoặc ảnh chụp'}</b>
                <span className="mt-1 block text-slate-500">Bấm để chọn hoặc kéo thả, tối đa 10 MB</span>
                <input
                  type="file"
                  className="sr-only"
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
                  disabled={reading}
                  onChange={(e) => {
                    void readFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {fromFile && (
                <p className="mb-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
                  Máy đọc có thể sai số hoặc ký hiệu, thầy/cô đối chiếu với đề gốc trước khi soạn. {fileNote}
                </p>
              )}

              {list.length ? (
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <b>
                      Đề có {list.length} bài, đã chọn {chosen.length}
                    </b>
                    <span className="flex gap-3">
                      <button type="button" className="btn min-h-9 rounded-lg bg-white px-3 font-semibold text-blue-700" onClick={() => setList(list.map((item) => ({ ...item, on: chosen.length < list.length })))}>
                        {chosen.length < list.length ? 'Chọn tất cả' : 'Bỏ chọn'}
                      </button>
                      <button type="button" className="btn min-h-9 rounded-lg bg-white px-3 text-slate-500" onClick={() => setList([])}>
                        Đóng danh sách
                      </button>
                    </span>
                  </div>
                  <ul className="max-h-96 space-y-2 overflow-y-auto">
                    {list.map((item, i) => (
                      <li key={i} className={`rounded-xl border p-3 text-sm ${item.on ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200'}`}>
                        <div className="flex items-start gap-3">
                          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-blue-600" checked={item.on} onChange={(e) => change(i, { on: e.target.checked })} aria-label={`Chọn ${item.label}`} />
                          <div className="min-w-0 flex-1 break-words">
                            <b>{item.label}</b>
                            {editing === i ? (
                              <textarea className={`${field} mt-1`} rows={6} value={item.text} onChange={(e) => change(i, { text: e.target.value })} />
                            ) : (
                              <div className="max-h-24 overflow-hidden">
                                <MathText text={item.text} />
                              </div>
                            )}
                          </div>
                          <button type="button" className="btn min-h-9 shrink-0 rounded-lg bg-white px-3 text-blue-700" onClick={() => setEditing(editing === i ? -1 : i)}>
                            {editing === i ? 'Xong' : 'Sửa'}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-slate-500">
                    Mỗi bài thành một video riêng. Bài cần hình trong đề gốc thì thầy/cô ghi thêm mô tả hình vào đề.
                  </p>
                </div>
              ) : (
                <>
                  <ProblemBox value={problem} onChange={setProblem} className={field} />
                  {found.length > 1 && (
                    <button type="button" className={`${secondary} mt-2 w-full border-blue-300 text-blue-700`} onClick={() => setList(found)}>
                      Đề này có {found.length} bài. Bấm để tách, mỗi bài một video
                    </button>
                  )}
                </>
              )}
              {tooMany && <p className="mt-2 text-sm text-red-700">Một đề ghép tối đa {MAX_ESSAY} bài tự luận và một phần trắc nghiệm. Thầy/cô bỏ bớt bài hoặc làm thành hai lượt.</p>}
              {tooLong && <p className="mt-2 text-sm text-red-700">Một bài dài quá 9000 ký tự, thầy/cô tách nhỏ giúp.</p>}

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="text-sm font-semibold">
                  Giọng đọc
                  <div className="mt-1 flex gap-2">
                    <select className={`${field} min-w-0`} value={voice} onChange={(e) => setVoice(e.target.value)}>
                      {config?.voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <button type="button" className={`${secondary} shrink-0`} onClick={() => playSample(voice, style)}>
                      ▶ Nghe thử
                    </button>
                  </div>
                </label>
                <label className="text-sm font-semibold">
                  Phong cách theo ý thầy/cô
                  <textarea
                    className={`${field} mt-1 font-normal`}
                    rows={2}
                    maxLength={300}
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    placeholder="Để trống là thầy/cô linh thú vui nhộn"
                  />
                </label>
              </div>
              <fieldset className="mt-4">
                <legend className="text-sm font-semibold">Linh thú dẫn lời</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(config?.mascots ?? []).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={mascot === m.id}
                      className={`btn flex min-h-11 items-center gap-2 rounded-2xl py-1 pr-3 pl-1.5 text-sm font-semibold ${mascot === m.id ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/30' : 'bg-white'}`}
                      onClick={() => setMascot(m.id)}
                    >
                      <img src={`${import.meta.env.BASE_URL}linhthu/${m.id}.png`} alt="" className="size-9 object-contain" />
                      {m.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="mt-3 flex flex-wrap gap-2">
                {STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className={`btn min-h-9 rounded-full px-3 text-xs font-medium ${style === preset.text ? 'btn-solid bg-blue-600 text-white' : 'bg-white'}`}
                    onClick={() => setStyle(preset.text)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                <button type="button" className={primary} disabled={busy || tooShort || tooLong} onClick={createJobs}>
                  {texts.length > 1 ? `Soạn lời giải cho ${texts.length} bài` : 'Soạn lời giải'}
                </button>
                {config && (
                  <span className="text-center text-xs text-slate-500 sm:text-left">
                    Mỗi bài: khoảng {minutes(config.estimate.soan)} phút có lời giải, duyệt xong khoảng {minutes(config.estimate.video)} phút có video.
                  </span>
                )}
              </div>
              {note && <p className="mt-2 text-sm text-emerald-700">{note}</p>}
            </section>

            <div ref={jobBox} className="scroll-mt-3 space-y-4">
              {job && (
                <section className={card}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip status={job.status} />
                    {job.status === 'dang_dung' && job.step && <span className="text-sm text-slate-500">{STEPS[job.step]}</span>}
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm break-words text-slate-600">
                    <MathText text={job.title} />
                  </p>
                  {RUNNING.includes(job.status) && (
                    <>
                      <Progress job={job} label={job.status === 'dang_soan' ? 'Đang soạn lời giải' : job.step ? STEPS[job.step] : undefined} />
                      <p className="mt-2 text-sm text-blue-700">
                        {job.eta ? `Còn khoảng ${minutes(job.eta)} phút.` : 'Sắp xong...'} Thầy/cô có thể đóng trang và quay lại sau.
                      </p>
                    </>
                  )}
                  {job.error && <p className="mt-2 text-sm text-red-700">{job.error}</p>}
                  {job.status === 'xong' && (
                    <div className="mt-3 space-y-3">
                      {job.download && <video className="aspect-video w-full rounded-xl bg-black" controls playsInline src={API + job.download} />}
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                        {job.download && (
                          <a className={primary} href={API + job.download}>
                            ⬇ Tải video xuống
                          </a>
                        )}
                        {job.drive_url && (
                          <a className="text-center text-sm text-blue-700 underline" href={job.drive_url} target="_blank" rel="noreferrer">
                            Mở trên Google Drive
                          </a>
                        )}
                      </div>
                      {job.warning && <p className="text-sm whitespace-pre-line text-amber-700">{job.warning}</p>}
                    </div>
                  )}
                </section>
              )}

              {job && scenes.length > 0 && !RUNNING.includes(job.status) && (
                <Review job={job} scenes={scenes} busy={busy} videosLeft={user.left?.video} onEdit={edit} onApprove={approve} />
              )}
            </div>
          </div>

          <aside className="min-w-0 space-y-4 lg:sticky lg:top-4">
            <section className={card}>
              <h2 className="mb-2 font-bold">Video của tôi</h2>
              {!jobs.length && <p className="text-sm text-slate-500">Chưa có video nào.</p>}
              <div className="max-h-[65vh] space-y-3 overflow-y-auto">
                {exams.map(([group, parts]) => {
                  const ready = parts.filter((item) => item.status === 'xong')
                  const stamp = parts[0].created
                  return (
                    <div key={group} className="rounded-xl border border-violet-200 bg-violet-50/40 p-2">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-sm">
                        <b className="text-violet-800">
                          Đề lúc {stamp.slice(11)} · {stamp.slice(8, 10)}/{stamp.slice(5, 7)}
                          <span className="ml-1 font-normal text-slate-500">
                            ({parts.length} bài, xong {ready.length})
                          </span>
                        </b>
                        <button type="button" className="btn min-h-9 rounded-lg bg-white px-2.5 text-xs text-red-600" onClick={() => void removeJobs(parts, `cả đề này (${parts.length} bài)`)}>
                          Xóa cả đề
                        </button>
                      </div>
                      <ul className="space-y-2">{parts.map(jobRow)}</ul>
                      <button
                        type="button"
                        className="btn btn-solid mt-2 min-h-10 w-full rounded-lg bg-violet-600 px-3 text-sm font-semibold text-white disabled:opacity-40"
                        disabled={busy || ready.length < 2}
                        onClick={() => void mergeJobs(ready.map((item) => item.id))}
                      >
                        {ready.length === parts.length ? 'Ghép cả đề thành một video' : `Ghép ${ready.length} bài đã xong`}
                      </button>
                    </div>
                  )
                })}
                {singles.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-2">
                    <p className="mb-2 px-1 text-sm font-semibold text-slate-600">Bài làm riêng lẻ</p>
                    <ul className="space-y-2">{singles.map(jobRow)}</ul>
                  </div>
                )}
                {merged.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2">
                    <p className="mb-2 px-1 text-sm font-semibold text-emerald-800">Video đã ghép</p>
                    <ul className="space-y-2">{merged.map(jobRow)}</ul>
                  </div>
                )}
              </div>
              {picked.length > 0 && (
                <div className="mt-3 rounded-xl bg-violet-50 p-3 text-sm">
                  <p>Đã chọn {picked.length} video. Chọn từ 2 video để ghép theo thứ tự bài.</p>
                  <button
                    type="button"
                    className="btn btn-solid mt-2 min-h-10 w-full rounded-lg bg-violet-600 px-3 font-semibold text-white disabled:opacity-40"
                    disabled={busy || picked.length < 2 || picked.length > MAX_PARTS}
                    onClick={() => void mergeJobs(orderForMerge(jobs.filter((item) => picked.includes(item.id))).map((item) => item.id))}
                  >
                    Ghép {picked.length} video thành một
                  </button>
                </div>
              )}
            </section>
            {user.admin && <CreditsAdmin />}
            {user.admin && <Teachers />}
            {user.admin && <TeacherVideos />}
          </aside>
        </div>
      )}
    </Shell>
  )
}

type Person = { email: string; left: { video: number; soan: number } }
type Request = { id: string; email: string; note: string; created: string }

/** Quản trị: xem lượt của từng giáo viên, đọc yêu cầu xin lượt và cấp thêm. */
function CreditsAdmin() {
  const [data, setData] = useState<{ people: Person[]; requests: Request[] } | null>(null)
  const [add, setAdd] = useState<Record<string, { video: string; soan: string }>>({})
  const [note, setNote] = useState('')
  const load = useCallback(async () => {
    try {
      setData(await call('/admin/credits'))
    } catch (e) {
      setNote((e as Error).message)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])
  const give = async (email: string, video: number, soan: number) => {
    try {
      await call('/admin/credits', 'PUT', { email, video, soan })
      setAdd((old) => ({ ...old, [email]: { video: '', soan: '' } }))
      setNote(`Đã cập nhật lượt cho ${email}.`)
      await load()
    } catch (e) {
      setNote((e as Error).message)
    }
  }
  const dismiss = async (id: string) => {
    await call(`/admin/credits/requests/${id}`, 'DELETE')
    await load()
  }
  const edit = (email: string, key: 'video' | 'soan', value: string) =>
    setAdd((old) => ({ ...old, [email]: { ...(old[email] ?? { video: '', soan: '' }), [key]: value } }))
  const num = (text?: string) => Math.trunc(Number(text) || 0)
  return (
    <section className={card}>
      <h2 className="mb-2 flex items-center gap-2 font-bold">
        Lượt của giáo viên <Gem size={16} className="text-sky-600" /> <Feather size={16} className="text-amber-600" />
      </h2>
      {note && <p className="mb-2 text-xs text-slate-500">{note}</p>}
      {data && data.requests.length > 0 && (
        <ul className="mb-3 space-y-2">
          {data.requests.map((r) => (
            <li key={r.id} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <b>{r.email}</b> <span className="text-xs text-amber-700">· {r.created}</span>
              {r.note && <p className="mt-1">{r.note}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="btn min-h-9 rounded-lg bg-white px-3 text-xs font-semibold text-blue-700" onClick={() => void give(r.email, 8, 16)}>
                  Cấp 8 <Gem size={12} className="mx-0.5 inline" /> + 16 <Feather size={12} className="mx-0.5 inline" />
                </button>
                <button type="button" className="btn min-h-9 rounded-lg bg-white px-3 text-xs text-slate-500" onClick={() => void dismiss(r.id)}>
                  Bỏ qua
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ul className="divide-y divide-slate-200 text-sm">
        {(data?.people ?? []).map((p) => (
          <li key={p.email} className="flex flex-wrap items-center gap-2 py-2.5">
            <span className="w-full font-medium break-all">{p.email}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-700"><Gem size={13} /> {p.left.video}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700"><Feather size={13} /> {p.left.soan}</span>
            <input className={`${field} !w-16 !py-1`} inputMode="numeric" placeholder="+ KC" aria-label={`Cấp kim cương cho ${p.email}`} value={add[p.email]?.video ?? ''} onChange={(e) => edit(p.email, 'video', e.target.value)} />
            <input className={`${field} !w-16 !py-1`} inputMode="numeric" placeholder="+ bút" aria-label={`Cấp bút lông chim cho ${p.email}`} value={add[p.email]?.soan ?? ''} onChange={(e) => edit(p.email, 'soan', e.target.value)} />
            <button type="button" className="btn min-h-9 rounded-lg bg-white px-3 text-xs font-semibold text-blue-700" onClick={() => void give(p.email, num(add[p.email]?.video), num(add[p.email]?.soan))}>
              Cấp
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Nhập số dương để cấp thêm, số âm để thu hồi. Mặc định mỗi giáo viên có 8 kim cương (video) và 16 bút lông chim (soạn lời giải).</p>
    </section>
  )
}

function Teachers() {
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    void call<string[]>('/admin/teachers').then((list) => setText(list.join('\n')))
  }, [])
  const save = async () => {
    try {
      const list = await call<string[]>('/admin/teachers', 'PUT', { emails: text.split(/[\s,;]+/).filter(Boolean) })
      setText(list.join('\n'))
      setNote(`Đã lưu ${list.length} giáo viên.`)
    } catch (e) {
      setNote((e as Error).message)
    }
  }
  return (
    <section className={card}>
      <h2 className="mb-2 font-bold">Giáo viên được cấp quyền</h2>
      <textarea className={field} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Mỗi dòng một email" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={secondary} onClick={save}>
          Lưu danh sách
        </button>
        <span className="text-sm text-slate-500">{note}</span>
      </div>
    </section>
  )
}

function TeacherVideos() {
  const [rows, setRows] = useState<Job[] | null>(null)
  const [note, setNote] = useState('')
  const load = useCallback(async () => {
    try {
      setRows(await call<Job[]>('/admin/jobs'))
    } catch (e) {
      setNote((e as Error).message)
    }
  }, [])
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setNote('Đã sao chép liên kết Drive.')
    } catch {
      window.prompt('Sao chép liên kết này:', url)
    }
  }
  return (
    <section className={card}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-bold">Video của giáo viên</h2>
        <button type="button" className="btn min-h-9 rounded-lg bg-white px-3 text-sm font-semibold text-blue-700" onClick={() => void load()}>
          {rows ? 'Làm mới' : 'Xem danh sách'}
        </button>
      </div>
      {note && <p className="mb-2 text-xs text-slate-500">{note}</p>}
      {rows && !rows.length && <p className="text-sm text-slate-500">Chưa có video của giáo viên nào.</p>}
      <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
        {rows?.map((item) => (
          <li key={item.id} className="rounded-xl border border-slate-200 p-2.5 text-sm">
            <p className="truncate text-xs text-slate-500">{item.owner}</p>
            <p className="line-clamp-2 break-words">
              {item.label && <b className="mr-1">{item.label} ·</b>}
              <MathText text={item.title} />
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Chip status={item.status} />
              {item.drive_url ? (
                <>
                  <button type="button" className="btn min-h-9 rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-blue-700" onClick={() => void copy(item.drive_url!)}>
                    Lấy link Drive
                  </button>
                  <a className="text-xs text-blue-700 underline" href={item.drive_url} target="_blank" rel="noreferrer">
                    Mở
                  </a>
                </>
              ) : (
                item.status === 'xong' && <span className="text-xs text-slate-400">Chưa có bản trên Drive</span>
              )}
              {item.download && (
                <a className="text-xs text-blue-700 underline" href={API + item.download}>
                  Tải
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
