/**
 * Đổi công thức LaTeX của ô soạn trực quan về biểu thức chữ mà `expression.ts` đọc được,
 * vd \frac{2}{3}x^{2} → (2/3)x^2. Phần không hiểu được giữ nguyên mã lệnh để biểu thức bị báo sai.
 */

const FUNCTIONS = ['sin', 'cos', 'tan', 'ln', 'log', 'exp', 'sqrt', 'abs'];
/** Lệnh LaTeX → chữ tương ứng */
const SYMBOLS: Record<string, string> = {
  cdot: '*',
  times: '*',
  ast: '*',
  div: '/',
  colon: '/',
  pi: 'pi',
  exponentialE: 'e',
  lbrack: '(',
  rbrack: ')',
  lparen: '(',
  rparen: ')',
  vert: '|',
  lvert: '|',
  rvert: '|',
  mid: '|',
  Vert: '||',
  minus: '-',
};
/** Lệnh chỉ để dàn trang */
const IGNORED = [
  'left', 'right', 'mleft', 'mright', 'middle', 'big', 'Big', 'bigg', 'Bigg', 'displaystyle', 'textstyle',
  'limits', 'nolimits', ',', ';', ':', '!', ' ', 'quad', 'qquad',
];

type Part =
  /** Chữ số, biến, dấu... ghép nguyên vào biểu thức */
  | { kind: 'text'; text: string }
  | { kind: 'fraction'; top: string; bottom: string }
  | { kind: 'power'; exponent: string }
  | { kind: 'function'; name: string };

const isSimple = (s: string) => /^(\d+([.,]\d+)?|x|pi|e)$/.test(s);
/** Tử số, mẫu số: một số hoặc x, x^2 thì không cần ngoặc */
const wrapFraction = (s: string) => (/^(\d+([.,]\d+)?|x|pi|e)(\^(\d+|x))?$/.test(s) ? s : `(${s})`);

class Reader {
  private pos = 0;
  readonly tokens: string[];

  constructor(latex: string) {
    this.tokens =
      latex
        .replace(/\{,\}/g, ',')
        .replace(/~/g, ' ')
        .match(/\\[a-zA-Z]+|\\.|\d|\S/g) ?? [];
  }

  get done() {
    return this.pos >= this.tokens.length;
  }
  peek() {
    return this.tokens[this.pos];
  }
  next() {
    return this.tokens[this.pos++];
  }

  /** Đọc tới dấu đóng `end` (hoặc hết chuỗi) */
  sequence(end?: string): Part[] {
    const parts: Part[] = [];
    while (!this.done) {
      const token = this.next();
      if (token === end) break;
      if (token === '{') {
        parts.push(...this.sequence('}'));
      } else if (token === '^') {
        parts.push({ kind: 'power', exponent: this.argument() });
      } else if (token.startsWith('\\')) {
        this.command(token.slice(1), parts);
      } else {
        parts.push({ kind: 'text', text: token });
      }
    }
    return parts;
  }

  /** Tham số của lệnh: một nhóm {...} hoặc đúng một ký hiệu (vd \frac12) */
  argument(): string {
    if (this.done) return '';
    const token = this.next();
    if (token === '{') return join(this.sequence('}'));
    const parts: Part[] = [];
    if (token.startsWith('\\')) this.command(token.slice(1), parts);
    else parts.push({ kind: 'text', text: token });
    return join(parts);
  }

  private command(name: string, parts: Part[]) {
    const push = (text: string) => parts.push({ kind: 'text', text });
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'cfrac') {
      const top = this.argument();
      parts.push({ kind: 'fraction', top, bottom: this.argument() });
    } else if (name === 'sqrt') {
      // Căn bậc n chưa hỗ trợ
      if (this.peek() === '[') push('\\sqrt[]');
      else parts.push({ kind: 'text', text: `sqrt(${this.argument()})` });
    } else if (FUNCTIONS.includes(name)) {
      parts.push({ kind: 'function', name });
    } else if (name === 'operatorname' || name === 'mathrm' || name === 'text' || name === 'mathit') {
      const word = this.argument().replace(/\*/g, '');
      if (FUNCTIONS.includes(word)) parts.push({ kind: 'function', name: word });
      else push(word);
    } else if (name === '{' || name === '}') {
      push(name === '{' ? '(' : ')');
    } else if (Object.hasOwn(SYMBOLS, name)) {
      push(SYMBOLS[name]);
    } else if ((name === 'left' || name === 'right' || name === 'mleft' || name === 'mright') && this.peek() === '.') {
      this.next();
    } else if (!IGNORED.includes(name)) {
      push(`\\${name}`);
    }
  }
}

