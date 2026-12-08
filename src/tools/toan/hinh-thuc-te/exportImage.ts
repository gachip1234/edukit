import { downloadBlob } from '../hinh-khong-gian/exportImage';
import { type Doc, docToSvg } from './model';
import { sceneHref } from './scenes';

export const bgHref = (d: Doc) => (d.bg.kind === 'builtin' ? sceneHref(d.bg.id) : d.bg.src);

/** Ghép ảnh nền và mô hình thành PNG (cạnh dài tối đa 2400px) */
export function docToPng(d: Doc): Promise<Blob> {
  const k = Math.min(1, 2400 / Math.max(d.w, d.h));
  const W = Math.round(d.w * k), H = Math.round(d.h * k);
  const svg = docToSvg(d, bgHref(d));
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh PNG.'))), 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không dựng được ảnh xuất.'));
    };
    img.src = url;
  });
}

export const downloadPng = async (d: Doc) => downloadBlob(await docToPng(d), `hinh-thuc-te-${Date.now()}.png`);

export async function copyPng(d: Doc): Promise<'copied' | 'downloaded'> {
  const png = docToPng(d);
  if (navigator.clipboard && typeof window.ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      return 'copied';
    } catch (e) {
      console.warn('Không chép được ảnh, chuyển sang tải về', e);
    }
  }
  downloadBlob(await png, `hinh-thuc-te-${Date.now()}.png`);
  return 'downloaded';
}
