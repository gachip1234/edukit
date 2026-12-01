/**
 * Ô nhập hàm số trực quan (MathLive): gõ ^ ra số mũ, gõ / ra phân số, "sqrt" ra dấu căn...
 * Bên ngoài vẫn trao đổi bằng biểu thức chữ (vd (2/3)x^2) mà `expression.ts` đọc được.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Delete } from 'lucide-react';
import katex from 'katex';
import type { MathfieldElement } from 'mathlive';
import { cleanExpression, expressionToLatex } from '../utils/expression';
import { latexToExpression } from '../utils/latexToExpression';

interface MathInputProps {
  value: string;
  onChange: (expression: string) => void;
  /** Nhấn Enter trong ô */
  onEnter: () => void;
  label: string;
}

/** Các mẫu chèn nhanh: #@ = phần đứng ngay trước con trỏ, #0 = vùng đang chọn, #? = ô trống */
const KEYS = [
  { title: 'Bình phương', icon: 'x^2', insert: '#@^2' },
  { title: 'Số mũ (gõ ^)', icon: 'x^{n}', insert: '#@^{#?}' },
  { title: 'Phân số (gõ /)', icon: '\\frac{a}{b}', insert: '\\frac{#@}{#?}' },
  { title: 'Căn bậc hai (gõ sqrt)', icon: '\\sqrt{x}', insert: '\\sqrt{#0}' },
  { title: 'Giá trị tuyệt đối', icon: '|x|', insert: '\\left|#0\\right|' },
  { title: 'Ngoặc', icon: '(x)', insert: '\\left(#0\\right)' },
  { title: 'Số pi', icon: '\\pi', insert: '\\pi' },
];

const MOVES = [
  { title: 'Sang trái', command: 'moveToPreviousChar', Icon: ArrowLeft },
  { title: 'Sang phải (ra khỏi số mũ, phân số)', command: 'moveToNextChar', Icon: ArrowRight },
  { title: 'Xóa', command: 'deleteBackward', Icon: Delete },
] as const;

/** Gõ tắt: log, abs viết ra đúng dạng quen dùng ở phổ thông */
const SHORTCUTS = { log: '\\log', abs: '\\left|#?\\right|' };

/**
 * MathLive tự đưa con trỏ ra khỏi số mũ sau chữ số đầu tiên (tiện cho x^2-3x). Gõ tiếp một chữ số
 * nữa (x^10) thì chữ số đó vẫn thuộc số mũ. Trả về chữ số cần đưa vào số mũ, nếu có.
 */
function strayExponentDigit(before: string, after: string): string | null {
  if (after.length !== before.length + 1) return null;
  for (let i = 0; i <= before.length; i++) {
    const digit = after[i];
    if (/\d/.test(digit) && /\^(\d|\{\d+\})$/.test(before.slice(0, i)) && after === before.slice(0, i) + digit + before.slice(i)) return digit;
  }
  return null;
}

/** Bàn phím toán ảo chỉ gồm những gì hàm số dùng được */
const key = (latex: string, insert = latex) => ({ latex, insert });
const move = (label: string, command: string) => ({ label, command: ['performWithFeedback', command], class: 'action' });
const KEYBOARD = [
  {
    label: 'Hàm số',
    rows: [
      ['x', '[separator-5]', '7', '8', '9', key('\\frac{a}{b}', '\\frac{#@}{#?}'), '[separator-5]', key('x^2', '#@^2'), key('x^n', '#@^{#?}')],
      [key('('), key(')'), '[separator-5]', '4', '5', '6', key('\\times', '\\cdot'), '[separator-5]', key('\\sqrt{x}', '\\sqrt{#0}'), key('|x|', '\\left|#0\\right|')],
      [key('\\sin'), key('\\cos'), '[separator-5]', '1', '2', '3', '-', '[separator-5]', key('\\pi'), key('e')],
      [
        key('\\tan'), key('\\ln'), '[separator-5]', '0', key(',', '{,}'), '[backspace]', '+', '[separator-5]',
        move('←', 'moveToPreviousChar'), move('→', 'moveToNextChar'),
      ],
    ],
  },
];

/** Đặt lại bàn phím mặc định cho ô soạn công thức khác */
function closeKeyboard() {
  const keyboard = window.mathVirtualKeyboard;
  if (!keyboard) return;
  keyboard.hide();
  keyboard.layouts = 'default';
  keyboard.editToolbar = 'default';
}

const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;
const toLatex = (expression: string) => expressionToLatex(expression) ?? cleanExpression(expression);
const button =
  'flex h-9 min-w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-[13px] text-slate-800 hover:border-blue-400 hover:bg-blue-50';

