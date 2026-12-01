/** Hộp nhập hàm số y = f(x) trên đoạn [a; b] */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import katex from 'katex';
import type { FunctionElement } from '../types/geometry';
import type { FunctionParams } from '../utils/construction';
import { cleanExpression, compileExpression, expressionToLatex, functionLatex } from '../utils/expression';
import { formatValue, parseTableXs, tableRows } from '../utils/valueTable';
import { GRAPH_LIMIT } from '../utils/functionGraph';
import { MathInput } from './MathInput';
import { isTouch } from '../utils/device';

interface FunctionDialogProps {
  /** Đồ thị đang sửa (bỏ trống khi dựng mới) */
  initial?: FunctionElement | null;
  /** Mặc định có vẽ hệ trục riêng hay không (tắt khi bảng đã hiện trục Oxy) */
  defaultShowAxes: boolean;
  /** Khoảng trục Oy đang đặt cho hệ trục của đồ thị đang sửa */
  initialRange?: { from: number; to: number } | null;
  onSubmit: (params: FunctionParams) => void;
  onClose: () => void;
}

const EXAMPLES = ['x^2', '2x - 1', '2/3x^2', '1/x', 'sqrt(x)', 'sin(x)', '|x - 1|'].map((expr) => ({
  expr,
  html: katex.renderToString(expressionToLatex(expr)!.replace(/\\dfrac/g, '\\frac'), { throwOnError: false }),
}));
const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#d97706', '#0f172a'];
const parseBound = (text: string) => (text.trim() === '' ? NaN : Number(text.trim().replace(',', '.')));

