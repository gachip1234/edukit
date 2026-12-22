/** Dựng chuỗi SVG từ bố cục, dùng chung cho màn hình và ảnh xuất. */
import { FONT_FAMILY, type Shape, type TimelineScene } from './layout';
import { stripText } from './model';

export interface SvgOptions {
  padding?: number; // mặc định 16
  scale?: number; // nhân vào width/height, mặc định 1
  selectedId?: string | null; // thêm viền quanh thẻ đang chọn; KHÔNG truyền khi xuất ảnh
}

/** Bỏ ký tự làm hỏng XML rồi escape */
const escapeXml = (s: string) =>
  stripText(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const stroke = (color: string | undefined, width: number | undefined) =>
  color ? ` stroke="${escapeXml(color)}" stroke-width="${width ?? 1}"` : '';

function element(s: Shape): string {
  switch (s.type) {
    case 'line':
      return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}"${stroke(s.stroke, s.width)}${s.opacity === undefined ? '' : ` stroke-opacity="${s.opacity}"`}/>`;
    case 'rect':
      return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.rx}" fill="${escapeXml(s.fill)}"${stroke(s.stroke, s.width)}/>`;
    case 'circle':
      return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${escapeXml(s.fill)}"${stroke(s.stroke, s.width)}/>`;
    case 'polygon':
      return `<polygon points="${s.points.map((p) => `${p[0]},${p[1]}`).join(' ')}" fill="${escapeXml(s.fill)}"/>`;
    case 'text':
      return `<text x="${s.x}" y="${s.y}" text-anchor="${s.anchor}" font-family="${FONT_FAMILY}" font-size="${s.size}"${s.bold ? ' font-weight="bold"' : ''}${s.italic ? ' font-style="italic"' : ''} fill="${escapeXml(s.fill)}">${escapeXml(s.text)}</text>`;
  }
}

export function sceneToSvg(scene: TimelineScene, options: SvgOptions = {}): { svg: string; width: number; height: number } {
  const { padding = 16, scale = 1, selectedId = null } = options;
  const width = scene.bounds.width + padding * 2;
  const height = scene.bounds.height + padding * 2;
  const content = scene.shapes
    .map((s) => {
      let markup = element(s);
      if (s.itemId === undefined) return markup;
      // Viền đánh dấu thẻ đang chọn
      if (s.type === 'rect' && s.itemId === selectedId) {
        markup += `<rect x="${s.x - 4}" y="${s.y - 4}" width="${s.w + 8}" height="${s.h + 8}" rx="${s.rx + 4}" fill="none" stroke="#2563eb" stroke-width="2"/>`;
      }
      return `<g data-item-id="${escapeXml(s.itemId)}">${markup}</g>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="${scene.bounds.x - padding} ${scene.bounds.y - padding} ${width} ${height}">${content}</svg>`;
  return { svg, width, height };
}
