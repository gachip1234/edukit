/** Hình kèm câu hỏi: hình hình học / đồ thị vẽ ngay trên trình duyệt, hoặc tranh minh họa tình huống thực tế do Gemini vẽ. */
import { generateScene } from '../../toan/hinh-thuc-te/imageAi';
import type { Figure, Question } from './model';
import { SpecError, checkSpec, specToSvg, svgToPng } from './figureSvg';

export const DEFAULT_FIGURE_WIDTH_CM = 8;
export const SCENE_WIDTH_CM = 10;

export const FIGURE_EXAMPLE = `{
  "points": {"A": [0, 3], "B": [-2, 0], "C": [4, 0], "H": [0, 0]},
  "polygons": [["A", "B", "C"]],
  "segments": [["A", "H", "dashed"]],
  "right_angles": [["A", "H", "B"]]
}`;

export const SCENE_EXAMPLE = `{
  "scene": "Một cái thang dựa vào bức tường nhà, chân thang đặt trên sân phẳng"
}`;

export class FigureError extends Error {}

export function parseSpec(text: string): Record<string, unknown> {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new FigureError('Mô tả hình không phải JSON hợp lệ. Kiểm tra dấu ngoặc và dấu phẩy.');
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new FigureError('Mô tả hình phải là một đối tượng JSON { … }.');
  return v as Record<string, unknown>;
}

export const isScene = (specText: string) => {
  try {
    return typeof parseSpec(specText).scene === 'string';
  } catch {
    return false;
  }
};

/** Thu nhỏ ảnh AI về PNG rộng tối đa 1000px để file đề nhẹ */
function toPng(src: string, maxW = 1000): Promise<{ png: string; ratio: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxW / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve({ png: c.toDataURL('image/png'), ratio: c.height / c.width });
    };
    img.onerror = () => reject(new FigureError('Ảnh nhận về không mở được.'));
    img.src = src;
  });
}

/** Vẽ hình theo mô tả: có "scene" thì nhờ Gemini vẽ tranh tình huống, ngược lại dựng hình học / đồ thị trên trình duyệt */
export async function renderFigure(specText: string, signal?: AbortSignal): Promise<{ png: string; ratio: number }> {
  const spec = parseSpec(specText);
  try {
    if (typeof spec.scene === 'string') {
      if (!spec.scene.trim()) throw new FigureError('Mô tả tình huống đang trống.');
      const img = await generateScene(spec.scene, signal);
      return await toPng(img.src);
    }
    const problems = checkSpec(spec);
    if (problems.length) throw new FigureError(`Hình chưa khớp số liệu: ${problems.join('; ')}. Sửa tọa độ hoặc số đo rồi vẽ lại.`);
    const svg = specToSvg(spec);
    return { png: await svgToPng(svg), ratio: svg.h / svg.w };
  } catch (e) {
    if (e instanceof FigureError) throw e;
    if (e instanceof SpecError) throw new FigureError(e.message);
    if (signal?.aborted) throw e;
    throw new FigureError((e as Error)?.message || 'Không vẽ được hình.');
  }
}

export async function drawFigure(fig: Figure, signal?: AbortSignal): Promise<Figure> {
  const { png, ratio } = await renderFigure(fig.spec, signal);
  return { ...fig, png, ratio };
}

/** Vẽ hình cho các câu có mô tả nhưng chưa có ảnh; câu nào lỗi thì giữ mô tả để người dùng bấm vẽ lại */
export async function drawMissing(questions: Question[], signal?: AbortSignal): Promise<{ questions: Question[]; failed: number; lastError: string }> {
  let failed = 0;
  let lastError = '';
  const out: Question[] = [];
  for (const q of questions) {
    let next = q;
    for (const field of ['figure', 'scene'] as const) {
      const fig = next[field];
      if (!fig || fig.png || signal?.aborted) continue;
      try {
        next = { ...next, [field]: await drawFigure(fig, signal) };
      } catch (e) {
        failed++;
        lastError = (e as Error).message;
      }
    }
    out.push(next);
  }
  return { questions: out, failed, lastError };
}

/** Các điểm không khớp giữa hình và số liệu ghi trên hình (rỗng nếu ổn hoặc không phải hình hình học) */
export function figureProblems(specText: string): string[] {
  try {
    const spec = parseSpec(specText);
    return typeof spec.scene === 'string' ? [] : checkSpec(spec);
  } catch (e) {
    return [(e as Error).message];
  }
}
