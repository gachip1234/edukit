/** Xuất hình vẽ dạng vector: SVG (Word, Inkscape...) và mã TikZ (LaTeX) */
import type { GeoElement, GlobalLabelStyle, PointElement } from '../types/geometry';
import { EXTENSION_DASH, extensionLines } from './extensions';
import { FORMULA_SIZE, graphGeometry } from './functionGraph';
import { renderLatexToImage } from './latexRenderer';
import { computeTickMarks, computeVisibleLine, lineExtentPoints } from './lineLabels';
import { computeAngleDetails, computeSmartPointLabelOffset, getDashArray, getElementsBoundingBox } from './mathUtils';
import { TABLE_FONT } from './valueTable';

/** Một nét vẽ trung gian, dùng chung cho SVG và TikZ */
type Style = { stroke?: string; width?: number; fill?: string; dash?: number[]; arrow?: boolean };
type Shape =
  | ({ kind: 'path'; points: number[]; closed?: boolean } & Style)
  | ({ kind: 'circle'; x: number; y: number; r: number; dot?: boolean } & Style)
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      color: string;
      style: string;
      family: string;
      /** (x, y) là tâm của chữ */
      center?: boolean;
      /** Mã LaTeX thay cho chữ khi xuất TikZ */
      tex?: string;
    }
  | { kind: 'latex'; x: number; y: number; latex: string; size: number; color: string; height?: number };

/** Số trong bảng giá trị viết bằng LaTeX */
const valueTex = (value: string) =>
  value === '–' ? '--' : `$${value.replace('≈', '\\approx ').replace('−', '-').replace(',', '{,}')}$`;

