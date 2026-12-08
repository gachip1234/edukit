/**
 * Công thức LaTeX dùng MathJax (chạy hoàn toàn trên trình duyệt, tải khi cần):
 *  - svg(): hình vector tự chứa, dùng cho bản xem trước và PDF;
 *  - omml(): phương trình gốc của Word (OMML), sửa được trực tiếp trong Word.
 */
import { mathmlToOmml } from './mathOmml';

export interface MathSvg {
  svg: string;
  /** Kích thước theo đơn vị em; baseline: gốc chữ nằm cách đáy dEm */
  wEm: number;
  hEm: number;
  dEm: number;
}

export interface MathEngine {
  svg(latex: string, display: boolean): MathSvg | null;
  omml(latex: string, display: boolean): string | null;
}

let enginePromise: Promise<MathEngine> | null = null;

/**
 * Chuẩn hóa LaTeX theo thói quen sách giáo khoa Việt Nam trước khi dựng:
 * \frac → \dfrac, \le → \leqslant, số thập phân 2,5 → 2{,}5, \hat/\angle → \widehat, \vec → \overrightarrow,
 * ký tự Unicode (≤ ≥ ≠ ° √ …) → lệnh LaTeX, thêm khoảng trước đơn vị.
 */
export function prettyLatex(src: string): string {
  let s = src;
  s = s.replace(/\\(?:d|t)?frac(?![a-zA-Z])/g, '\\dfrac');
  s = s.replace(/\\le(?![a-zA-Z])/g, '\\leqslant').replace(/\\ge(?![a-zA-Z])/g, '\\geqslant').replace(/\\leq(?![a-zA-Z])/g, '\\leqslant').replace(/\\geq(?![a-zA-Z])/g, '\\geqslant');
  s = s.replace(/\\hat\s*\{/g, '\\widehat{').replace(/\\angle\s*([A-Z]{1,3})\b/g, '\\widehat{$1}');
  s = s.replace(/\\vec\s*\{([A-Za-z]{2})\}/g, '\\overrightarrow{$1}');
  s = s.replace(/\\Delta\s+(?=[A-Z]{3}\b)/g, '\\triangle ');
  // Số thập phân 2,5 → 2{,5} đúng khoảng cách; bỏ qua danh sách 1,2,3 và tọa độ (1,2)
  s = s.replace(/(?<![(,;{[|]\s*)(?<![\d.,])(\d+),(\d+)(?![\d,])(?!\s*[;)\]}])/g, '$1{,}$2');
  s = s.replace(/(?<!\\)%/g, '\\%');
  const uni: Record<string, string> = { '≤': '\\leqslant ', '≥': '\\geqslant ', '≠': '\\neq ', '≈': '\\approx ', '×': '\\times ', '·': '\\cdot ', '±': '\\pm ', '°': '^\\circ', '√': '\\sqrt', 'π': '\\pi ', '∞': '\\infty ', '→': '\\to ', '⇒': '\\Rightarrow ', '⇔': '\\Leftrightarrow ', '∈': '\\in ', '⊥': '\\perp ', '∥': '\\parallel ', '△': '\\triangle ', '∠': '\\widehat', '²': '^{2}', '³': '^{3}', 'Δ': '\\Delta ' };
  s = s.replace(/[≤≥≠≈×·±°√π∞→⇒⇔∈⊥∥△∠²³Δ]/g, (c) => uni[c]);
  // \sqrt không kèm ngoặc nhọn sau khi đổi từ ký tự √: √x → \sqrt{x}
  s = s.replace(/\\sqrt\s*([A-Za-z0-9])/g, '\\sqrt{$1}');
  // khoảng nhỏ trước đơn vị đặt trong \text hoặc \mathrm
  s = s.replace(/(\d|\})\s*\\(?:text|mathrm)\{\s*(cm|mm|dm|km|m|kg|g|mg|l|ml|s|h|min|m\/s|km\/h|m\/s\^2|N|J|W|V|A|Hz|Pa|mol|độ|đồng|lít|giờ|phút|giây)\b([^}]*)\}/g, (_m, a, u, rest) => `${a}\\ \\text{${u}${rest}}`);
  return s;
}

export function loadMath(): Promise<MathEngine> {
  enginePromise ??= create();
  return enginePromise;
}

/** Ký hiệu hay dùng trong đề Toán Việt Nam, khai báo sẵn trước mỗi công thức */
const PRELUDE = String.raw`\newcommand{\R}{\mathbb{R}}\newcommand{\N}{\mathbb{N}}\newcommand{\Z}{\mathbb{Z}}\newcommand{\Q}{\mathbb{Q}}\newcommand{\vt}[1]{\overrightarrow{#1}}`;

async function create(): Promise<MathEngine> {
  const [{ mathjax }, { TeX }, { SVG }, { liteAdaptor }, { RegisterHTMLHandler }, { STATE }] = await Promise.all([
    import('mathjax-full/js/mathjax.js'),
    import('mathjax-full/js/input/tex.js'),
    import('mathjax-full/js/output/svg.js'),
    import('mathjax-full/js/adaptors/liteAdaptor.js'),
    import('mathjax-full/js/handlers/html.js'),
    import('mathjax-full/js/core/MathItem.js'),
    import('mathjax-full/js/input/tex/base/BaseConfiguration.js'),
    import('mathjax-full/js/input/tex/ams/AmsConfiguration.js'),
    import('mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js'),
    import('mathjax-full/js/input/tex/noundefined/NoUndefinedConfiguration.js'),
    import('mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js'),
  ]);
  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  const tex = new TeX({ packages: ['base', 'ams', 'newcommand', 'noundefined', 'boldsymbol'] });
  const svgOut = new SVG({ fontCache: 'none' });
  const doc = mathjax.document('', { InputJax: tex, OutputJax: svgOut });

  const svgCache = new Map<string, MathSvg | null>();
  const ommlCache = new Map<string, string | null>();
  const key = (l: string, d: boolean) => `${d ? 'D' : 'I'}${l}`;

  return {
    svg(latex, display) {
      const k = key(latex, display);
      if (svgCache.has(k)) return svgCache.get(k)!;
      let out: MathSvg | null = null;
      try {
        const node = doc.convert(PRELUDE + prettyLatex(latex), { display });
        const html = adaptor.innerHTML(node);
        const svg = html.match(/<svg[\s\S]*<\/svg>/)?.[0];
        const vb = svg?.match(/viewBox="([-\d.\s]+)"/)?.[1].split(/\s+/).map(Number);
        if (svg && vb && vb.length === 4 && !/data-mjx-error/.test(html)) {
          out = { svg, wEm: vb[2] / 1000, hEm: vb[3] / 1000, dEm: (vb[1] + vb[3]) / 1000 };
        }
      } catch {
        out = null;
      }
      svgCache.set(k, out);
      return out;
    },
    omml(latex, display) {
      const k = key(latex, display);
      if (ommlCache.has(k)) return ommlCache.get(k)!;
      let out: string | null = null;
      try {
        const item = doc.convert(PRELUDE + prettyLatex(latex), { display, end: STATE.COMPILED }) as unknown as { root?: unknown };
        out = mathmlToOmml(item.root ?? item, display);
      } catch {
        out = null;
      }
      ommlCache.set(k, out);
      return out;
    },
  };
}
