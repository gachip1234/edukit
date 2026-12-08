/** Tạo ảnh cảnh thực tế bằng Gemini (khóa API của người dùng, lưu trong trình duyệt). */
import { readApiKey } from '../../dung-chung/tao-de-kiem-tra/apiKey';

export const IMAGE_MODELS = ['gemini-3.1-flash-image', 'gemini-3.1-flash-lite-image', 'gemini-3-pro-image'];
const MODEL_KEY = 'edukit_gemini_image_model';

export class ImageAiError extends Error {}

const cachedModel = () => {
  try {
    const m = localStorage.getItem(MODEL_KEY);
    return m && IMAGE_MODELS.includes(m) ? m : null;
  } catch {
    return null;
  }
};

const loadSize = (src: string) =>
  new Promise<{ w: number; h: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new ImageAiError('Ảnh nhận về không mở được.'));
    img.src = src;
  });

/** Dựng câu lệnh: cảnh thật, không chữ, bố cục rõ để vẽ mô hình lên trên */
export const buildPrompt = (scene: string) =>
  `Tranh minh họa hoạt hình 2D phẳng (flat vector cartoon, phong cách phim hoạt hình giáo dục), nét viền đậm sắc nét, màu tươi sạch, độ phân giải cao, toàn cảnh rộng, bố cục thoáng, các vật thể chính nhìn rõ toàn bộ. ${scene.trim()} Dựng hình chính diện hoặc nhìn từ bên (không phối cảnh xiên, không nghiêng máy): đường nền và đường chân trời nằm ngang, song song với cạnh trên và cạnh dưới khung hình; các vật thẳng đứng (cây, cột, tường) vuông góc với mặt đất; mọi vật cùng đứng trên một đường nền. Tuyệt đối không có chữ, số, ký hiệu, logo, biển hiệu, bảng tên, nhãn, mũi tên hay đường kẻ trên ảnh.`;

export async function generateScene(scene: string, signal?: AbortSignal): Promise<{ src: string; w: number; h: number }> {
  const key = readApiKey().trim();
  if (!key) throw new ImageAiError('Chưa có khóa Gemini. Nhập khóa ở ô "Khóa API" rồi thử lại.');
  const order = [cachedModel(), ...IMAGE_MODELS].filter((m, i, a): m is string => !!m && a.indexOf(m) === i);
  let lastMsg = '';
  for (const model of order) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt(scene) }] }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '3:2' } },
        }),
        signal,
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new ImageAiError('Không kết nối được tới Gemini. Kiểm tra mạng rồi thử lại.');
    }
    if (res.status === 404) {
      lastMsg = `Mô hình ${model} chưa dùng được với khóa này.`;
      continue;
    }
    if (res.status === 400 || res.status === 403) {
      const body = await res.json().catch(() => ({}) as { error?: { message?: string } });
      const msg = (body as { error?: { message?: string } }).error?.message ?? '';
      if (/api key|API_KEY|permission/i.test(msg)) throw new ImageAiError('Khóa Gemini không hợp lệ hoặc chưa được phép dùng mô hình tạo ảnh.');
      if (/billing|quota|free tier/i.test(msg)) throw new ImageAiError('Khóa này chưa được dùng mô hình tạo ảnh (có thể cần bật thanh toán trên Google AI Studio).');
      lastMsg = msg || `Mô hình ${model} từ chối yêu cầu.`;
      continue;
    }
    if (res.status === 429) throw new ImageAiError('Gemini báo vượt hạn mức hoặc gọi quá nhanh. Đợi một lúc rồi thử lại.');
    if (!res.ok) {
      lastMsg = `Gemini trả lỗi (mã ${res.status}).`;
      continue;
    }
    const data = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[]; promptFeedback?: { blockReason?: string } };
    const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (!part?.inlineData?.data) {
      lastMsg = data.promptFeedback?.blockReason ? 'Gemini từ chối tạo ảnh với mô tả này. Hãy đổi cách mô tả.' : 'Gemini không trả về ảnh. Thử mô tả khác.';
      continue;
    }
    const src = `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
    try {
      localStorage.setItem(MODEL_KEY, model);
    } catch {
      /* bỏ qua */
    }
    return { src, ...(await loadSize(src)) };
  }
  throw new ImageAiError(lastMsg || 'Không tạo được ảnh.');
}

/** Đọc ảnh tải lên, thu nhỏ cạnh dài còn ≤ 1800px để nhẹ khi lưu và xuất */
export async function loadImageFile(file: File): Promise<{ src: string; w: number; h: number }> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new ImageAiError('Chỉ nhận ảnh PNG, JPG, WEBP hoặc GIF.');
  if (file.size > 15 * 1024 * 1024) throw new ImageAiError('Ảnh lớn quá 15 MB, hãy chọn ảnh nhỏ hơn.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new ImageAiError('Không mở được ảnh này.'));
      i.src = url;
    });
    const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return { src: c.toDataURL('image/jpeg', 0.9), w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}