function toShapes(elements: GeoElement[], labelStyle?: GlobalLabelStyle): Shape[] {
  const shown = elements.filter((e) => !e.hidden);
  const shapes: Shape[] = [];
  const labels: Shape[] = [];
  const points: Shape[] = [];
  const text = (x: number, y: number, value: string, size: number, color: string, style = 'italic bold', family = 'serif') =>
    ({ kind: 'text', x, y, text: value, size, color, style, family }) as const;

  // Phần kéo dài nét đứt nằm dưới mọi hình
  for (const ext of extensionLines(elements)) {
    shapes.push({ kind: 'path', points: ext.points, stroke: ext.stroke, width: ext.width, dash: EXTENSION_DASH });
  }

  for (const el of shown) {
    const style: Style = {
      stroke: el.stroke,
      width: el.strokeWidth,
      dash: getDashArray(el.strokeStyle, el.strokeWidth),
    };
    switch (el.type) {
      case 'segment': {
        shapes.push({ kind: 'path', points: [el.x1, el.y1, el.x2, el.y2], ...style });
        const midX = (el.x1 + el.x2) / 2;
        const midY = (el.y1 + el.y2) / 2;
        const covered = shown.some((p) => p.type === 'point' && Math.hypot(p.x - midX, p.y - midY) < 10);
        if (el.ticks && !covered) {
          for (const pts of computeTickMarks(el.x1, el.y1, el.x2, el.y2, el.ticks)) {
            shapes.push({ kind: 'path', points: pts, stroke: el.stroke, width: 1.6 });
          }
        }
        break;
      }
      case 'line': {
        const visible = computeVisibleLine(
          el.x1,
          el.y1,
          el.x2,
          el.y2,
          100000,
          100000,
          Boolean(el.isRay),
          lineExtentPoints(el, shown),
        );
        shapes.push({ kind: 'path', points: visible.points, ...style });
        const size = labelStyle?.fontSize || 15;
        const color = labelStyle?.color || el.stroke;
        if (el.endLabel?.trim()) labels.push(text(visible.end.x, visible.end.y, el.endLabel.trim(), size, color));
        if (!el.isRay && el.startLabel?.trim() && visible.start) {
          labels.push(text(visible.start.x, visible.start.y, el.startLabel.trim(), size, color));
        }
        break;
      }
      case 'circle':
        shapes.push({ kind: 'circle', x: el.cx, y: el.cy, r: el.radius, fill: el.fill, ...style });
        break;
      case 'polygon':
        shapes.push({ kind: 'path', points: el.points, closed: el.closed, fill: el.fill, ...style });
        break;
      case 'angle':
      case 'right_angle': {
        const d = computeAngleDetails(el.vx, el.vy, el.p1x, el.p1y, el.p2x, el.p2y, el.size || 24, el.arcType || 'single');
        if (el.fill && el.fill !== 'transparent' && d.fillPoints.length) {
          shapes.push({ kind: 'path', points: d.fillPoints, closed: true, fill: el.fill });
        }
        for (const pts of [d.strokePoints, ...(d.extraStrokeLines ?? [])]) {
          shapes.push({ kind: 'path', points: pts, ...style });
        }
        break;
      }
      case 'function': {
        const graph = graphGeometry(el, shown);
        const { axes } = graph;
        if (axes) {
          const axis = { stroke: '#475569', width: 1.3 };
          shapes.push({ kind: 'path', points: [axes.left, el.oy, axes.right, el.oy], arrow: true, ...axis });
          shapes.push({ kind: 'path', points: [el.ox, axes.bottom, el.ox, axes.top], arrow: true, ...axis });
          labels.push(text(axes.right - 6, el.oy + 6, 'x', 15, '#334155'));
          labels.push(text(el.ox + 9, axes.top - 4, 'y', 15, '#334155'));
          for (const t of axes.xTicks) {
            shapes.push({ kind: 'path', points: [t.x, t.y - 3, t.x, t.y + 3], stroke: '#475569', width: 1 });
          }
          for (const t of axes.yTicks) {
            shapes.push({ kind: 'path', points: [t.x - 3, t.y, t.x + 3, t.y], stroke: '#475569', width: 1 });
          }
        }
        for (const m of graph.marks) {
          for (const line of m.guides) shapes.push({ kind: 'path', points: line, stroke: '#64748b', width: 1.2, dash: [4, 4] });
        }
        const centered = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
          ({
            ...text(x, y, value, size, color, bold ? 'italic bold' : 'normal'),
            center: true,
            tex: bold ? `$${value}$` : valueTex(value),
          }) as const;
        for (const v of graph.axisValues) labels.push(centered(v.x, v.y, v.text, 11, '#334155'));
        for (const branch of graph.branches) shapes.push({ kind: 'path', points: branch, ...style });
        for (const p of [...graph.endpoints, ...graph.marks]) {
          points.push({ kind: 'circle', x: p.x, y: p.y, r: 3.5, fill: el.stroke, dot: true });
        }
        for (const c of graph.table?.cells ?? []) {
          const { x, y, width, height } = c;
          shapes.push({
            kind: 'path',
            points: [x, y, x + width, y, x + width, y + height, x, y + height],
            closed: true,
            fill: c.header ? '#f1f5f9' : '#ffffff',
            stroke: '#475569',
            width: 1,
          });
          labels.push(centered(x + width / 2, y + height / 2, c.text, TABLE_FONT, '#0f172a', c.header));
        }
        if (graph.formula) {
          const { latex, x, y, height } = graph.formula;
          labels.push({ kind: 'latex', x, y, height, latex, size: FORMULA_SIZE, color: el.stroke });
        }
        break;
      }
      case 'latex':
        labels.push({ kind: 'latex', x: el.x, y: el.y, latex: el.latex, size: el.fontSize, color: el.color || el.stroke });
        break;
      case 'point': {
        points.push({
          kind: 'circle',
          x: el.x,
          y: el.y,
          r: el.radius,
          fill: el.stroke,
          stroke: '#ffffff',
          width: 1.5,
          dot: true,
        });
        if (el.label) labels.push(pointLabel(el, shown, labelStyle));
      }
    }
  }
  return [...shapes, ...points, ...labels];
}

function pointLabel(el: PointElement, shown: GeoElement[], global?: GlobalLabelStyle): Shape {
  const offset = computeSmartPointLabelOffset(el, shown);
  return {
    kind: 'text',
    x: el.x + offset.x,
    y: el.y + offset.y,
    text: el.label!,
    size: el.labelFontSize || global?.fontSize || 15,
    color: el.labelColor || global?.color || el.stroke || '#0f172a',
    style: el.labelFontStyle || global?.fontStyle || 'italic bold',
    family: el.labelFontFamily || global?.fontFamily || 'serif',
  };
}