export const MathInput: React.FC<MathInputProps> = ({ value, onChange, onEnter, label }) => {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const field = useRef<MathfieldElement | null>(null);
  /** Biểu thức ô đang hiển thị — khác `value` nghĩa là bên ngoài vừa đổi (bấm ví dụ) */
  const shown = useRef(value);
  const latest = useRef({ value, onChange });
  /** Mã LaTeX ngay trước lần gõ cuối */
  const typed = useRef('');
  useEffect(() => {
    latest.current = { value, onChange };
  });

  useEffect(() => {
    let cancelled = false;
    let restore = () => {};
    import('mathlive')
      .then(({ MathfieldElement }) => {
        // Font KaTeX đã có sẵn trong app → không tải thêm; tắt âm thanh phím
        MathfieldElement.fontsDirectory = null;
        MathfieldElement.soundsDirectory = null;
        if (cancelled) return;
        // Số thập phân viết bằng dấu phẩy, không chen khoảng trắng (1,5)
        const separator = MathfieldElement.decimalSeparator;
        MathfieldElement.decimalSeparator = ',';
        restore = () => {
          MathfieldElement.decimalSeparator = separator;
        };
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });
    return () => {
      cancelled = true;
      restore();
      closeKeyboard();
    };
  }, []);

  const emit = useCallback(() => {
    const el = field.current;
    if (!el) return;
    const latex = el.getValue('latex');
    typed.current = latex;
    const expression = latexToExpression(latex);
    shown.current = expression;
    latest.current.onChange(expression);
  }, []);

  const handleInput = useCallback(() => {
    const el = field.current;
    if (!el) return;
    const digit = strayExponentDigit(typed.current, el.getValue('latex'));
    if (digit) {
      typed.current = '';
      el.executeCommand('deleteBackward');
      el.executeCommand('moveToPreviousChar');
      el.insert(digit, { format: 'latex' });
      // Trở lại đúng chỗ đang gõ: ngay sau số mũ
      el.executeCommand('moveAfterParent');
    }
    emit();
  }, [emit]);

  const attach = useCallback(
    (el: MathfieldElement | null) => {
      field.current = el;
      if (!el) return;
      el.smartFence = true;
      el.smartSuperscript = true;
      // Điện thoại không bật được bàn phím chữ trong ô công thức → dùng bàn phím toán
      el.mathVirtualKeyboardPolicy = isTouch() ? 'auto' : 'manual';
      el.menuItems = [];
      // "||" là hai dấu giá trị tuyệt đối lồng nhau, không đổi thành ‖
      const { '||': _, ...shortcuts } = el.inlineShortcuts;
      el.inlineShortcuts = { ...shortcuts, ...SHORTCUTS };
      shown.current = latest.current.value;
      el.value = toLatex(shown.current);
      typed.current = el.getValue('latex');
      el.addEventListener('input', handleInput);
      const keyboard = window.mathVirtualKeyboard;
      if (keyboard) {
        keyboard.layouts = KEYBOARD;
        keyboard.editToolbar = 'none';
      }
      // Điện thoại: chạm vào ô mới mở bàn phím, để còn thấy cả hộp thoại
      if (!isTouch()) requestAnimationFrame(() => el.focus());
    },
    [handleInput],
  );

  useEffect(() => {
    if (field.current && value !== shown.current) {
      shown.current = value;
      field.current.value = toLatex(value);
      typed.current = field.current.getValue('latex');
    }
  }, [value]);

  const run = (action: (el: MathfieldElement) => void) => {
    const el = field.current;
    if (!el) return;
    el.focus();
    action(el);
    emit();
  };

  if (status !== 'ready') {
    return (
      <input
        autoFocus={status === 'failed'}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm focus:bg-white focus:outline-blue-500"
      />
    );
  }

  return (
    <div
      onKeyDownCapture={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.stopPropagation();
        onEnter();
      }}
    >
      {/* Nền giấy sáng ở cả hai giao diện, giống khi vẽ */}
      <math-field
        ref={attach}
        aria-label={label}
        className="block w-full rounded-lg border border-slate-300 bg-[#fff] px-3 py-1.5 focus-within:ring-2 focus-within:ring-blue-500"
        style={{ fontSize: '1.5rem', minHeight: '3rem', color: '#0f172a' }}
      />
      {/* Điện thoại đã có các phím này trên bàn phím toán */}
      {!isTouch() && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {KEYS.map((key) => (
            <button
              type="button"
              key={key.title}
              title={key.title}
              aria-label={key.title}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() =>
                run((el) => el.insert(key.insert, { format: 'latex', selectionMode: 'placeholder', insertionMode: 'replaceSelection' }))
              }
              className={button}
              dangerouslySetInnerHTML={{ __html: katex.renderToString(key.icon, { throwOnError: false }) }}
            />
          ))}
          <span className="flex-1" />
          {MOVES.map(({ title, command, Icon }) => (
            <button
              type="button"
              key={command}
              title={title}
              aria-label={title}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => run((el) => el.executeCommand(command))}
              className={button}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}
      <p className="mt-1 text-[11px] text-slate-400">
        {isTouch() ? (
          <>
            Chạm vào ô để mở bàn phím toán. Nhấn <b>→</b> để ra khỏi số mũ, phân số.
          </>
        ) : (
          <>
            Gõ <b>^</b> viết số mũ, <b>/</b> viết phân số, <b>sqrt</b> viết căn. Nhấn <b>→</b> để ra ngoài.
          </>
        )}
      </p>
    </div>
  );
};
