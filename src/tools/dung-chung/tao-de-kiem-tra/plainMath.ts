/**
 * Công thức trong đề viết bằng ký tự Unicode (x², √, ≤, π…) để cả Word lẫn PDF hiển thị giống nhau.
 * Hàm này dọn những gì AI hoặc người dán vào còn sót ở dạng LaTeX.
 */
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', n: 'ⁿ', '+': '⁺', '-': '⁻' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };

const mapAll = (s: string, table: Record<string, string>) => {
  const out = [...s].map((c) => table[c]);
  return out.every(Boolean) ? out.join('') : null;
};

const SYMBOLS: [RegExp, string][] = [
  [/\\leq?\b|\\leqslant\b/g, '≤'],
  [/\\geq?\b|\\geqslant\b/g, '≥'],
  [/\\neq?\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\pi\b/g, 'π'],
  [/\\infty\b/g, '∞'],
  [/\\cdot\b/g, '·'],
  [/\\times\b/g, '×'],
  [/\\div\b/g, ':'],
  [/\\pm\b/g, '±'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\delta\b/g, 'δ'],
  [/\\theta\b/g, 'θ'],
  [/\\lambda\b/g, 'λ'],
  [/\\omega\b/g, 'ω'],
  [/\\Omega\b/g, 'Ω'],
  [/\\rightarrow\b|\\to\b/g, '→'],
  [/\\Rightarrow\b/g, '⇒'],
  [/\\circ\b|\^\{\\circ\}/g, '°'],
  [/\\(?:left|right)\b/g, ''],
  [/\\[,;!: ]/g, ' '],
];

export function toPlainMath(input: string): string {
  let s = input.replace(/\r/g, '');
  // \frac{a}{b} → (a)/(b), \sqrt{x} → √(x)
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => `${/^\w+$/.test(a) ? a : `(${a})`}/${/^\w+$/.test(b) ? b : `(${b})`}`);
    s = s.replace(/\\sqrt\{([^{}]*)\}/g, (_, a: string) => (/^\w+$/.test(a) ? `√${a}` : `√(${a})`));
  }
  for (const [re, rep] of SYMBOLS) s = s.replace(re, rep);
  s = s.replace(/\^\{([^{}]*)\}/g, (_m, a: string) => mapAll(a, SUP) ?? `^(${a})`);
  s = s.replace(/\^([0-9n])/g, (_, a: string) => SUP[a]);
  s = s.replace(/_\{([^{}]*)\}/g, (_m, a: string) => mapAll(a, SUB) ?? `_${a}`);
  s = s.replace(/_([0-9])/g, (_, a: string) => SUB[a]);
  s = s.replace(/\$\$?/g, '');
  s = s.replace(/\\text\{([^{}]*)\}/g, '$1').replace(/\\mathrm\{([^{}]*)\}/g, '$1');
  s = s.replace(/\\\\/g, '\n');
  return s;
}

/** Ký tự Tinos không có: thay bằng chữ để PDF không hiện ô vuông */
const FALLBACK: Record<string, string> = {
  '∈': ' thuộc ',
  '∪': ' ∪ ',
  '≅': ' ≅ ',
  '⊥': ' vuông góc ',
  '∥': ' // ',
  '∠': 'góc ',
  '△': 'tam giác ',
  '⇒': ' → ',
  '⇔': ' ↔ ',
  '∼': '~',
  '∀': 'với mọi ',
  '∃': 'tồn tại ',
};
export const replaceMissingGlyphs = (s: string, has: (c: string) => boolean) =>
  [...s].map((c) => (c === '\n' || c === '\t' || has(c) ? c : FALLBACK[c] ?? (c.charCodeAt(0) > 0x2fff ? '' : '?'))).join('');