/** Tách màu thành mã #rrggbb và độ trong suốt (nhiều phần mềm không hiểu rgba trong SVG) */
export function splitColor(color: string | undefined): { hex: string; opacity: number } | null {
  if (!color || color === 'transparent') return null;
  const rgb = color.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?/i);
  const to2 = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  if (rgb) {
    return { hex: `#${to2(+rgb[1])}${to2(+rgb[2])}${to2(+rgb[3])}`, opacity: rgb[4] === undefined ? 1 : +rgb[4] };
  }
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (hex) return { hex: `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}`.toLowerCase(), opacity: 1 };
  const named: Record<string, string> = { white: '#ffffff', black: '#000000', red: '#ff0000', blue: '#0000ff', green: '#008000' };
  return { hex: named[color.toLowerCase()] ?? '#000000', opacity: 1 };
}

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number) => +v.toFixed(2);

export async function buildSvg(elements: GeoElement[], labelStyle?: GlobalLabelStyle): Promise<string | null> {
  const box = getElementsBoundingBox(elements, 24);
  if (!box) return null;

  const paint = (s: Style) => {
    const fill = splitColor(s.fill);
    const stroke = splitColor(s.stroke);
    return [
      fill ? `fill="${fill.hex}"${fill.opacity < 1 ? ` fill-opacity="${fill.opacity}"` : ''}` : 'fill="none"',
      stroke
        ? `stroke="${stroke.hex}" stroke-width="${s.width ?? 1}"${stroke.opacity < 1 ? ` stroke-opacity="${stroke.opacity}"` : ''}`
        : '',
      s.dash?.length ? `stroke-dasharray="${s.dash.join(',')}"` : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const body: string[] = [];
  for (const shape of toShapes(elements, labelStyle)) {
    if (shape.kind === 'path') {
      const pts: string[] = [];
      for (let i = 0; i + 1 < shape.points.length; i += 2) pts.push(`${n(shape.points[i])},${n(shape.points[i + 1])}`);
      const tag = shape.closed ? 'polygon' : 'polyline';
      body.push(`<${tag} points="${pts.join(' ')}" ${paint(shape)} stroke-linejoin="round"/>`);
      if (shape.arrow) {
        const [ax, ay, bx, by] = shape.points;
        const angle = Math.atan2(by - ay, bx - ax);
        const wing = (turn: number) => `${n(bx - 10 * Math.cos(angle + turn))},${n(by - 10 * Math.sin(angle + turn))}`;
        body.push(`<polyline points="${wing(0.42)} ${n(bx)},${n(by)} ${wing(-0.42)}" ${paint({ ...shape, dash: [] })}/>`);
      }
    } else if (shape.kind === 'circle') {
      body.push(`<circle cx="${n(shape.x)}" cy="${n(shape.y)}" r="${n(shape.r)}" ${paint(shape)}/>`);
    } else if (shape.kind === 'text') {
      const color = splitColor(shape.color)?.hex ?? '#000000';
      body.push(
        `<text x="${n(shape.x)}" y="${n(shape.y + shape.size * (shape.center ? 0.34 : 0.82))}"${shape.center ? ' text-anchor="middle"' : ''} font-family="${escapeXml(shape.family)}" font-size="${shape.size}"` +
          `${shape.style.includes('italic') ? ' font-style="italic"' : ''}${shape.style.includes('bold') ? ' font-weight="bold"' : ''}` +
          ` fill="${color}">${escapeXml(shape.text)}</text>`,
      );
    } else {
      // Công thức LaTeX được chèn dưới dạng ảnh
      const image = await renderLatexToImage(shape.latex, shape.size, shape.color);
      body.push(
        `<image x="${n(shape.x)}" y="${n(shape.y)}" width="${image.width}" height="${image.height}" href="${image.dataUrl}"/>`,
      );
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(box.width)}" height="${n(box.height)}" viewBox="${n(box.minX)} ${n(box.minY)} ${n(box.width)} ${n(box.height)}">`,
    ...body,
    '</svg>',
  ].join('\n');
}

/** 50px trên bảng = 1cm trong TikZ */
const CM = 50;

function texLabel(value: string): string {
  const name = value.match(/^([A-Za-z])_?(\d*)('*)$/);
  if (name) return `$${name[1]}${name[2] ? `_{${name[2]}}` : ''}${name[3]}$`;
  if (/^-?\d+$/.test(value)) return `$${value}$`;
  const special: Record<string, string> = {
    '\\': '\\textbackslash{}',
    '~': '\\textasciitilde{}',
    '^': '\\textasciicircum{}',
  };
  return value.replace(/[\\~^&%$#_{}]/g, (c) => special[c] ?? `\\${c}`);
}

export function buildTikz(elements: GeoElement[], labelStyle?: GlobalLabelStyle): string | null {
  const box = getElementsBoundingBox(elements, 0);
  if (!box) return null;
  const colors = new Map<string, string>();
  const colorName = (hex: string) => {
    if (!colors.has(hex)) colors.set(hex, `hinh${String.fromCharCode(65 + (colors.size % 26))}${colors.size >= 26 ? colors.size : ''}`);
    return colors.get(hex)!;
  };
  const at = (x: number, y: number) => `(${((x - box.minX) / CM).toFixed(3)},${((box.maxY - y) / CM).toFixed(3)})`;

  const options = (s: Style) => {
    const fill = splitColor(s.fill);
    const stroke = splitColor(s.stroke);
    return [
      stroke ? `draw=${colorName(stroke.hex)}` : '',
      stroke ? `line width=${((s.width ?? 1) * 0.4).toFixed(2)}pt` : '',
      fill ? `fill=${colorName(fill.hex)}` : '',
      fill && fill.opacity < 1 ? `fill opacity=${fill.opacity}` : '',
      s.dash?.length ? (s.dash[0] <= 3 ? 'dotted' : 'dashed') : '',
      s.arrow ? '->' : '',
    ]
      .filter(Boolean)
      .join(', ');
  };

  const body: string[] = [];
  for (const shape of toShapes(elements, labelStyle)) {
    if (shape.kind === 'path') {
      const pts: string[] = [];
      for (let i = 0; i + 1 < shape.points.length; i += 2) pts.push(at(shape.points[i], shape.points[i + 1]));
      // Nét dài (đồ thị, cung) viết gọn bằng plot coordinates
      const path = pts.length > 12 ? `plot coordinates {${pts.join(' ')}}` : pts.join(' -- ');
      body.push(`  \\path[${options(shape)}] ${path}${shape.closed ? ' -- cycle' : ''};`);
    } else if (shape.kind === 'circle') {
      const style = shape.dot ? { fill: shape.fill } : shape;
      const radius = shape.dot ? '1.5pt' : `${(shape.r / CM).toFixed(3)}cm`;
      body.push(`  \\path[${options(style)}] ${at(shape.x, shape.y)} circle (${radius});`);
    } else {
      const color = colorName(splitColor(shape.color)?.hex ?? '#000000');
      const content = shape.kind === 'latex' ? `$${shape.latex}$` : shape.tex ?? texLabel(shape.text);
      const font = shape.size <= 12 ? ', font=\\scriptsize' : '';
      // Công thức đồ thị căn giữa theo chiều dọc, số trong bảng căn giữa ô
      const middle = shape.kind === 'latex' && shape.height !== undefined;
      const anchor = shape.kind === 'text' && shape.center ? 'center' : middle ? 'west' : 'north west';
      const y = middle ? shape.y + shape.height! / 2 : shape.y;
      body.push(`  \\node[anchor=${anchor}, inner sep=0pt, text=${color}${font}] at ${at(shape.x, y)} {${content}};`);
    }
  }

  return [
    '% Cần khai báo: \\usepackage{tikz} và \\usepackage{amsmath,amssymb}',
    '\\begin{tikzpicture}[line cap=round, line join=round]',
    ...[...colors].map(([hex, name]) => `  \\definecolor{${name}}{HTML}{${hex.slice(1).toUpperCase()}}`),
    ...body,
    '\\end{tikzpicture}',
    '',
  ].join('\n');
}

export function downloadText(content: string, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
