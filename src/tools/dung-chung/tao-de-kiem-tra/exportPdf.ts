/** Xuất đề thành PDF trực tiếp bằng pdf-lib, nhúng phông Tinos (số đo giống Times New Roman, có đủ dấu tiếng Việt). */
import type { PDFFont, PDFImage, PDFPage } from 'pdf-lib';
import { buildBlocks, hasMath, type Align, type Block, type Cell, type Run } from './examDoc';
import { loadMath, type MathSvg } from './math';
import type { ExamDoc } from './model';
import { replaceMissingGlyphs, toPlainMath } from './plainMath';

const FONT_FILES = { r: 'Tinos_400Regular.ttf', b: 'Tinos_700Bold.ttf', i: 'Tinos_400Regular_Italic.ttf', bi: 'Tinos_700Bold_Italic.ttf' } as const;
const fontBytes: Partial<Record<keyof typeof FONT_FILES, ArrayBuffer>> = {};

async function loadFont(key: keyof typeof FONT_FILES): Promise<ArrayBuffer> {
  const cached = fontBytes[key];
  if (cached) return cached;
  const res = await fetch(`${import.meta.env?.BASE_URL ?? "/"}fonts/${FONT_FILES[key]}`);
  if (!res.ok) throw new Error('Không tải được phông chữ để tạo PDF. Kiểm tra kết nối mạng rồi thử lại.');
  const bytes = await res.arrayBuffer();
  fontBytes[key] = bytes;
  return bytes;
}

const CM = 28.3465;
const PAGE_W = 595.28;
const PAGE_H = 841.89;

interface MathImg {
  image: PDFImage;
  w: number;
  h: number;
  asc: number;
  desc: number;
}
interface Token {
  text: string;
  font: PDFFont;
  space: boolean;
  nl?: boolean;
  img?: MathImg;
}

