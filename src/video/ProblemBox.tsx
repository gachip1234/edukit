import { useState } from 'react'
import MathText from './MathText'
import { normalizeMath } from './mathNormalize'

// Khung đề bài: đang không sửa thì hiện công thức như trong sách, bấm vào thì sửa mã.
export default function ProblemBox({ value, onChange, className }: { value: string; onChange: (value: string) => void; className: string }) {
  const [editing, setEditing] = useState(false)
  const hasMath = normalizeMath(value).includes('$')

  if (hasMath && !editing)
    return (
      <div>
        <div
          role="button"
          tabIndex={0}
          aria-label="Đề bài, bấm để sửa"
          className={`${className} min-h-36 cursor-text text-base leading-loose`}
          onClick={() => setEditing(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              setEditing(true)
            }
          }}
        >
          <MathText text={value} />
        </div>
        <p className="mt-1 text-xs text-slate-500">Bấm vào khung để sửa đề.</p>
      </div>
    )

  return (
    <div>
      <textarea
        className={`${className} min-h-36`}
        rows={6}
        maxLength={3000}
        autoFocus={editing}
        value={value}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(e) => onChange(e.target.value)}
        onPaste={(e) => {
          // dán cả đề vào khung trống thì hiện công thức ngay
          const box = e.currentTarget
          if (!box.value) window.setTimeout(() => box.blur())
        }}
        placeholder="Gõ hoặc dán đề vào đây. Ví dụ: Toán lớp 8. Phân tích đa thức thành nhân tử: a) 6x^2y - 9xy^2 + 12xy"
      />
      {hasMath && (
        <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-base leading-loose">
          <MathText text={value} />
        </div>
      )}
    </div>
  )
}
