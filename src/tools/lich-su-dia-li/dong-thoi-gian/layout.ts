/** Bố cục trục thời gian thành các hình cơ bản. Hàm thuần, đơn vị là px của SVG. */
import type { TimelineDoc, TimelineItem } from './model';
import { durationText, parseTime, timeNumber, type TimeValue } from './time';

export interface TextStyle {
  size: number;
  bold?: boolean;
  italic?: boolean;
}
export type Measure = (text: string, style: TextStyle) => number;

export const FONT_FAMILY = "Arial, 'Helvetica Neue', 'Segoe UI', sans-serif";
export const INK = '#0f172a';

export type Shape = { itemId?: string } & (
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; opacity?: number }
  | { type: 'rect'; x: number; y: number; w: number; h: number; rx: number; fill: string; stroke?: string; width?: number }
  | { type: 'circle'; cx: number; cy: number; r: number; fill: string; stroke?: string; width?: number }
  | { type: 'polygon'; points: [number, number][]; fill: string }
  | ({ type: 'text'; x: number; y: number; text: string; fill: string; anchor: 'start' | 'middle' | 'end' } & TextStyle)
);

export interface TimelineScene {
  shapes: Shape[]; // đúng thứ tự vẽ: trục, đoạn khoảng, đường nối, chấm, thẻ, chữ
  bounds: { x: number; y: number; width: number; height: number }; // bao mọi shape, chưa có lề
  warning: string | null;
}

export const estimateMeasure: Measure = (text, style) => Array.from(text).length * style.size * (style.bold ? 0.6 : 0.55);

