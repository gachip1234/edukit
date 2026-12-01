/**
 * Bảng thuộc tính của đối tượng đang chọn: một thanh nút gọn, đặt cố định ở mép trên (máy tính)
 * hoặc mép dưới (điện thoại) bảng vẽ; mỗi nhóm tùy chọn mở trong một bảng nhỏ.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GeoElement, SelectionAnchor, StrokeStyle } from '../types/geometry';
import { computeAngleDetails } from '../utils/mathUtils';
import {
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Edit3,
  EyeOff,
  Ellipsis,
  Link2,
  Type,
  Sigma,
  Table2,
  Check,
  RotateCcw,
} from 'lucide-react';

interface FloatingPropertyBarProps {
  selectedElement: GeoElement | null;
  /** Số đối tượng đang chọn (nhiều đối tượng thì chỉ hiện các thao tác chung) */
  selectedCount: number;
  anchor?: SelectionAnchor | null;
  /** Số chỗ cắt nhau chưa lấy điểm của đối tượng đang chọn */
  crossingCount?: number;
  onTakeCrossings?: () => void;
  onUpdateElement: (updated: Partial<GeoElement>) => void;
  onDeleteElement: () => void;
  onDuplicateElement: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onEditLatex?: () => void;
  onEditFunction?: () => void;
  /** Bỏ ràng buộc dựng hình, biến thành điểm tự do */
  onRelease?: () => void;
  onHide?: () => void;
  /** Bề rộng phần bên phải đang bị khung chat che */
  rightInset?: number;
  /** Báo chiều cao thanh đang chiếm ở mép dưới (để nút khác né ra) */
  onBottomHeight?: (height: number) => void;
}

type Panel = 'color' | 'stroke' | 'fill' | 'label' | 'bind' | 'ticks' | 'ends' | 'arc' | 'more';
type Dock = 'top' | 'bottom';

const STROKE_COLORS = [
  { label: 'Đen', value: '#0f172a' },
  { label: 'Đỏ', value: '#dc2626' },
  { label: 'Xanh dương', value: '#2563eb' },
  { label: 'Xanh lá', value: '#16a34a' },
  { label: 'Vàng cam', value: '#d97706' },
  { label: 'Tím', value: '#9333ea' },
  { label: 'Hồng', value: '#db2777' },
];

const FILL_COLORS = [
  { label: 'Không màu', value: 'transparent' },
  { label: 'Xanh dương nhạt', value: 'rgba(59, 130, 246, 0.25)' },
  { label: 'Đỏ nhạt', value: 'rgba(239, 68, 68, 0.22)' },
  { label: 'Xanh lá nhạt', value: 'rgba(34, 197, 94, 0.22)' },
  { label: 'Vàng cam nhạt', value: 'rgba(245, 158, 11, 0.25)' },
  { label: 'Tím nhạt', value: 'rgba(168, 85, 247, 0.22)' },
  { label: 'Xám nhạt', value: 'rgba(100, 116, 139, 0.2)' },
];

const CHECKER =
  'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)';

const STYLES: { value: StrokeStyle; label: string; dash?: string }[] = [
  { value: 'solid', label: 'Liền' },
  { value: 'dashed', label: 'Đứt', dash: '6 4' },
  { value: 'dotted', label: 'Chấm', dash: '1.5 4' },
];

const WIDTHS = [
  { value: 1, label: 'Mảnh' },
  { value: 1.5, label: 'Chuẩn' },
  { value: 2.5, label: 'Vừa' },
  { value: 4, label: 'Đậm' },
];

const typeName = (el: GeoElement) => {
  switch (el.type) {
    case 'point':
      return 'Điểm';
    case 'segment':
      return 'Đoạn thẳng';
    case 'line':
      return el.isRay ? 'Tia' : 'Đường thẳng';
    case 'circle':
      return 'Đường tròn';
    case 'polygon':
      return 'Đa giác';
    case 'angle':
    case 'right_angle':
      return 'Góc';
    case 'latex':
      return 'LaTeX';
    case 'function':
      return 'Đồ thị';
    default:
      return '';
  }
};

