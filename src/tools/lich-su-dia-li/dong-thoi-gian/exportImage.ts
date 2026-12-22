/** Xuất trục thời gian thành ảnh PNG nền trong suốt, cắt vừa khít. */
import { downloadBlob } from '../../toan/hinh-khong-gian/exportImage';
import { FONT_FAMILY, estimateMeasure, type Measure, type TimelineScene } from './layout';
import { sceneToSvg } from './svg';

const EMPTY_ERROR = 'Chưa có mốc nào để xuất ảnh. Hãy thêm ít nhất một mốc.';
const PNG_ERROR = 'Không tạo được ảnh PNG. Hãy bớt mốc hoặc mô tả rồi thử lại.';

/** Đo chữ bằng canvas; không có canvas thì ước lượng */
export function createCanvasMeasure(): Measure {
  if (typeof document === 'undefined') return estimateMeasure;
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return estimateMeasure;
  return (text, style) => {
    context.font = `${style.italic ? 'italic ' : ''}${style.bold ? 'bold ' : ''}${style.size}px ${FONT_FAMILY}`;
    return context.measureText(text).width;
  };
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Khung nhỏ nhất chứa mọi điểm ảnh có alpha > 0; null nếu trong suốt hết. Hàm thuần. */
export function alphaBounds(data: Uint8ClampedArray, width: number, height: number): Box | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      maxY = y;
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Giới hạn cạnh và diện tích để trình duyệt (nhất là iOS) tạo được canvas */
export function exportRatio(width: number, height: number): number {
  return Math.min(3, 6000 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)));
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(PNG_ERROR);
  return { canvas, context };
}

export function timelineToPng(scene: TimelineScene): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (scene.shapes.length === 0) return reject(new Error(EMPTY_ERROR));
    const fail = () => reject(new Error(PNG_ERROR));
    const { width, height } = sceneToSvg(scene, { padding: 32 });
    const ratio = exportRatio(width, height);
    const { svg } = sceneToSvg(scene, { padding: 32, scale: ratio });
    const image = new Image();
    image.onload = () => {
      try {
        const full = newCanvas(Math.floor(width * ratio), Math.floor(height * ratio));
        full.context.drawImage(image, 0, 0, full.canvas.width, full.canvas.height);
        const pixels = full.context.getImageData(0, 0, full.canvas.width, full.canvas.height);
        const box = alphaBounds(pixels.data, pixels.width, pixels.height);
        if (!box) return fail();
        const pad = Math.round(8 * ratio);
        const cropped = newCanvas(box.width + pad * 2, box.height + pad * 2);
        cropped.context.drawImage(full.canvas, pad - box.x, pad - box.y);
        cropped.canvas.toBlob((blob) => (blob ? resolve(blob) : fail()), 'image/png');
      } catch {
        fail();
      }
    };
    image.onerror = fail;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

export async function downloadPng(png: Promise<Blob>): Promise<void> {
  downloadBlob(await png, `dong-thoi-gian-${Date.now()}.png`);
}

/** Chép ảnh vào bộ nhớ tạm; trình duyệt không cho phép thì tải tệp về */
export async function copyPng(png: Promise<Blob>): Promise<'copied' | 'downloaded'> {
  if (navigator.clipboard && typeof window.ClipboardItem !== 'undefined') {
    try {
      // Đưa Promise vào ClipboardItem ngay để Safari giữ quyền từ thao tác bấm
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      return 'copied';
    } catch (error) {
      console.warn('Không chép được ảnh, chuyển sang tải về', error);
    }
  }
  await downloadPng(png);
  return 'downloaded';
}
