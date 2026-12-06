/** Chuyển cây MathML của MathJax sang OMML (phương trình Word). Chỉ dùng cây nút, không cần DOM. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

const NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// TEXCLASS của MathJax: OPEN = 4, CLOSE = 5, INNER = 7
const OPEN = 4;
const CLOSE = 5;
const INNER = 7;

const NARY = new Set(['∑', '∏', '∐', '∫', '∬', '∭', '∮', '⋃', '⋂', '⋁', '⋀', '⨁', '⨂']);
const INTEGRALS = new Set(['∫', '∬', '∭', '∮']);

const kids = (n: N): N[] => (n.childNodes ?? []).filter((c: N) => c && c.kind !== 'text' || false);
const textOf = (n: N): string => (typeof n.getText === 'function' ? n.getText() : (n.childNodes ?? []).map(textOf).join(''));
const attr = (n: N, name: string): string | undefined => {
  const v = n.attributes?.get?.(name);
  return v == null ? undefined : String(v);
};

const MATH_FONT = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>';
const run = (t: string, sty?: 'p' | 'b' | 'bi', nor = false) => {
  if (!t) return '';
  const rpr = nor ? '<m:rPr><m:nor/></m:rPr>' : sty ? `<m:rPr><m:sty m:val="${sty}"/></m:rPr>` : '';
  return `<m:r>${rpr}${MATH_FONT}<m:t xml:space="preserve">${esc(t)}</m:t></m:r>`;
};
const e = (inner: string) => `<m:e>${inner || '<m:r><m:t></m:t></m:r>'}</m:e>`;

const BB: Record<string, string> = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', H: 'ℍ', P: 'ℙ' };
const blackboard = (c: string) => BB[c] ?? (/[A-Z]/.test(c) ? String.fromCodePoint(0x1d538 + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(0x1d552 + c.charCodeAt(0) - 97) : c);

function isFence(n: N) {
  const k = kids(n);
  return k.length >= 2 && n.kind === 'mrow' && k[0].kind === 'mo' && k[k.length - 1].kind === 'mo' && (n.texClass === INNER || (k[0].texClass === OPEN && k[k.length - 1].texClass === CLOSE && attr(k[0], 'fence') === 'true'));
}

function naryChar(n: N): string | null {
  if (n.kind === 'mo' && NARY.has(textOf(n))) return textOf(n);
  if (['msub', 'msup', 'msubsup', 'munder', 'mover', 'munderover'].includes(n.kind)) {
    const base = kids(n)[0];
    if (base?.kind === 'mo' && NARY.has(textOf(base))) return textOf(base);
  }
  return null;
}

function nary(n: N, ch: string, body: string): string {
  let sub = '';
  let sup = '';
  const k = kids(n);
  if (n.kind === 'msub' || n.kind === 'munder') sub = conv(k[1]);
  else if (n.kind === 'msup' || n.kind === 'mover') sup = conv(k[1]);
  else if (n.kind === 'msubsup' || n.kind === 'munderover') {
    sub = conv(k[1]);
    sup = conv(k[2]);
  }
  const pr = `<m:naryPr><m:chr m:val="${esc(ch)}"/><m:limLoc m:val="${INTEGRALS.has(ch) ? 'subSup' : 'undOvr'}"/>${sub ? '' : '<m:subHide m:val="1"/>'}${sup ? '' : '<m:supHide m:val="1"/>'}</m:naryPr>`;
  return `<m:nary>${pr}<m:sub>${sub}</m:sub><m:sup>${sup}</m:sup>${e(body)}</m:nary>`;
}

/** Một dãy nút anh em; tổng/tích/tích phân lấy nút kế tiếp làm thân */
function seq(list: N[]): string {
  let out = '';
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    const ch = naryChar(n);
    if (ch) {
      const next = list[i + 1];
      out += nary(n, ch, next ? conv(next) : '');
      if (next) i++;
    } else out += conv(n);
  }
  return out;
}

function table(n: N): { rows: string[][] } {
  const rows: string[][] = [];
  for (const tr of kids(n)) {
    if (tr.kind !== 'mtr' && tr.kind !== 'mlabeledtr') continue;
    const cells = kids(tr).filter((c: N) => c.kind === 'mtd').map((c: N) => seq(kids(c)));
    rows.push(cells);
  }
  return { rows };
}

function fence(n: N): string {
  const k = kids(n);
  const open = textOf(k[0]);
  const close = textOf(k[k.length - 1]);
  const mid = k.slice(1, -1);
  const pr = `<m:dPr><m:begChr m:val="${esc(open)}"/><m:endChr m:val="${esc(close)}"/></m:dPr>`;
  if (mid.length === 1 && mid[0].kind === 'mtable') {
    const { rows } = table(mid[0]);
    if (open === '{' && !close) {
      return `<m:d>${pr}<m:e><m:eqArr>${rows.map((r) => e(r.join(''))).join('')}</m:eqArr></m:e></m:d>`;
    }
    const m = `<m:m>${rows.map((r) => `<m:mr>${r.map(e).join('')}</m:mr>`).join('')}</m:m>`;
    return `<m:d>${pr}<m:e>${m}</m:e></m:d>`;
  }
  return `<m:d>${pr}${e(seq(mid))}</m:d>`;
}

