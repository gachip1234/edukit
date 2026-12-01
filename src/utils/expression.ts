/**
 * Đọc biểu thức hàm số y = f(x) mà không dùng eval / new Function
 * (biểu thức có thể đến từ file .edukit người khác gửi).
 * Hỗ trợ: + - * / ^, ngoặc, |x|, nhân ẩn (2x, 3(x+1)), pi, e,
 * sin cos tan sqrt abs ln log exp.
 */
export type MathFn = (x: number) => number;

const FUNCTIONS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
};

/** Bỏ tiền tố "y =" / "f(x) =" */
export const cleanExpression = (text: string) => text.trim().replace(/^(y|f\s*\(\s*x\s*\))\s*=\s*/i, '').trim();

export function compileExpression(text: string): MathFn | null {
  const src = cleanExpression(text)
    .toLowerCase()
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .replace(/[−–]/g, '-')
    .replace(/[·×]/g, '*')
    .replace(/:/g, '/')
    .replace(/(\d),(\d)/g, '$1.$2');
  if (!src || src.length > 200) return null;

  const tokens = src.match(/\d+(?:\.\d+)?|\.\d+|sqrt|sin|cos|tan|abs|exp|log|ln|pi|x|e|\S/g) ?? [];
  let pos = 0;
  const peek = () => tokens[pos];
  const take = (t: string) => {
    if (tokens[pos] !== t) throw new Error('Thiếu ' + t);
    pos++;
  };
  /** Ký hiệu có thể bắt đầu một thừa số (dùng cho phép nhân ẩn) */
  const startsFactor = (t: string | undefined) =>
    t !== undefined && (/^(\d|\.\d)/.test(t) || t === 'x' || t === 'e' || t === 'pi' || t === '(' || t in FUNCTIONS);

  let insideBars = 0;
  const expr = (): MathFn => {
    let left = term();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[pos++];
      const a = left;
      const b = term();
      left = op === '+' ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
    }
    return left;
  };
  const term = (): MathFn => {
    let left = unary();
    for (;;) {
      const a = left;
      if (peek() === '*' || peek() === '/') {
        const op = tokens[pos++];
        const b = unary();
        left = op === '*' ? (x) => a(x) * b(x) : (x) => a(x) / b(x);
      } else if (startsFactor(peek()) || (peek() === '|' && insideBars === 0)) {
        const b = power();
        left = (x) => a(x) * b(x);
      } else return left;
    }
  };
  const unary = (): MathFn => {
    if (peek() === '-') {
      pos++;
      const a = unary();
      return (x) => -a(x);
    }
    if (peek() === '+') {
      pos++;
      return unary();
    }
    return power();
  };
  const power = (): MathFn => {
    const base = atom();
    if (peek() !== '^') return base;
    pos++;
    const exponent = unary();
    return (x) => Math.pow(base(x), exponent(x));
  };
  const atom = (): MathFn => {
    const t = tokens[pos++];
    if (t === undefined) throw new Error('Biểu thức bị cụt');
    if (/^(\d|\.\d)/.test(t)) {
      const v = Number(t);
      return () => v;
    }
    if (t === 'x') return (x) => x;
    if (t === 'pi') return () => Math.PI;
    if (t === 'e') return () => Math.E;
    if (t === '(') {
      const inner = expr();
      take(')');
      return inner;
    }
    if (t === '|') {
      insideBars++;
      const inner = expr();
      insideBars--;
      take('|');
      return (x) => Math.abs(inner(x));
    }
    if (Object.hasOwn(FUNCTIONS, t)) {
      const f = FUNCTIONS[t];
      const arg = power();
      return (x) => f(arg(x));
    }
    throw new Error('Không hiểu: ' + t);
  };

  try {
    const fn = expr();
    return pos === tokens.length ? fn : null;
  } catch {
    return null;
  }
}