/** Ghép hai mẩu; chen dấu nhân nếu hai số dính nhau sẽ bị đọc thành một số */
const glue = (a: string, b: string) => (/[\d.,]$/.test(a) && /^[\d.]/.test(b) ? `${a}*${b}` : a + b);

function join(parts: Part[]): string {
  let out = '';
  /** Vị trí bắt đầu của phân số vừa ghép, để đóng ngoặc nếu nó bị lấy lũy thừa */
  let fraction = -1;
  /** Mẩu ngay trước là chữ số (các chữ số liền nhau thì ghép thẳng) */
  let digit = false;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.kind === 'text') {
      const isDigit = /^[\d.,]$/.test(part.text);
      out = digit && isDigit ? out + part.text : glue(out, part.text);
      digit = isDigit;
      fraction = -1;
      continue;
    }
    digit = false;
    if (part.kind === 'power') {
      if (fraction >= 0) out = `${out.slice(0, fraction)}(${out.slice(fraction)})`;
      out += `^${isSimple(part.exponent) ? part.exponent : `(${part.exponent})`}`;
      fraction = -1;
    } else if (part.kind === 'fraction') {
      let text = `${wrapFraction(part.top)}/${wrapFraction(part.bottom)}`;
      // Đứng sau dấu chia thì cả phân số là một khối
      if (/[/:]$/.test(out)) text = `(${text})`;
      out = glue(out, text);
      fraction = out.length - text.length;
    } else {
      const call = readCall(part.name, parts, i + 1);
      out += call.text;
      i = call.last;
      fraction = -1;
    }
  }
  return out;
}

/** Hàm sin, ln... cùng tham số đứng sau nó; trả về cả vị trí mẩu cuối đã dùng */
function readCall(name: string, parts: Part[], from: number): { text: string; last: number } {
  let i = from;
  const powers: string[] = [];
  // sin^2 x nghĩa là (sin x)^2
  for (let p = parts[i]; p?.kind === 'power'; p = parts[++i]) powers.push(p.exponent);
  const is = (k: number, text: string) => {
    const p = parts[k];
    return p?.kind === 'text' && p.text === text;
  };
  let argument: Part[] = [];
  if (is(i, '(')) {
    let depth = 0;
    let end = i;
    for (; end < parts.length; end++) {
      if (is(end, '(')) depth++;
      else if (is(end, ')') && --depth === 0) break;
    }
    argument = parts.slice(i + 1, end);
    i = end;
  } else {
    // Không có ngoặc: tham số là cả tích đứng sau, vd sin 2x
    let end = i;
    for (; end < parts.length; end++) {
      const p = parts[end];
      if (p.kind === 'function' && end > i) break;
      if (p.kind === 'text' && !/^([\d.,]|x|e|pi|sqrt\(.*\))$/.test(p.text) && !(end === i && p.text === '-')) break;
    }
    argument = parts.slice(i, end);
    i = end - 1;
  }
  // sin(x)^2 trong công thức là bình phương của sin x
  for (let p = parts[i + 1]; p?.kind === 'power'; p = parts[++i + 1]) powers.push(p.exponent);
  let text = `${name}(${join(argument)})`;
  if (powers.length) {
    // Hàm ngược (sin^-1) chưa hỗ trợ
    if (powers.some((p) => p.startsWith('-'))) return { text: `\\arc${text}`, last: i };
    text = `(${text})${powers.map((p) => `^${isSimple(p) ? p : `(${p})`}`).join('')}`;
  }
  return { text, last: i };
}

/** Cặp dấu | | → giữ nguyên; lồng nhau thì viết abs(...) để đọc được */
function pairBars(text: string): string {
  const count = text.split('|').length - 1;
  if (count < 4 || count % 2) return text;
  let out = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '|') {
      out += text[i];
      continue;
    }
    // Dấu | đứng sau toán tử hoặc đầu chuỗi là dấu mở
    const opens = depth === 0 || /[-+*/(|^]$/.test(text.slice(0, i));
    depth += opens ? 1 : -1;
    out += opens ? 'abs(' : ')';
  }
  return out;
}

export function latexToExpression(latex: string): string {
  return pairBars(join(new Reader(latex).sequence()));
}