const ACCENT: Record<string, string> = { '^': '̂', 'ˆ': '̂', '̂': '̂', '~': '̃', '˜': '̃', '̃': '̃', '→': '⃗', '⃗': '⃗', '˙': '̇', '¨': '̈', '´': '́', '`': '̀', 'ˇ': '̌' };
const BAR = new Set(['¯', '‾', '_', '―', '─', '⎯']);

function conv(n: N): string {
  if (!n) return '';
  switch (n.kind) {
    case 'math':
    case 'mrow':
    case 'mstyle':
    case 'mpadded':
    case 'TeXAtom':
    case 'inferredMrow':
    case 'menclose':
      return isFence(n) ? fence(n) : seq(kids(n));
    case 'mi': {
      const v = attr(n, 'mathvariant');
      const t = v === 'double-struck' ? [...textOf(n)].map(blackboard).join('') : textOf(n);
      const sty = v === 'bold-italic' ? 'bi' : v === 'bold' || v === 'bold-sans-serif' ? 'b' : v === 'normal' || [...t].length > 1 ? 'p' : undefined;
      return run(t, sty);
    }
    case 'mn':
      return run(textOf(n));
    case 'mo': {
      const t = textOf(n).replace(/[⁡⁢⁣⁤]/g, '');
      return run(t);
    }
    case 'mtext':
    case 'ms':
      return run(textOf(n), undefined, true);
    case 'mspace':
      return parseFloat(attr(n, 'width') ?? '0') >= 0.1 ? run(' ') : '';
    case 'mphantom':
      return '';
    case 'mfrac': {
      const [a, b] = kids(n);
      const bar = attr(n, 'linethickness') === '0' || attr(n, 'linethickness') === '0em';
      return `<m:f>${bar ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ''}<m:num>${conv(a)}</m:num><m:den>${conv(b)}</m:den></m:f>`;
    }
    case 'msqrt':
      return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${e(seq(kids(n)))}</m:rad>`;
    case 'mroot': {
      const [a, b] = kids(n);
      return `<m:rad><m:radPr/><m:deg>${conv(b)}</m:deg>${e(conv(a))}</m:rad>`;
    }
    case 'msup': {
      const [a, b] = kids(n);
      return `<m:sSup><m:sSupPr/>${e(conv(a))}<m:sup>${conv(b)}</m:sup></m:sSup>`;
    }
    case 'msub': {
      const [a, b] = kids(n);
      return `<m:sSub><m:sSubPr/>${e(conv(a))}<m:sub>${conv(b)}</m:sub></m:sSub>`;
    }
    case 'msubsup': {
      const [a, b, c] = kids(n);
      return `<m:sSubSup><m:sSubSupPr/>${e(conv(a))}<m:sub>${conv(b)}</m:sub><m:sup>${conv(c)}</m:sup></m:sSubSup>`;
    }
    case 'munder':
    case 'mover':
    case 'munderover': {
      const k = kids(n);
      const base = k[0];
      const under = n.kind === 'mover' ? null : k[1];
      const over = n.kind === 'munder' ? null : n.kind === 'mover' ? k[1] : k[2];
      if (n.kind === 'mover' && over?.kind === 'mo') {
        const ch = textOf(over);
        if (BAR.has(ch)) return `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr>${e(conv(base))}</m:bar>`;
        if (ACCENT[ch]) return `<m:acc><m:accPr><m:chr m:val="${ACCENT[ch]}"/></m:accPr>${e(conv(base))}</m:acc>`;
      }
      if (n.kind === 'munder' && under?.kind === 'mo' && BAR.has(textOf(under))) {
        return `<m:bar><m:barPr><m:pos m:val="bot"/></m:barPr>${e(conv(base))}</m:bar>`;
      }
      let out = e(conv(base));
      let res = conv(base);
      if (n.kind === 'munder' || n.kind === 'munderover') res = `<m:limLow><m:limLowPr/>${e(res)}<m:lim>${conv(under)}</m:lim></m:limLow>`;
      if (n.kind === 'mover' || n.kind === 'munderover') res = `<m:limUpp><m:limUppPr/>${e(res)}<m:lim>${conv(over)}</m:lim></m:limUpp>`;
      out = res;
      return out;
    }
    case 'mtable': {
      const { rows } = table(n);
      return `<m:eqArr>${rows.map((r) => e(r.join(''))).join('')}</m:eqArr>`;
    }
    default:
      return seq(kids(n));
  }
}

export function mathmlToOmml(root: N, display: boolean): string | null {
  const body = conv(root);
  if (!body) return null;
  return display ? `<m:oMathPara xmlns:m="${NS}" xmlns:w="${W}"><m:oMath>${body}</m:oMath></m:oMathPara>` : `<m:oMath xmlns:m="${NS}" xmlns:w="${W}">${body}</m:oMath>`;
}