export function wrapText(text: string, maxWidth: number, style: TextStyle, measure: Measure): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined, style) <= maxWidth) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    if (measure(word, style) <= maxWidth) {
      line = word;
      continue;
    }
    // Từ quá dài: cắt theo ký tự, mỗi dòng ít nhất một ký tự
    for (const char of Array.from(word)) {
      if (line && measure(line + char, style) > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const AXIS_COLOR = '#334155';
const CARD_GAP = 12; // khoảng hở giữa hai thẻ cùng phía
const AXIS_DISTANCE = 48; // khoảng cách từ trục tới thẻ
const PADDING = 10;
const AXIS_MARGIN = 40; // phần trục thừa ra ở hai đầu
const LANES = [0, 10, -10, 20, -20];
const SCALE_WARNING = 'Có mốc chưa đọc được năm nên đang tạm chia đều. Hãy sửa nhãn thời gian hoặc chọn "Chia đều".';

interface CardLine {
  text: string;
  fill: string;
  style: TextStyle;
}

function cardLines(item: TimelineItem, value: TimeValue | null, width: number, measure: Measure): CardLine[] {
  const duration = value && durationText(value);
  const blocks: [string, string, TextStyle][] = [
    [duration ? `${item.time} · ${duration}` : item.time, item.color, { size: 15, bold: true }],
    [item.name, INK, { size: 14, bold: true }],
    [item.period, item.color, { size: 12, italic: true }],
    [item.description, '#334155', { size: 12 }],
  ];
  return blocks.flatMap(([text, fill, style]) => wrapText(text, width, style, measure).map((t) => ({ text: t, fill, style })));
}

const lineHeight = (style: TextStyle) => style.size * 1.35;

/** Vị trí cuối của đoạn khoảng khi chia đều: nội suy giữa các mốc đọc được; null nếu thứ tự không tăng dần */
function evenEnd(pairs: { value: number; pos: number }[], end: number): number | null {
  if (pairs.some((p, i) => i > 0 && p.value < pairs[i - 1].value)) return null;
  const last = pairs[pairs.length - 1];
  if (end >= last.value) return last.pos + (end > last.value ? 55 : 0);
  const next = pairs.findIndex((p) => p.value >= end);
  if (next <= 0) return pairs[0].pos;
  const a = pairs[next - 1];
  const b = pairs[next];
  return a.pos + ((end - a.value) / (b.value - a.value)) * (b.pos - a.pos);
}

function shapeBox(s: Shape, measure: Measure): [number, number, number, number] {
  switch (s.type) {
    case 'line': {
      const half = s.width / 2;
      return [Math.min(s.x1, s.x2) - half, Math.min(s.y1, s.y2) - half, Math.max(s.x1, s.x2) + half, Math.max(s.y1, s.y2) + half];
    }
    case 'rect': {
      const half = (s.width ?? 0) / 2;
      return [s.x - half, s.y - half, s.x + s.w + half, s.y + s.h + half];
    }
    case 'circle': {
      const r = s.r + (s.width ?? 0) / 2;
      return [s.cx - r, s.cy - r, s.cx + r, s.cy + r];
    }
    case 'polygon': {
      const xs = s.points.map((p) => p[0]);
      const ys = s.points.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    case 'text': {
      const width = measure(s.text, s);
      const left = s.anchor === 'start' ? s.x : s.anchor === 'middle' ? s.x - width / 2 : s.x - width;
      return [left, s.y - s.size, left + width, s.y + s.size * 0.3];
    }
  }
}

function boundsOf(shapes: Shape[], measure: Measure): TimelineScene['bounds'] {
  if (shapes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const boxes = shapes.map((s) => shapeBox(s, measure));
  const x = Math.min(...boxes.map((b) => b[0]));
  const y = Math.min(...boxes.map((b) => b[1]));
  return { x, y, width: Math.max(...boxes.map((b) => b[2])) - x, height: Math.max(...boxes.map((b) => b[3])) - y };
}

export function layoutTimeline(doc: TimelineDoc, measure: Measure = estimateMeasure): TimelineScene {
  if (doc.items.length === 0) return { shapes: [], bounds: boundsOf([], measure), warning: null };

  const horizontal = doc.orientation === 'horizontal';
  const cardWidth = horizontal ? 180 : 240;
  /** Đổi (vị trí dọc theo trục, độ lệch ngang trục) thành tọa độ x, y */
  const at = (along: number, across: number): [number, number] => (horizontal ? [along, across] : [across, along]);

  let entries = doc.items.map((item) => {
    const parsed = parseTime(item.time);
    const value = parsed.ok ? parsed.value : null;
    return {
      item,
      value,
      start: value ? timeNumber(value.start) : null,
      // Vế cuối chỉ ghi năm có thể ra số nhỏ hơn ngày bắt đầu trong cùng năm
      end: value?.end ? Math.max(timeNumber(value.start), timeNumber(value.end)) : null,
      pos: 0,
    };
  });

  const unreadable = entries.some((e) => e.start === null);
  const scaled = doc.spacing === 'scale' && !unreadable;
  const n = entries.length;

  let toScale: ((v: number) => number) | null = null;
  if (scaled) {
    entries = [...entries].sort((a, b) => a.start! - b.start!);
    if (n > 1) {
      const values = entries.flatMap((e) => (e.end === null ? [e.start!] : [e.start!, e.end]));
      const min = Math.min(...values);
      const max = Math.max(...values);
      const length = Math.max(800, (n - 1) * 110);
      toScale = (v) => (max > min ? ((v - min) / (max - min)) * length : length / 2);
    }
  }
  const step = horizontal ? 110 : 70;
  entries.forEach((e, i) => {
    e.pos = toScale ? toScale(e.start!) : i * step;
  });

  // Đoạn khoảng và làn của từng đoạn
  const pairs = entries.flatMap((e) => (e.start === null ? [] : [{ value: e.start, pos: e.pos }]));
  const laneEnds = LANES.map(() => -Infinity);
  const spans = entries
    .filter((e) => e.end !== null)
    .sort((a, b) => a.pos - b.pos)
    .map((e) => {
      const raw = toScale ? toScale(e.end!) : evenEnd(pairs, e.end!);
      const to = raw === null ? e.pos + 40 : Math.max(raw, e.pos + 24);
      let lane = laneEnds.findIndex((end) => end <= e.pos);
      // Hết làn thì dùng lại làn trống sớm nhất
      if (lane < 0) lane = laneEnds.indexOf(Math.min(...laneEnds));
      laneEnds[lane] = to;
      return { item: e.item, from: e.pos, to, across: LANES[lane] };
    });

  const positions = entries.map((e) => e.pos);
  const spanEnds = spans.map((s) => s.to);
  const axisStart = Math.min(...positions) - (n === 1 ? 120 : AXIS_MARGIN);
  const axisEnd =
    n === 1
      ? Math.max(positions[0] + 120, ...spanEnds.map((v) => v + AXIS_MARGIN))
      : Math.max(...positions, ...spanEnds) + AXIS_MARGIN;

  const axis: Shape[] = [];
  const ranges: Shape[] = [];
  const links: Shape[] = [];
  const dots: Shape[] = [];
  const cards: Shape[] = [];
  const texts: Shape[] = [];

  const line = (a: [number, number], b: [number, number], stroke: string, width: number) =>
    ({ type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke, width }) as const;

  axis.push(line(at(axisStart, 0), at(axisEnd, 0), AXIS_COLOR, 4));
  axis.push({ type: 'polygon', points: [at(axisEnd + 14, 0), at(axisEnd, -8), at(axisEnd, 8)], fill: AXIS_COLOR });

  for (const s of spans) {
    ranges.push({ ...line(at(s.from, s.across), at(s.to, s.across), s.item.color, 8), opacity: 0.55, itemId: s.item.id });
  }

  // Mép cuối của thẻ gần nhất ở mỗi phía: [trên/trái, dưới/phải]
  const sideEnds = [-Infinity, -Infinity];
  entries.forEach((e, index) => {
    const side = index % 2;
    const direction = side === 0 ? -1 : 1;
    const itemId = e.item.id;
    const lines = cardLines(e.item, e.value, cardWidth - PADDING * 2, measure);
    const height = PADDING * 2 + lines.reduce((sum, l) => sum + lineHeight(l.style), 0);
    const size = horizontal ? cardWidth : height; // kích thước thẻ dọc theo trục
    const from = Math.max(e.pos - size / 2, sideEnds[side] + CARD_GAP);
    sideEnds[side] = from + size;
    const x = horizontal ? from : side === 0 ? -AXIS_DISTANCE - cardWidth : AXIS_DISTANCE;
    const y = horizontal ? (side === 0 ? -AXIS_DISTANCE - height : AXIS_DISTANCE) : from;

    links.push({ ...line(at(e.pos, 0), at(from + size / 2, direction * AXIS_DISTANCE), e.item.color, 2), itemId });
    const [cx, cy] = at(e.pos, 0);
    dots.push({ type: 'circle', cx, cy, r: 7, fill: e.item.color, stroke: '#ffffff', width: 2, itemId });
    cards.push({ type: 'rect', x, y, w: cardWidth, h: height, rx: 10, fill: '#ffffff', stroke: e.item.color, width: 2, itemId });

    let top = y + PADDING;
    for (const l of lines) {
      texts.push({ type: 'text', x: x + PADDING, y: top + l.style.size, text: l.text, fill: l.fill, anchor: 'start', ...l.style, itemId });
      top += lineHeight(l.style);
    }
  });

  const shapes = [...axis, ...ranges, ...links, ...dots, ...cards, ...texts];
  const titleStyle: TextStyle = { size: 22, bold: true };
  if (doc.title.trim()) {
    const content = boundsOf(shapes, measure);
    const lines = wrapText(doc.title, Math.min(900, Math.max(240, content.width - 32)), titleStyle, measure);
    const width = Math.max(...lines.map((l) => measure(l, titleStyle))) + 32;
    const height = lines.length * lineHeight(titleStyle) + 20;
    const center = content.x + content.width / 2;
    const top = content.y - 24 - height;
    // Chèn hộp tiêu đề trước phần chữ để giữ đúng thứ tự vẽ
    shapes.splice(shapes.length - texts.length, 0, { type: 'rect', x: center - width / 2, y: top, w: width, h: height, rx: 10, fill: '#ffffff' });
    lines.forEach((text, i) => {
      shapes.push({ type: 'text', x: center, y: top + 10 + i * lineHeight(titleStyle) + titleStyle.size, text, fill: INK, anchor: 'middle', ...titleStyle });
    });
  }

  return {
    shapes,
    bounds: boundsOf(shapes, measure),
    warning: doc.spacing === 'scale' && unreadable ? SCALE_WARNING : null,
  };
}
