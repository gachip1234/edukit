import type { Job, Scene } from './api'
import MathText from './MathText'
import { card, field, primary } from './ui'

type Props = {
  job: Job
  scenes: Scene[]
  busy: boolean
  videosLeft?: number
  onEdit: (index: number, change: Partial<Scene>) => void
  onApprove: () => void
}

export default function Review({ job, scenes, busy, videosLeft, onEdit, onApprove }: Props) {
  return (
    <section className={card}>
      <h2 className="font-bold">Duyệt lời giải rồi tạo video</h2>
      <p className="mt-1 mb-3 text-sm text-slate-500">
        AI có thể giải sai, thầy/cô đọc kỹ trước khi tạo. Bấm vào từng đoạn để sửa; công thức viết giữa hai dấu $.
      </p>
      {job.review_notes?.includes('CÒN LỖI') && (
        <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm break-words whitespace-pre-line text-amber-800">
          {job.review_notes.slice(job.review_notes.indexOf('CÒN LỖI')).replaceAll('*', '')}
        </p>
      )}
      {!!job.math_notes?.length && (
        <div className="mb-3 overflow-x-auto rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          <b>Máy tính lại thấy phép tính chưa khớp, thầy/cô sửa trước khi tạo video:</b>
          <ul className="list-disc pl-5">
            {job.math_notes.map((note) => (
              <li key={note}>
                <MathText text={note} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-2">
        {scenes.map((scene, i) => (
          <details key={scene.id} className="rounded-xl border border-slate-200 open:border-blue-300 open:bg-blue-50/30">
            <summary className="cursor-pointer p-3 text-sm break-words">
              <b className="text-blue-700">{scene.part}</b> · <MathText text={scene.board.join(' | ') || scene.subtitle} />
            </summary>
            <div className="space-y-2 px-3 pb-3">
              <label className="block text-xs font-semibold">
                Lời đọc (viết như đọc, ví dụ "A B bằng sáu xăng ti mét")
                <textarea className={`${field} mt-1 font-normal`} rows={3} value={scene.say} onChange={(e) => onEdit(i, { say: e.target.value })} />
              </label>
              <label className="block text-xs font-semibold">
                Phụ đề
                <textarea className={`${field} mt-1 font-normal`} rows={2} value={scene.subtitle} onChange={(e) => onEdit(i, { subtitle: e.target.value })} />
              </label>
              <label className="block text-xs font-semibold">
                Ghi bảng (mỗi dòng một ý, tối đa 4 dòng)
                <textarea
                  className={`${field} mt-1 font-mono font-normal`}
                  rows={3}
                  value={scene.board.join('\n')}
                  onChange={(e) => onEdit(i, { board: e.target.value.split('\n') })}
                />
              </label>
              {scene.board.some(Boolean) && (
                <div className="overflow-x-auto rounded-lg bg-white p-2 text-sm">
                  <MathText text={scene.board.join('\n')} />
                </div>
              )}
            </div>
          </details>
        ))}
      </div>
      {/* nút luôn nằm trong tầm tay khi danh sách dài */}
      <div className="sticky bottom-0 -mx-4 mt-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5">
        <button type="button" className={`${primary} w-full sm:w-auto`} disabled={busy || videosLeft === 0} onClick={onApprove}>
          {videosLeft === 0 ? 'Đã hết lượt tạo video hôm nay' : job.status === 'xong' ? 'Tạo lại video (tính 1 lượt)' : 'Đã duyệt, tạo video'}
        </button>
      </div>
    </section>
  )
}
