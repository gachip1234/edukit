/** Hộp nhập hàm số y = f(x) trên đoạn [a; b] */
import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { FunctionElement } from '../types/geometry';
import type { FunctionParams } from '../utils/construction';
import { cleanExpression, compileExpression } from '../utils/expression';

interface FunctionDialogProps {
  /** Đồ thị đang sửa (bỏ trống khi dựng mới) */
  initial?: FunctionElement | null;
  /** Mặc định có vẽ hệ trục riêng hay không (tắt khi bảng đã hiện trục Oxy) */
  defaultShowAxes: boolean;
  onSubmit: (params: FunctionParams) => void;
  onClose: () => void;
}

const EXAMPLES = ['x^2', '2x - 1', 'x^3 - 3x', '1/x', 'sqrt(x)', 'sin(x)', '|x - 1|'];
const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#d97706', '#0f172a'];
const parseBound = (text: string) => (text.trim() === '' ? NaN : Number(text.trim().replace(',', '.')));

export const FunctionDialog: React.FC<FunctionDialogProps> = ({ initial, defaultShowAxes, onSubmit, onClose }) => {
  const [expr, setExpr] = useState(initial?.expr ?? 'x^2');
  const [from, setFrom] = useState(String(initial?.xMin ?? -2));
  const [to, setTo] = useState(String(initial?.xMax ?? 2));
  const [unit, setUnit] = useState(initial?.unit ?? 50);
  const [color, setColor] = useState(initial?.stroke ?? COLORS[0]);
  const [showAxes, setShowAxes] = useState(initial?.showAxes ?? defaultShowAxes);
  const [showEndpoints, setShowEndpoints] = useState(initial?.showEndpoints ?? true);

  const a = parseBound(from);
  const b = parseBound(to);
  const error = !compileExpression(expr)
    ? 'Biểu thức chưa hợp lệ. Ví dụ: x^2, 2x - 1, sqrt(x), sin(x)'
    : !(Number.isFinite(a) && Number.isFinite(b) && a < b)
    ? 'Đoạn [a; b] cần có a < b'
    : Math.max(Math.abs(a), Math.abs(b)) > 50
    ? 'Hai đầu đoạn nên nằm trong khoảng từ -50 đến 50'
    : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (error) return;
    onSubmit({ expr: cleanExpression(expr), xMin: a, xMax: b, unit, color, showAxes, showEndpoints });
  };

  const input = 'w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:outline-blue-500';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <form onSubmit={submit} className="w-full max-w-md max-h-full overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">{initial ? 'Sửa đồ thị hàm số' : 'Dựng đồ thị hàm số'}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="mb-1 block text-xs font-semibold text-slate-600">y = f(x)</label>
        <input autoFocus value={expr} onChange={(e) => setExpr(e.target.value)} className={`${input} font-mono`} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((example) => (
            <button
              type="button"
              key={example}
              onClick={() => setExpr(example)}
              className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-700 hover:bg-blue-100"
            >
              {example}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <label className="text-xs font-semibold text-slate-600">
            Từ x = a
            <input value={from} onChange={(e) => setFrom(e.target.value)} inputMode="text" className={`${input} mt-1`} />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Đến x = b
            <input value={to} onChange={(e) => setTo(e.target.value)} inputMode="text" className={`${input} mt-1`} />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            1 đơn vị
            <select value={unit} onChange={(e) => setUnit(Number(e.target.value))} className={`${input} mt-1`}>
              {[25, 40, 50, 75, 100].map((u) => (
                <option key={u} value={u}>
                  {u} px
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Màu:</span>
          {COLORS.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setColor(c)}
              aria-label={`Màu ${c}`}
              style={{ backgroundColor: c }}
              className={`h-5 w-5 rounded-full ${color === c ? 'ring-2 ring-blue-500 ring-offset-1' : ''}`}
            />
          ))}
        </div>

        <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} />
          Vẽ hệ trục Oxy đi kèm đồ thị
        </label>
        <label className="mt-1.5 flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={showEndpoints} onChange={(e) => setShowEndpoints(e.target.checked)} />
          Chấm hai đầu mút của đồ thị
        </label>

        {error && <p className="mt-3 text-xs font-medium text-rose-600">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            Hủy
          </button>
          <button
            type="submit"
            disabled={!!error}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {initial ? 'Cập nhật' : 'Dựng đồ thị'}
          </button>
        </div>
      </form>
    </div>
  );
};
