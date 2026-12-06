/** Vẽ hình cho câu hỏi bằng máy chủ Manim (Google Cloud Run) và đưa ảnh PNG vào câu hỏi. */
import type { Figure, Question } from './model';

const DEFAULT_SERVER = 'https://edukit-server-324555765437.asia-southeast1.run.app';
const SERVER_KEY = 'edukit_server_url';

export const getServerUrl = () => {
  try {
    return (localStorage.getItem(SERVER_KEY) || DEFAULT_SERVER).replace(/\/+$/, '');
  } catch {
    return DEFAULT_SERVER;
  }
};

export const DEFAULT_FIGURE_WIDTH_CM = 8;

export const FIGURE_EXAMPLE = `{
  "points": {"A": [0, 3], "B": [-2, 0], "C": [4, 0], "H": [0, 0]},
  "polygons": [["A", "B", "C"]],
  "segments": [["A", "H", "dashed"]],
  "right_angles": [["A", "H", "B"]]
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

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new FigureError('Không đọc được ảnh nhận về.'));
    fr.readAsDataURL(blob);
  });

const imageRatio = (url: string) =>
  new Promise<number>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.75);
    img.onerror = () => resolve(0.75);
    img.src = url;
  });

/** Gửi mô tả hình lên máy chủ, nhận về ảnh PNG */
export async function renderFigure(specText: string, signal?: AbortSignal): Promise<{ png: string; ratio: number }> {
  const spec = parseSpec(specText);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 70000);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(`${getServerUrl()}/ve-hinh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ spec }), signal: ctrl.signal });
    if (!res.ok) {
      let detail = '';
      try {
        detail = ((await res.json()) as { detail?: string }).detail ?? '';
      } catch {
        /* bỏ qua */
      }
      throw new FigureError(res.status === 429 ? 'Vẽ quá nhiều hình trong một phút, đợi một chút rồi thử lại.' : `Máy chủ không vẽ được hình${detail ? `: ${detail}` : ` (mã ${res.status})`}.`);
    }
    const png = await toDataUrl(await res.blob());
    return { png, ratio: await imageRatio(png) };
  } catch (e) {
    if (e instanceof FigureError) throw e;
    if (signal?.aborted) throw e;
    throw new FigureError(ctrl.signal.aborted ? 'Máy chủ vẽ hình phản hồi quá lâu, thử lại sau.' : 'Không kết nối được máy chủ vẽ hình. Kiểm tra mạng rồi thử lại.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function drawFigure(fig: Figure, signal?: AbortSignal): Promise<Figure> {
  const { png, ratio } = await renderFigure(fig.spec, signal);
  return { ...fig, png, ratio };
}

/** Vẽ hình cho các câu có mô tả nhưng chưa có ảnh; câu nào lỗi thì giữ mô tả để người dùng bấm vẽ lại */
export async function drawMissing(questions: Question[], signal?: AbortSignal): Promise<{ questions: Question[]; failed: number }> {
  let failed = 0;
  const out: Question[] = [];
  for (const q of questions) {
    if (q.figure && !q.figure.png && !signal?.aborted) {
      try {
        out.push({ ...q, figure: await drawFigure(q.figure, signal) });
        continue;
      } catch {
        failed++;
      }
    }
    out.push(q);
  }
  return { questions: out, failed };
}