export const FunctionDialog: React.FC<FunctionDialogProps> = ({
  initial,
  defaultShowAxes,
  initialRange,
  onSubmit,
  onClose,
}) => {
  const [expr, setExpr] = useState(initial?.expr ?? 'x^2');
  const [from, setFrom] = useState(String(initial?.xMin ?? -2));
  const [to, setTo] = useState(String(initial?.xMax ?? 2));
  const [unit, setUnit] = useState(initial?.unit ?? 50);
  const [color, setColor] = useState(initial?.stroke ?? COLORS[0]);
  const [showAxes, setShowAxes] = useState(initial?.showAxes ?? defaultShowAxes);
  const [showEndpoints, setShowEndpoints] = useState(initial?.showEndpoints ?? false);

  const [name, setName] = useState(initial?.name ?? '');
  const [showFormula, setShowFormula] = useState(initial ? !!initial.showFormula : true);
  const [showTable, setShowTable] = useState(!!initial?.showTable);
  const [showTablePoints, setShowTablePoints] = useState(!!initial?.showTablePoints);
  const [tableXs, setTableXs] = useState(initial?.tableXs ?? '');

  const [yFrom, setYFrom] = useState(initialRange ? String(initialRange.from) : '');
  const [yTo, setYTo] = useState(initialRange ? String(initialRange.to) : '');
  const form = useRef<HTMLFormElement>(null);
  /** Chiều cao bàn phím toán ảo đang mở: đẩy hộp thoại lên khỏi nó */
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    // Bàn phím ảo chỉ có sau khi ô công thức được nạp
    let height = 0;
    const update = () => {
      const next = window.mathVirtualKeyboard?.boundingRect.height ?? 0;
      // Vừa mở trên màn hình thấp (xoay ngang): cuộn để ô công thức nằm trong phần còn thấy được
      if (next && !height) {
        requestAnimationFrame(() => form.current?.querySelector('math-field')?.scrollIntoView({ block: 'nearest' }));
      }
      height = next;
      setKeyboard(next);
    };
    let target: Window['mathVirtualKeyboard'] | undefined;
    const timer = window.setInterval(() => {
      if (!window.mathVirtualKeyboard) return;
      target = window.mathVirtualKeyboard;
      target.addEventListener('geometrychange', update);
      window.clearInterval(timer);
    }, 200);
    return () => {
      window.clearInterval(timer);
      target?.removeEventListener('geometrychange', update);
    };
  }, []);

  /** Điểm bắt đầu chạm, để nhận ra thao tác vuốt */
  const touch = useRef<{ x: number; y: number } | null>(null);
  /** Điện thoại: chạm hoặc vuốt ngoài ô công thức thì ẩn bàn phím toán */
  const dismissKeyboard = (target: EventTarget) => {
    const keyboard = window.mathVirtualKeyboard;
    if (!isTouch() || !keyboard?.visible || (target as Element).closest('[data-math-input]')) return;
    keyboard.hide();
  };

  const a = parseBound(from);
  const b = parseBound(to);
  const hasRange = yFrom.trim() !== '' || yTo.trim() !== '';
  const c = parseBound(yFrom);
  const d = parseBound(yTo);
  const badRange = hasRange && !(c >= -GRAPH_LIMIT && d <= GRAPH_LIMIT && c <= 0 && d >= 0 && c < d);
  const usesTable = showTable || showTablePoints;
  const badXs = usesTable && tableXs.trim() !== '' && !parseTableXs(tableXs);
  const preview = useMemo(
    () =>
      compileExpression(expr)
        ? katex.renderToString(functionLatex(expr, name), { throwOnError: false })
        : null,
    [expr, name],
  );
  /** Các giá trị x sẽ dùng cho bảng (tự chọn khi để trống) */
  const autoXs =
    usesTable && a < b && compileExpression(expr)
      ? tableRows({ expr, xMin: a, xMax: b } as FunctionElement)
          .map((r) => formatValue(r.x))
          .join('; ')
      : '';
  const error = !compileExpression(expr)
    ? 'Hàm số chưa đầy đủ hoặc có ký hiệu chưa hỗ trợ'
    : !(Number.isFinite(a) && Number.isFinite(b) && a < b)
    ? 'Đoạn [a; b] cần có a < b'
    : Math.max(Math.abs(a), Math.abs(b)) > 50
    ? 'Hai đầu đoạn nên nằm trong khoảng từ -50 đến 50'
    : badXs
    ? 'Các giá trị x cách nhau bằng dấu chấm phẩy, tối đa 9 số, vd: -2; -1; 0; 1; 2'
    : badRange
    ? `Trục Oy: nhập cả hai ô, từ một số âm hoặc 0 đến một số dương, trong khoảng -${GRAPH_LIMIT} đến ${GRAPH_LIMIT}`
    : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (error) return;
    onSubmit({
      expr: cleanExpression(expr),
      xMin: a,
      xMax: b,
      unit,
      color,
      showAxes,
      showEndpoints,
      name: name.trim() || undefined,
      showFormula,
      showTable,
      showTablePoints,
      tableXs: tableXs.trim() || undefined,
      yFrom: hasRange ? c : undefined,
      yTo: hasRange ? d : undefined,
    });
  };

  const input = 'w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:outline-blue-500';
  const check = (label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center gap-2 py-0.5 text-sm text-slate-700">
      <input type="checkbox" className="h-4 w-4 shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3"
      style={keyboard ? { paddingBottom: keyboard + 8 } : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      // Xử lý lúc thao tác đã xong để hộp thoại không dịch chuyển dưới ngón tay
      onClick={(e) => dismissKeyboard(e.target)}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        const end = e.changedTouches[0];
        if (start && Math.hypot(end.clientX - start.x, end.clientY - start.y) > 10) dismissKeyboard(e.target);
      }}
    >
      <form ref={form} onSubmit={submit} className="w-full max-w-md max-h-full overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">{initial ? 'Sửa đồ thị hàm số' : 'Dựng đồ thị hàm số'}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <span className="mb-1 block text-xs font-semibold text-slate-600">y = f(x)</span>
        <MathInput value={expr} onChange={setExpr} onEnter={() => form.current?.requestSubmit()} label="y = f(x)" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="self-center text-[11px] text-slate-400">Ví dụ:</span>
          {EXAMPLES.map((example) => (
            <button
              type="button"
              key={example.expr}
              aria-label={`Ví dụ ${example.expr}`}
              onClick={() => setExpr(example.expr)}
              className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700 hover:bg-blue-100"
              dangerouslySetInnerHTML={{ __html: example.html }}
            />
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

        <div className="mt-3 flex flex-wrap items-center gap-2">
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

        <fieldset className="mt-3 rounded-xl border border-slate-200 px-3 pb-2">
          <legend className="px-1 text-xs font-semibold text-slate-600">Hiển thị trên hình</legend>
          {check('Công thức hàm số (LaTeX)', showFormula, setShowFormula)}
          {showFormula && (
            <div className="mb-1 ml-6 flex flex-wrap items-center gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={12}
                placeholder="Tên, vd (P), (d)"
                aria-label="Tên đồ thị"
                className="w-36 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-sm focus:bg-white focus:outline-blue-500"
              />
              {/* Xem trước trên nền giấy sáng, giống khi vẽ */}
              {preview && (
                <span
                  className="max-w-full overflow-x-auto rounded-lg bg-[#fff] px-2 py-1 text-sm"
                  style={{ color }}
                  dangerouslySetInnerHTML={{ __html: preview }}
                />
              )}
            </div>
          )}
          {check('Bảng giá trị (5 cặp x, y)', showTable, setShowTable)}
          {check('Điểm của bảng và nét đứt dóng lên hai trục', showTablePoints, setShowTablePoints)}
          {usesTable && (
            <div className="mb-1 ml-6">
              <input
                value={tableXs}
                onChange={(e) => setTableXs(e.target.value)}
                placeholder={autoXs ? `Tự chọn: ${autoXs}` : 'Tự chọn'}
                aria-label="Các giá trị x của bảng"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-sm focus:bg-white focus:outline-blue-500"
              />
              <p className="mt-0.5 text-[11px] text-slate-400">Để trống thì máy tự chọn giá trị x đẹp.</p>
            </div>
          )}
          {check('Hệ trục Oxy đi kèm đồ thị', showAxes, setShowAxes)}
          {check('Chấm hai đầu mút của đồ thị', showEndpoints, setShowEndpoints)}
          <p className="mb-1 ml-6 text-[11px] text-slate-400">
            Bỏ chọn: đường cong ló thêm một đoạn ở hai đầu. Chọn: vẽ đúng đoạn [a; b].
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            Trục Oy từ
            {[
              { value: yFrom, set: setYFrom, name: 'Trục Oy từ' },
              { value: yTo, set: setYTo, name: 'Trục Oy đến' },
            ].map((field, i) => (
              <React.Fragment key={field.name}>
                {i === 1 && 'đến'}
                <input
                  value={field.value}
                  onChange={(e) => field.set(e.target.value)}
                  placeholder="Tự động"
                  aria-label={field.name}
                  className="w-24 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-sm focus:bg-white focus:outline-blue-500"
                />
              </React.Fragment>
            ))}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Để trống: đồ thị kéo dài quá (vd 1/x) tự được cắt gọn. Số nhập ở đây áp dụng cho mọi đồ thị chung hệ trục.
          </p>
        </fieldset>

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