/** Vẽ công thức (SVG vector của MathJax) thành ảnh PNG độ phân giải cao để nhúng vào PDF */
async function rasterize(m: MathSvg): Promise<Uint8Array> {
  const PX_PER_EM = 90;
  const w = Math.max(1, Math.ceil(m.wEm * PX_PER_EM));
  const h = Math.max(1, Math.ceil(m.hEm * PX_PER_EM));
  const svg = m.svg
    .replace(/currentColor/g, '#000000')
    .replace(/ style="[^"]*"/, '')
    .replace(/ width="[^"]*"/, ` width="${w}"`)
    .replace(/ height="[^"]*"/, ` height="${h}"`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
  const blob: Blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh công thức'))), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildPdf(doc: ExamDoc): Promise<Blob> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  const t = doc.template;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`${doc.meta.examName} – ${doc.meta.subject}`);
  pdf.setCreator('EduKit');
  const bytes = await Promise.all((Object.keys(FONT_FILES) as (keyof typeof FONT_FILES)[]).map(loadFont));
  const [fr, fb, fi, fbi] = await Promise.all(bytes.map((b) => pdf.embedFont(b, { subset: false })));
  const charset = new Set(fr.getCharacterSet());
  const has = (c: string) => charset.has(c.codePointAt(0)!);
  const pick = (r: Run) => (r.b && r.i ? fbi : r.b ? fb : r.i ? fi : fr);

  const blocks = buildBlocks(doc);
  // Công thức: dựng một lần, dùng lại cho mọi chỗ xuất hiện
  const mathKey = (r: Run) => `${r.display ? 'D' : 'I'}${r.t}`;
  const mathImgs = new Map<string, { image: PDFImage; m: MathSvg }>();
  if (hasMath(blocks)) {
    const engine = await loadMath();
    const runsOf = (list: Block[]): Run[] => list.flatMap((b) => (b.k === 'p' ? b.runs : b.k === 'cols' ? runsOf([...b.left, ...b.right]) : b.k === 'options' ? b.items.flat() : []));
    for (const run of runsOf(blocks)) {
      if (!run.math || mathImgs.has(mathKey(run))) continue;
      const m = engine.svg(run.t, !!run.display);
      if (m) mathImgs.set(mathKey(run), { image: await pdf.embedPng(await rasterize(m)), m });
    }
  }

  const margin = t.marginCm * CM;
  const contentW = PAGE_W - 2 * margin;
  const bottom = margin + (t.showPageNumber || t.footerText ? 14 : 0);
  const lineK = 1.15 * t.lineSpacing;

  let page: PDFPage = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - margin;
  const newPage = () => {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - margin;
  };
  const ensure = (h: number) => {
    if (y - h < bottom) newPage();
  };

  const tokenize = (runs: Run[], size: number): Token[] => {
    const tokens: Token[] = [];
    for (const run of runs) {
      const font = pick(run);
      if (run.math) {
        const hit = mathImgs.get(mathKey(run));
        if (hit) {
          const { m, image } = hit;
          tokens.push({ text: '', font: fr, space: false, img: { image, w: m.wEm * size, h: m.hEm * size, asc: (m.hEm - m.dEm) * size, desc: m.dEm * size } });
          continue;
        }
        // Không dựng được công thức: hiện dạng chữ
        tokens.push({ text: replaceMissingGlyphs(toPlainMath(run.t), has), font: fi, space: false });
        continue;
      }
      const text = replaceMissingGlyphs(run.t, has);
      text.split(/(\n)/).forEach((seg) => {
        if (seg === '\n') return tokens.push({ text: '', font, space: false, nl: true });
        for (const part of seg.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            if (tokens.length && !tokens[tokens.length - 1].nl) tokens[tokens.length - 1].space = true;
          } else tokens.push({ text: part, font, space: false });
        }
      });
    }
    return tokens;
  };

  interface Line {
    tokens: Token[];
    width: number;
    last: boolean;
    /** Phần trên và dưới đường cơ sở; height = asc + desc */
    asc: number;
    desc: number;
    height: number;
  }
  const tokenWidth = (tk: Token, size: number) => (tk.img ? tk.img.w : tk.font.widthOfTextAtSize(tk.text, size));
  const wrap = (tokens: Token[], size: number, maxW: number): Line[] => {
    const lines: Line[] = [];
    let cur: Token[] = [];
    let w = 0;
    const flush = (last: boolean) => {
      // Bỏ khoảng trắng cuối dòng khỏi chiều rộng
      lines.push({ tokens: cur, width: w, last, asc: 0, desc: 0, height: 0 });
      cur = [];
      w = 0;
    };
    for (const tk of tokens) {
      if (tk.nl) {
        flush(true);
        continue;
      }
      const ww = tokenWidth(tk, size);
      const sp = tk.space ? tk.font.widthOfTextAtSize(' ', size) : 0;
      const prev = cur[cur.length - 1];
      const prevSp = prev?.space ? prev.font.widthOfTextAtSize(' ', size) : 0;
      if (cur.length && w + prevSp + ww > maxW) {
        // Dòng kết thúc ở từ trước: bỏ khoảng trắng của từ đó
        w -= 0;
        flush(false);
        cur.push(tk);
        w = ww + sp;
      } else {
        cur.push(tk);
        w += ww + sp;
      }
    }
    if (cur.length || lines.length === 0) flush(true);
    const lh = size * lineK;
    const asc0 = (lh - size * 1.15) / 2 + size * 0.92;
    for (const l of lines) {
      const lastTk = l.tokens[l.tokens.length - 1];
      if (lastTk?.space) l.width -= lastTk.font.widthOfTextAtSize(' ', size);
      // Dòng có công thức cao hơn thì nới dòng
      const imgs = l.tokens.filter((k) => k.img).map((k) => k.img!);
      l.asc = Math.max(asc0, ...imgs.map((i) => i.asc + 1.5));
      l.desc = Math.max(lh - asc0, ...imgs.map((i) => i.desc + 1.5));
      l.height = l.asc + l.desc;
    }
    return lines;
  };

  const drawLine = (line: Line, x0: number, top: number, size: number, maxW: number, align: Align) => {
    const base = top - line.asc;
    let extra = 0;
    let x = x0;
    if (align === 'center') x = x0 + (maxW - line.width) / 2;
    else if (align === 'right') x = x0 + maxW - line.width;
    else if (align === 'justify' && !line.last) {
      const gaps = line.tokens.slice(0, -1).filter((k) => k.space).length;
      if (gaps > 0) extra = Math.max(0, (maxW - line.width) / gaps);
    }
    line.tokens.forEach((tk, idx) => {
      if (tk.img) {
        page.drawImage(tk.img.image, { x, y: base - tk.img.desc, width: tk.img.w, height: tk.img.h });
        x += tk.img.w;
      } else {
        page.drawText(tk.text, { x, y: base, size, font: tk.font, color: rgb(0, 0, 0) });
        x += tk.font.widthOfTextAtSize(tk.text, size);
      }
      if (tk.space && idx < line.tokens.length - 1) x += tk.font.widthOfTextAtSize(' ', size) + extra;
    });
  };

  /** Vẽ một đoạn ở vị trí hiện tại, tự sang trang giữa các dòng */
  const drawPara = (b: Extract<Block, { k: 'p' }>, x0 = margin, maxW = contentW) => {
    const size = t.fontSize * (b.size ?? 1);
    const left = (b.indent ?? 0) * CM;
    const lines = wrap(tokenize(b.runs, size), size, maxW - left);
    y -= (b.before ?? 0) * 0.8;
    if (b.keepNext) ensure(lines.slice(0, 3).reduce((a, l) => a + l.height, 0) + size * lineK * (lines.length < 3 ? 2 : 0));
    for (const line of lines) {
      ensure(line.height);
      drawLine(line, x0 + left, y, size, maxW - left, b.align ?? 'left');
      y -= line.height;
    }
    y -= (b.after ?? 2) * 0.8;
  };

  const heightOfPara = (b: Extract<Block, { k: 'p' }>, maxW: number) => {
    const size = t.fontSize * (b.size ?? 1);
    return wrap(tokenize(b.runs, size), size, maxW - (b.indent ?? 0) * CM).reduce((a, l) => a + l.height, 0) + ((b.before ?? 0) + (b.after ?? 2)) * 0.8;
  };

  const drawTable = (b: Extract<Block, { k: 'table' }>) => {
    const sum = b.widths.reduce((a, c) => a + c, 0);
    const ws = b.widths.map((w) => (w / sum) * contentW);
    const pad = 3;
    const size = b.size;
    const lh = size * 1.18;
    const layout = (row: Cell[]) => {
      let col = 0;
      return row.map((c) => {
        const span = Math.min(c.span ?? 1, ws.length - col);
        const w = ws.slice(col, col + span).reduce((a, x) => a + x, 0);
        const x = ws.slice(0, col).reduce((a, x2) => a + x2, 0);
        col += span;
        const lines = wrap(tokenize([{ t: c.t, b: c.b }], size), size, w - 2 * pad);
        return { c, w, x, lines };
      });
    };
    const rowsLaid = b.rows.map(layout);
    const heightOf = (i: number) => Math.max(...rowsLaid[i].map((x) => x.lines.length * lh)) + 2 * pad;
    const drawRow = (i: number, top: number) => {
      const h = heightOf(i);
      for (const cell of rowsLaid[i]) {
        page.drawRectangle({
          x: margin + cell.x,
          y: top - h,
          width: cell.w,
          height: h,
          borderColor: rgb(0.2, 0.2, 0.2),
          borderWidth: 0.6,
          color: i < b.headRows ? rgb(0.906, 0.925, 0.953) : undefined,
        });
        const textH = cell.lines.length * lh;
        let ty = top - pad - (h - 2 * pad - textH) / 2;
        for (const line of cell.lines) {
          // Trong bảng dùng dòng cố định lh cho gọn
          drawLine({ ...line, last: true, asc: lh * 0.78, desc: lh * 0.22, height: lh }, margin + cell.x + pad, ty, size, cell.w - 2 * pad, cell.c.align ?? 'left');
          ty -= lh;
        }
      }
      return h;
    };
    const headH = Array.from({ length: Math.min(b.headRows, b.rows.length) }, (_, i) => heightOf(i)).reduce((a, c) => a + c, 0);
    ensure(headH + (b.rows.length > b.headRows ? heightOf(b.headRows) : 0));
    for (let i = 0; i < b.rows.length; i++) {
      const h = heightOf(i);
      if (y - h < bottom) {
        newPage();
        // Lặp lại hàng tiêu đề ở trang mới
        if (i >= b.headRows) for (let k = 0; k < b.headRows; k++) y -= drawRow(k, y);
      }
      y -= drawRow(i, y);
    }
    y -= 6;
  };

  const drawOptions = (b: Extract<Block, { k: 'options' }>) => {
    const indent = 0.7 * CM;
    const w = (contentW - indent) / b.cols;
    const size = t.fontSize;
    for (let i = 0; i < b.items.length; i += b.cols) {
      const group = b.items.slice(i, i + b.cols).map((runs) => wrap(tokenize(runs, size), size, w - 8));
      const h = Math.max(...group.map((l) => l.reduce((a, x) => a + x.height, 0)));
      ensure(h);
      group.forEach((lines, k) => {
        let ty = y;
        for (const line of lines) {
          drawLine({ ...line, last: true }, margin + indent + k * w, ty, size, w - 8, 'left');
          ty -= line.height;
        }
      });
      y -= h;
    }
    y -= 2;
  };

  const drawCols = (b: Extract<Block, { k: 'cols' }>) => {
    const wl = (b.widths[0] / 100) * contentW;
    const wr = contentW - wl;
    const sides: [Block[], number, number][] = [[b.left, margin, wl], [b.right, margin + wl, wr]];
    const heights = sides.map(([blocks, , w]) => blocks.reduce((a, x) => a + (x.k === 'p' ? heightOfPara(x, w) : 0), 0));
    ensure(Math.max(...heights));
    const top = y;
    let bottomY = top;
    for (const [blocks, x, w] of sides) {
      y = top;
      for (const x2 of blocks) if (x2.k === 'p') drawPara(x2, x, w);
      bottomY = Math.min(bottomY, y);
    }
    y = bottomY;
  };

  const drawImg = async (b: Extract<Block, { k: 'img' }>) => {
    const w = Math.min(b.widthCm * CM, contentW);
    const h = w * b.ratio;
    ensure(h + 6);
    const bin = atob(b.src.split(',')[1] ?? '');
    const img = await pdf.embedPng(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    page.drawImage(img, { x: margin + (contentW - w) / 2, y: y - h, width: w, height: h });
    y -= h + 6;
  };

  const optionsHeight = (b: Extract<Block, { k: 'options' }>) => {
    const w = (contentW - 0.7 * CM) / b.cols;
    let h = 2;
    for (let i = 0; i < b.items.length; i += b.cols) {
      h += Math.max(...b.items.slice(i, i + b.cols).map((runs) => wrap(tokenize(runs, t.fontSize), t.fontSize, w - 8).reduce((a, l) => a + l.height, 0)));
    }
    return h;
  };
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    const next = blocks[bi + 1];
    // Câu trắc nghiệm không bị tách giữa chừng giữa hai trang
    if (b.k === 'p' && b.keepNext && next?.k === 'img') {
      const after = blocks[bi + 2];
      ensure(heightOfPara(b, contentW) + Math.min(next.widthCm * CM, contentW) * next.ratio + 6 + (after?.k === 'options' ? optionsHeight(after) : 0));
    } else if (b.k === 'p' && b.keepNext && next?.k === 'options') ensure(heightOfPara(b, contentW) + optionsHeight(next));
    if (b.k === 'p') drawPara(b);
    else if (b.k === 'cols') drawCols(b);
    else if (b.k === 'img') await drawImg(b);
    else if (b.k === 'options') drawOptions(b);
    else if (b.k === 'table') drawTable(b);
    else if (b.k === 'rule') {
      ensure(8);
      page.drawLine({ start: { x: margin, y: y - 2 }, end: { x: PAGE_W - margin, y: y - 2 }, thickness: 0.8, color: rgb(0, 0, 0) });
      y -= 8;
    } else if (b.k === 'break') newPage();
  }

  const pages = pdf.getPages();
  if (t.showPageNumber || t.footerText) {
    pages.forEach((p, i) => {
      const text = replaceMissingGlyphs([t.footerText, t.showPageNumber ? `Trang ${i + 1} / ${pages.length}` : ''].filter(Boolean).join('   –   '), has);
      const size = 10;
      const w = fr.widthOfTextAtSize(text, size);
      p.drawText(text, { x: (PAGE_W - w) / 2, y: margin * 0.55, size, font: fr, color: rgb(0.2, 0.2, 0.2) });
    });
  }
  const out = await pdf.save();
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}