/** Biểu tượng hai đường cắt nhau */
const CrossIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
    <path d="M4 5l16 14M4 18l16-12" />
    <circle cx="12" cy="12" r="3.2" fill="#f97316" stroke="none" />
  </svg>
);

/** Biểu tượng điểm có nét đứt dóng xuống hai trục */
const GuideIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
    <path d="M4 3v17h17" />
    <path d="M4 8h12v12" strokeDasharray="2 3" />
    <circle cx="16" cy="8" r="3" fill="currentColor" stroke="none" />
  </svg>
);

const BarButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  title: string;
  onClick: () => void;
  /** Bảng tùy chọn của nút đang mở */
  expanded?: boolean;
  /** Nút bật/tắt */
  pressed?: boolean;
  danger?: boolean;
  badge?: number;
}> = ({ icon, label, title, onClick, expanded, pressed, danger, badge }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-expanded={expanded}
    aria-pressed={pressed}
    className={`relative flex h-11 min-w-10 flex-col items-center justify-center gap-1 rounded-xl px-1 sm:min-w-11 sm:px-1.5 text-[10px] font-semibold leading-none whitespace-nowrap transition-colors active:scale-95 ${
      pressed
        ? 'bg-blue-600 text-white'
        : expanded
        ? 'bg-blue-50 text-blue-700'
        : danger
        ? 'text-rose-600 hover:bg-rose-50'
        : 'text-slate-700 hover:bg-slate-100'
    }`}
  >
    <span className="flex h-[18px] items-center justify-center">{icon}</span>
    {label}
    {badge !== undefined && (
      <span className="absolute -top-1 right-0 min-w-4 rounded-full bg-[#ea580c] px-1 py-0.5 text-[9px] font-bold text-[#fff]">{badge}</span>
    )}
  </button>
);

/** Một ô chọn trong bảng tùy chọn */
const Choice: React.FC<{
  on: boolean;
  onClick: () => void;
  title?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ on, onClick, title, className = '', children }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-pressed={on}
    className={`flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
      on ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
    } ${className}`}
  >
    {children}
  </button>
);

const Row: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{title}</div>
    <div className="flex flex-wrap gap-1.5">{children}</div>
  </div>
);

const MenuRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  title?: string;
  onClick: () => void;
  checked?: boolean;
}> = ({ icon, label, title, onClick, checked }) => (
  <button
    type="button"
    onClick={onClick}
    title={title ?? label}
    aria-pressed={checked}
    className="flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm text-slate-700 hover:bg-slate-100"
  >
    <span className="flex w-5 shrink-0 justify-center">{icon}</span>
    <span className="flex-1 whitespace-nowrap">{label}</span>
    {checked !== undefined && (
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
          checked ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'
        }`}
      >
        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
    )}
  </button>
);

const isNarrow = () => window.innerWidth < 640;

export const FloatingPropertyBar: React.FC<FloatingPropertyBarProps> = ({
  selectedElement: el,
  selectedCount,
  anchor,
  crossingCount = 0,
  onTakeCrossings,
  onUpdateElement,
  onDeleteElement,
  onDuplicateElement,
  onBringToFront,
  onSendToBack,
  onEditLatex,
  onEditFunction,
  onRelease,
  onHide,
  rightInset = 0,
  onBottomHeight,
}) => {
  const barRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [dock, setDock] = useState<Dock>(() => (isNarrow() ? 'bottom' : 'top'));
  /** Đang thao tác trên thanh: giữ nguyên chỗ, tránh thanh nhảy đi dưới ngón tay */
  const usingBar = useRef(false);
  const visible = selectedCount > 1 || !!el;

  // Bấm ra ngoài hoặc nhấn Esc thì đóng bảng tùy chọn
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      usingBar.current = !!barRef.current?.contains(e.target as Node);
      if (!usingBar.current) setPanel(null);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, []);
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setPanel(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [panel]);

  // Chỗ mặc định bị đối tượng chiếm thì chuyển sang mép đối diện
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!anchor || !bar || usingBar.current) return;
    const area = bar.parentElement?.parentElement?.clientHeight ?? 0;
    const zone = bar.offsetHeight + 20;
    const prefer: Dock = isNarrow() ? 'bottom' : 'top';
    const other: Dock = prefer === 'top' ? 'bottom' : 'top';
    const hits = { top: anchor.top < zone, bottom: anchor.bottom > area - zone };
    const coversSelected = prefer === 'top' && anchor.y < zone;
    setDock(hits[prefer] && (!hits[other] || coversSelected) ? other : prefer);
  }, [anchor]);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const narrowArea = (bar?.parentElement?.clientWidth ?? 0) < 900;
    onBottomHeight?.(bar && dock === 'bottom' && narrowArea ? bar.offsetHeight : 0);
  });
  useEffect(() => () => onBottomHeight?.(0), [onBottomHeight]);

  if (!visible) return null;

  const toggle = (name: Panel) => setPanel((current) => (current === name ? null : name));
  const update = (patch: object) => onUpdateElement(patch as Partial<GeoElement>);
  const once = (action?: () => void) => () => {
    setPanel(null);
    action?.();
  };

  const single = selectedCount > 1 ? null : el;
  const isAngle = single?.type === 'angle' || single?.type === 'right_angle';
  const hasStroke = !!single && single.type !== 'point' && single.type !== 'latex';
  const hasFill = !!single && (single.type === 'circle' || single.type === 'polygon' || isAngle);
  const fill = (single as { fill?: string } | null)?.fill ?? 'transparent';
  const degrees =
    single?.type === 'angle' || single?.type === 'right_angle'
      ? computeAngleDetails(single.vx, single.vy, single.p1x, single.p1y, single.p2x, single.p2y, single.size || 24)
      : null;
  const bound = single?.type === 'point' && !!(single.def || single.attachedTo);

  const panels: Partial<Record<Panel, () => React.ReactNode>> = single
    ? {
        color: () => (
          <Row title={single.type === 'point' ? 'Màu điểm' : 'Màu nét'}>
            {STROKE_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                aria-pressed={single.stroke === c.value}
                onClick={() => update({ stroke: c.value })}
                style={{ backgroundColor: c.value }}
                className={`h-9 w-9 rounded-full border border-slate-300 ${
                  single.stroke === c.value ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:scale-105'
                }`}
              />
            ))}
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(single.stroke) ? single.stroke : '#0f172a'}
              onChange={(e) => update({ stroke: e.target.value })}
              className="h-9 w-9 cursor-pointer rounded-full border-0 bg-transparent p-0"
              title="Chọn màu khác"
            />
          </Row>
        ),
        stroke: () => (
          <div className="space-y-2">
            <Row title="Kiểu nét">
              {STYLES.map((s) => (
                <Choice key={s.value} on={single.strokeStyle === s.value} onClick={() => update({ strokeStyle: s.value })} title={`Nét ${s.label.toLowerCase()}`}>
                  <svg width="22" height="6" aria-hidden="true">
                    <line x1="1" y1="3" x2="21" y2="3" stroke="currentColor" strokeWidth="2.5" strokeDasharray={s.dash} strokeLinecap="round" />
                  </svg>
                  {s.label}
                </Choice>
              ))}
            </Row>
            <Row title="Độ đậm">
              {WIDTHS.map((w) => (
                <Choice key={w.value} on={single.strokeWidth === w.value} onClick={() => update({ strokeWidth: w.value })} title={`Nét ${w.label.toLowerCase()}: ${w.value}px`}>
                  <span className="inline-block w-4 rounded-sm bg-current" style={{ height: w.value }} />
                  {w.label}
                </Choice>
              ))}
            </Row>
          </div>
        ),
        fill: () => (
          <Row title="Màu tô">
            {FILL_COLORS.map((f) => (
              <button
                key={f.value}
                type="button"
                title={f.label}
                aria-pressed={fill === f.value}
                onClick={() => update({ fill: f.value })}
                style={{
                  backgroundColor: f.value === 'transparent' ? '#fff' : f.value,
                  backgroundImage: f.value === 'transparent' ? CHECKER : undefined,
                  backgroundSize: '8px 8px',
                }}
                className={`h-9 w-9 rounded-full border border-slate-300 ${
                  fill === f.value ? 'ring-2 ring-blue-500 ring-offset-2' : 'hover:scale-105'
                }`}
              />
            ))}
          </Row>
        ),
        label: () =>
          single.type === 'point' && (
            <div className="space-y-2">
              <Row title="Cỡ chữ tên điểm">
                {[undefined, 12, 15, 18, 22].map((size) => (
                  <Choice key={size ?? 0} on={single.labelFontSize === size} onClick={() => update({ labelFontSize: size })}>
                    {size ?? 'Mặc định'}
                  </Choice>
                ))}
              </Row>
              <Row title="Kiểu chữ">
                {[
                  { value: undefined, text: 'Mặc định', css: '', title: 'Theo định dạng chung' },
                  { value: 'italic bold', text: 'A', css: 'font-serif italic font-bold text-base', title: 'In nghiêng đậm' },
                  { value: 'italic', text: 'A', css: 'font-serif italic font-normal text-base', title: 'In nghiêng' },
                  { value: 'bold', text: 'A', css: 'font-serif font-bold text-base', title: 'In đậm' },
                  { value: 'normal', text: 'A', css: 'font-serif font-normal text-base', title: 'Bình thường' },
                ].map((s) => (
                  <Choice key={s.value ?? ''} on={single.labelFontStyle === s.value} onClick={() => update({ labelFontStyle: s.value })} title={s.title}>
                    <span className={s.css}>{s.text}</span>
                  </Choice>
                ))}
              </Row>
            </div>
          ),
        bind: () =>
          single.type === 'point' && (
            <div className="w-64 space-y-2">
              {!single.def && (
                <Row title="Đặc tính điểm">
                  <Choice
                    on={(single.constraintMode || 'attached') === 'attached'}
                    onClick={() => update({ constraintMode: 'attached' })}
                    title="Điểm trượt tự do / bám theo đối tượng chính"
                    className="w-full"
                  >
                    1: Điểm trượt
                  </Choice>
                  <Choice
                    on={single.constraintMode === 'control'}
                    onClick={() => update({ constraintMode: 'control' })}
                    title="Kéo điểm làm thay đổi bán kính đường tròn hoặc co giãn hình"
                    className="w-full"
                  >
                    2: Khóa / Đổi bán kính
                  </Choice>
                </Row>
              )}
              {bound && onRelease && (
                <>
                  <p className="text-xs text-slate-500">
                    {single.def
                      ? 'Điểm đang phụ thuộc vào hình khác.'
                      : single.constraintMode === 'control'
                      ? 'Điểm đang khóa vào một hình.'
                      : 'Điểm đang trượt trên một đường.'}
                  </p>
                  <button
                    type="button"
                    onClick={once(onRelease)}
                    title="Bỏ ràng buộc (trung điểm, giao điểm, điểm trượt...) để kéo điểm đi bất cứ đâu"
                    className="w-full rounded-lg border border-blue-200 bg-blue-50 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                  >
                    Thả tự do
                  </button>
                </>
              )}
            </div>
          ),
        ticks: () =>
          single.type === 'segment' && (
            <Row title="Đánh dấu đoạn bằng nhau">
              {[0, 1, 2, 3].map((n) => (
                <Choice
                  key={n}
                  on={(single.ticks || 0) === n}
                  onClick={() => update({ ticks: n })}
                  title={n === 0 ? 'Không ký hiệu' : `${n} gạch: đánh dấu các đoạn bằng nhau`}
                  className="w-12"
                >
                  {n === 0 ? '–' : '|'.repeat(n)}
                </Choice>
              ))}
            </Row>
          ),
        ends: () =>
          single.type === 'line' && (
            <div className="space-y-2">
              <Row title={single.isRay ? 'Tên tia' : 'Tên đường thẳng'}>
                {!single.isRay && (
                  <input
                    type="text"
                    maxLength={3}
                    value={single.startLabel || ''}
                    onChange={(e) => update({ startLabel: e.target.value })}
                    placeholder="x"
                    aria-label="Tên đầu thứ nhất"
                    className="h-9 w-14 rounded-lg border border-slate-300 bg-slate-50 text-center font-serif text-base font-bold italic focus:bg-white focus:outline-blue-500"
                    title="Nhãn ở đầu thứ nhất (vd: x trong đường thẳng xy). Để trống nếu chỉ cần một nhãn."
                  />
                )}
                <input
                  type="text"
                  maxLength={3}
                  value={single.endLabel || ''}
                  onChange={(e) => update({ endLabel: e.target.value })}
                  placeholder={single.isRay ? 'x' : 'd'}
                  aria-label="Tên đầu thứ hai"
                  className="h-9 w-14 rounded-lg border border-slate-300 bg-slate-50 text-center font-serif text-base font-bold italic focus:bg-white focus:outline-blue-500"
                  title={single.isRay ? 'Nhãn tia (vd: x trong tia Ox)' : 'Nhãn đường thẳng (vd: d, hoặc y trong đường thẳng xy)'}
                />
                <Choice on={false} onClick={() => update({ isRay: !single.isRay })} title="Chuyển giữa đường thẳng và tia">
                  {single.isRay ? '→ Đường thẳng' : '→ Tia'}
                </Choice>
              </Row>
            </div>
          ),
        arc: () =>
          (single.type === 'angle' || single.type === 'right_angle') && (
            <div className="w-72 space-y-2">
              <Row title="Kiểu ký hiệu">
                {[
                  { value: 'single', text: '1 cung' },
                  { value: 'double', text: '2 cung' },
                  { value: 'triple', text: '3 cung' },
                  { value: 'tick', text: '1 gạch' },
                  { value: 'double_tick', text: '2 gạch' },
                ].map((a) => (
                  <Choice
                    key={a.value}
                    on={((single as { arcType?: string }).arcType || 'single') === a.value}
                    onClick={() => update({ arcType: a.value })}
                  >
                    {a.text}
                  </Choice>
                ))}
              </Row>
              <Row title="Cỡ ký hiệu">
                {[16, 20, 24, 32, 40].map((size) => (
                  <Choice key={size} on={(single.size || 24) === size} onClick={() => update({ size })}>
                    {size}
                  </Choice>
                ))}
              </Row>
            </div>
          ),
        more: () => (
          <div className="w-56">
            {single.type === 'function' && (
              <>
                <MenuRow icon={<span className="font-serif text-xs italic">Oxy</span>} label="Hệ trục Oxy" checked={single.showAxes !== false} onClick={() => update({ showAxes: single.showAxes === false })} />
                <MenuRow icon={<span className="text-base leading-none">•</span>} label="Chấm hai đầu mút" checked={!!single.showEndpoints} onClick={() => update({ showEndpoints: !single.showEndpoints })} />
                {(single.tableOffset || (single.formulaOffset && !single.formulaAuto)) && (
                  <MenuRow
                    icon={<RotateCcw className="h-4 w-4" />}
                    label="Đặt lại chỗ bảng, công thức"
                    onClick={once(() => update({ tableOffset: undefined, formulaOffset: undefined }))}
                  />
                )}
                <div className="my-1 border-t border-slate-100" />
              </>
            )}
            <MenuRow icon={<ArrowUp className="h-4 w-4" />} label="Đưa lên trên cùng" onClick={once(onBringToFront)} />
            <MenuRow icon={<ArrowDown className="h-4 w-4" />} label="Đưa xuống dưới cùng" onClick={once(onSendToBack)} />
            {onHide && (
              <MenuRow
                icon={<EyeOff className="h-4 w-4" />}
                label="Ẩn đối tượng"
                title="Ẩn đối tượng (hình liên kết với nó vẫn giữ nguyên)"
                onClick={once(onHide)}
              />
            )}
            <MenuRow icon={<Copy className="h-4 w-4" />} label="Nhân bản đối tượng" onClick={once(onDuplicateElement)} />
          </div>
        ),
      }
    : {};
  const content = panel ? panels[panel]?.() : null;

  return (
    <div
      // Khung định vị: giữa phần bảng vẽ đang nhìn thấy, không chặn thao tác vẽ xung quanh
      className={`pointer-events-none absolute left-0 z-[15] flex justify-center px-2 ${dock === 'top' ? 'top-2' : 'bottom-2'}`}
      style={{ right: rightInset }}
    >
      <div ref={barRef} data-testid="property-bar" className="pointer-events-auto relative max-w-full select-none">
        <div
          role="toolbar"
          aria-label="Thuộc tính đối tượng"
          className="flex flex-wrap items-center justify-center rounded-2xl border sm:gap-0.5 border-slate-200 bg-white p-1 text-slate-800 shadow-lg"
        >
          <span className="flex flex-col items-center justify-center px-1 text-center text-[11px] font-bold leading-tight text-blue-700 sm:px-1.5">
            {single ? (
              <>
                <span className="max-w-14 sm:max-w-16">{typeName(single)}</span>
                {degrees && <span className="text-slate-800">{degrees.isRightAngle ? '90°' : `${Math.round(degrees.degrees)}°`}</span>}
              </>
            ) : (
              <span>{selectedCount} đối tượng</span>
            )}
          </span>

          {single?.type === 'point' && (
            <input
              type="text"
              maxLength={4}
              value={single.label || ''}
              onChange={(e) => update({ label: e.target.value })}
              aria-label="Tên điểm"
              className="h-10 w-12 rounded-xl border border-slate-300 bg-slate-50 text-center text-base font-bold focus:bg-white focus:outline-blue-500"
              title="Đổi tên điểm (A, B, O...)"
            />
          )}

          {single?.type === 'function' && onEditFunction && (
            <BarButton icon={<Edit3 className="h-[18px] w-[18px]" />} label="Sửa" title="Sửa hàm số: biểu thức, đoạn [a; b], tên, giá trị bảng" onClick={once(onEditFunction)} />
          )}
          {single?.type === 'function' && (
            <>
              <BarButton
                icon={<Sigma className="h-[18px] w-[18px]" />}
                label="Công thức"
                title="Ẩn/hiện công thức hàm số trên đồ thị"
                pressed={!!single.showFormula}
                onClick={once(() => update({ showFormula: !single.showFormula }))}
              />
              <BarButton
                icon={<Table2 className="h-[18px] w-[18px]" />}
                label="Bảng"
                title="Ẩn/hiện bảng giá trị"
                pressed={!!single.showTable}
                onClick={once(() => update({ showTable: !single.showTable }))}
              />
              <BarButton
                icon={<GuideIcon />}
                label="Điểm dóng"
                title="Ẩn/hiện các điểm của bảng và nét đứt dóng lên hai trục"
                pressed={!!single.showTablePoints}
                onClick={once(() => update({ showTablePoints: !single.showTablePoints }))}
              />
              {/* Điện thoại: xuống hàng sau nhóm nút ẩn/hiện của đồ thị */}
              <span className="h-0 basis-full sm:hidden" />
            </>
          )}
          {single?.type === 'latex' && onEditLatex && (
            <BarButton icon={<Edit3 className="h-[18px] w-[18px]" />} label="Sửa" title="Chỉnh sửa công thức LaTeX" onClick={once(onEditLatex)} />
          )}

          {single && (
            <BarButton
              icon={<span className="h-[18px] w-[18px] rounded-full border-2 border-white shadow ring-1 ring-slate-300" style={{ backgroundColor: single.stroke }} />}
              label="Màu"
              title="Đổi màu"
              expanded={panel === 'color'}
              onClick={() => toggle('color')}
            />
          )}
          {hasStroke && (
            <BarButton
              icon={
                <svg width="20" height="14" aria-hidden="true" stroke="currentColor">
                  <line x1="1" y1="3" x2="19" y2="3" strokeWidth="2.5" />
                  <line x1="1" y1="11" x2="19" y2="11" strokeWidth="2" strokeDasharray="4 3" />
                </svg>
              }
              label="Nét"
              title="Kiểu nét và độ đậm"
              expanded={panel === 'stroke'}
              onClick={() => toggle('stroke')}
            />
          )}
          {hasFill && (
            <BarButton
              icon={
                <span
                  className="h-[18px] w-[18px] rounded-md border border-slate-400"
                  style={{
                    backgroundColor: fill === 'transparent' ? '#fff' : fill,
                    backgroundImage: fill === 'transparent' ? CHECKER : undefined,
                    backgroundSize: '6px 6px',
                  }}
                />
              }
              label="Tô"
              title="Màu tô"
              expanded={panel === 'fill'}
              onClick={() => toggle('fill')}
            />
          )}
          {single?.type === 'point' && (
            <>
              <BarButton icon={<Type className="h-[18px] w-[18px]" />} label="Chữ" title="Cỡ và kiểu chữ tên điểm" expanded={panel === 'label'} onClick={() => toggle('label')} />
              {(!single.def || (bound && onRelease)) && (
                <BarButton
                  icon={<Link2 className="h-[18px] w-[18px]" />}
                  label="Ràng buộc"
                  title="Điểm trượt, khóa điểm, thả tự do"
                  expanded={panel === 'bind'}
                  onClick={() => toggle('bind')}
                />
              )}
            </>
          )}
          {single?.type === 'segment' && (
            <BarButton
              icon={<span className="text-sm font-black">{'|'.repeat(single.ticks || 2)}</span>}
              label="Ký hiệu"
              title="Gạch đánh dấu các đoạn bằng nhau"
              expanded={panel === 'ticks'}
              onClick={() => toggle('ticks')}
            />
          )}
          {single?.type === 'line' && (
            <BarButton
              icon={<span className="font-serif text-sm font-bold italic">{single.endLabel || 'xy'}</span>}
              label="Tên"
              title="Tên đường thẳng, đổi đường thẳng / tia"
              expanded={panel === 'ends'}
              onClick={() => toggle('ends')}
            />
          )}
          {isAngle && (
            <BarButton icon={<span className="text-lg leading-none">∠</span>} label="Cung" title="Kiểu và cỡ ký hiệu góc" expanded={panel === 'arc'} onClick={() => toggle('arc')} />
          )}

          {crossingCount > 0 && onTakeCrossings && (
            <BarButton
              icon={<CrossIcon />}
              label="Giao điểm"
              title={selectedCount > 1 ? 'Lấy giao điểm của các đối tượng đang chọn' : 'Lấy mọi giao điểm của đối tượng này với hình khác'}
              badge={crossingCount}
              onClick={once(onTakeCrossings)}
            />
          )}

          {single ? (
            <BarButton icon={<Ellipsis className="h-[18px] w-[18px]" />} label="Khác" title="Thứ tự, ẩn, nhân bản" expanded={panel === 'more'} onClick={() => toggle('more')} />
          ) : (
            <BarButton icon={<Copy className="h-[18px] w-[18px]" />} label="Nhân bản" title="Nhân bản đối tượng" onClick={onDuplicateElement} />
          )}
          <BarButton
            icon={<Trash2 className="h-[18px] w-[18px]" />}
            label="Xóa"
            title="Xóa đối tượng (Phím Delete hoặc Backspace)"
            danger
            onClick={onDeleteElement}
          />
        </div>

        {content && (
          <div
            data-testid="property-panel"
            className={`absolute left-1/2 z-10 max-h-[45vh] w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2.5 text-slate-800 shadow-xl ${
              dock === 'top' ? 'top-full mt-2' : 'bottom-full mb-2'
            }`}
          >
            {content}
          </div>
        )}
      </div>
    </div>
  );
};
