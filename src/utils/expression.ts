/**
 * Đọc biểu thức hàm số y = f(x) mà không dùng eval / new Function
 * (biểu thức có thể đến từ file .edukit người khác gửi).
 * Hỗ trợ: + - * / ^, ngoặc, |x|, nhân ẩn (2x, 3(x+1)), pi, e,
 * sin cos tan sqrt abs ln log exp.
 * Biểu thức được đọc thành cây rồi dùng cho cả tính giá trị lẫn viết LaTeX.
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

type Node =
  | { op: 'num'; text: string }
  | { op: 'var' }
  | { op: 'const'; name: 'pi' | 'e' }
  | { op: 'neg'; a: Node }
  | { op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { op: 'call'; name: string; a: Node };

/** Bỏ tiền tố "y =" / "f(x) =" */
export const cleanExpression = (text: string) => text.trim().replace(/^(y|f\s*\(\s*x\s*\))\s*=\s*/i, '').trim();

function parse(text: string): Node | null {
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
  const expr = (): Node => {
    let left = term();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[pos++] as '+' | '-';
      left = { op, a: left, b: term() };
    }
    return left;
  };
  const term = (): Node => {
    let left = unary();
    for (;;) {
      if (peek() === '*' || peek() === '/') {
        const op = tokens[pos++] as '*' | '/';
        left = { op, a: left, b: unary() };
      } else if (startsFactor(peek()) || (peek() === '|' && insideBars === 0)) {
        left = { op: '*', a: left, b: power() };
      } else return left;
    }
  };
  const unary = (): Node => {
    if (peek() === '-') {
      pos++;
      return { op: 'neg', a: unary() };
    }
    if (peek() === '+') {
      pos++;
      return unary();
    }
    return power();
  };
  const power = (): Node => {
    const base = atom();
    if (peek() !== '^') return base;
    pos++;
    return { op: '^', a: base, b: unary() };
  };
  const atom = (): Node => {
    const t = tokens[pos++];
    if (t === undefined) throw new Error('Biểu thức bị cụt');
    if (/^(\d|\.\d)/.test(t)) return { op: 'num', text: t };
    if (t === 'x') return { op: 'var' };
    if (t === 'pi' || t === 'e') return { op: 'const', name: t };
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
      return { op: 'call', name: 'abs', a: inner };
    }
    if (Object.hasOwn(FUNCTIONS, t)) return { op: 'call', name: t, a: power() };
    throw new Error('Không hiểu: ' + t);
  };

  try {
    const tree = expr();
    return pos === tokens.length ? tree : null;
  } catch {
    return null;
  }
}

function build(node: Node): MathFn {
  switch (node.op) {
    case 'num': {
      const v = Number(node.text);
      return () => v;
    }
    case 'var':
      return (x) => x;
    case 'const': {
      const v = node.name === 'pi' ? Math.PI : Math.E;
      return () => v;
    }
    case 'neg': {
      const a = build(node.a);
      return (x) => -a(x);
    }
    case 'call': {
      const f = FUNCTIONS[node.name];
      const a = build(node.a);
      return (x) => f(a(x));
    }
    default: {
      const a = build(node.a);
      const b = build(node.b);
      if (node.op === '+') return (x) => a(x) + b(x);
      if (node.op === '-') return (x) => a(x) - b(x);
      if (node.op === '*') return (x) => a(x) * b(x);
      if (node.op === '/') return (x) => a(x) / b(x);
      return (x) => Math.pow(a(x), b(x));
    }
  }
}

export function compileExpression(text: string): MathFn | null {
  const tree = parse(text);
  return tree ? build(tree) : null;
}

/* ------------------------------------------------------------------ */
/* Viết công thức LaTeX                                                 */
/* ------------------------------------------------------------------ */

const paren = (s: string) => `\\left(${s}\\right)`;
const isSum = (n: Node) => n.op === '+' || n.op === '-';

function latex(node: Node): string {
  switch (node.op) {
    case 'num': {
      // Viết số thập phân bằng dấu phẩy theo sách giáo khoa
      const text = node.text.startsWith('.') ? `0${node.text}` : node.text;
      return text.replace('.', '{,}');
    }
    case 'var':
      return 'x';
    case 'const':
      return node.name === 'pi' ? '\\pi' : 'e';
    case 'neg':
      return `-${isSum(node.a) || node.a.op === 'neg' ? paren(latex(node.a)) : latex(node.a)}`;
    case '+':
    case '-': {
      const right = isSum(node.b) || node.b.op === 'neg' ? paren(latex(node.b)) : latex(node.b);
      // a + (-b) viết gọn thành a - b
      if (node.op === '+' && node.b.op === 'neg' && !isSum(node.b.a)) return `${latex(node.a)} - ${latex(node.b.a)}`;
      return `${latex(node.a)} ${node.op} ${right}`;
    }
    case '*': {
      const left = isSum(node.a) ? paren(latex(node.a)) : latex(node.a);
      const needs = isSum(node.b) || node.b.op === 'neg';
      const right = needs ? paren(latex(node.b)) : latex(node.b);
      // Thừa số bên phải bắt đầu bằng chữ số thì phải viết dấu nhân
      return /^\d/.test(right) ? `${left} \\cdot ${right}` : `${left}${/^\\[a-z]+$/.test(left) ? ' ' : ''}${right}`;
    }
    case '/':
      return `\\dfrac{${latex(node.a)}}{${latex(node.b)}}`;
    case '^': {
      const base = node.a;
      const atomic = base.op === 'num' || base.op === 'var' || base.op === 'const' || (base.op === 'call' && base.name === 'abs');
      return `${atomic ? latex(base) : paren(latex(base))}^{${latex(node.b).replace(/\\dfrac/g, '\\frac')}}`;
    }
    case 'call': {
      const inner = latex(node.a);
      if (node.name === 'sqrt') return `\\sqrt{${inner}}`;
      if (node.name === 'abs') return `\\left|${inner}\\right|`;
      if (node.name === 'exp') return `e^{${inner}}`;
      const bare = node.a.op === 'var' || node.a.op === 'num' || node.a.op === 'const';
      return `\\${node.name}${bare ? ` ${inner}` : paren(inner)}`;
    }
  }
}

/** Công thức LaTeX của biểu thức (không gồm "y ="); null nếu biểu thức sai */
export function expressionToLatex(text: string): string | null {
  const tree = parse(text);
  return tree ? latex(tree) : null;
}

/** Công thức hiện trên đồ thị: "(P): y = x^{2}" */
export function functionLatex(expr: string, name?: string): string {
  const body = expressionToLatex(expr) ?? '';
  const prefix = name?.trim().replace(/[\\{}$%#&^_~]/g, '');
  return `${prefix ? `\\text{${prefix}}:\\ ` : ''}y = ${body}`;
}
