/**
 * Gọi Gemini trực tiếp từ trình duyệt bằng khóa của chính người dùng
 * (lưu ở localStorage, dùng chung với các công cụ AI khác của EduKit).
 * Không có khóa nào nằm trong mã nguồn.
 */
import { readApiKey } from '../../dung-chung/tao-de-kiem-tra/apiKey';
import { VALID_TEXT_MODELS, getCachedModel, setCachedModel } from '../../../utils/geminiAiService';
import { teacherPrompt, type Grade } from './prompt';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
export const TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview'];
export const VOICE = 'Vindemiatrix';
const STYLE = 'giọng cô giáo trẻ miền Bắc, ngọt ngào, truyền cảm, ấm áp, nói chậm rãi và rõ ràng cho học sinh';

export class MaiLinhError extends Error {}

export interface Turn {
  role: 'user' | 'model';
  text: string;
}

const needKey = () => {
  const key = readApiKey().trim();
  if (!key) throw new MaiLinhError('Cần khóa Gemini để cô trả lời. Bấm nút chìa khóa ở góc trên để nhập khóa.');
  return key;
};

async function failText(res: Response, model: string): Promise<MaiLinhError> {
  if (res.status === 429) return new MaiLinhError('Khóa Gemini đang chạm giới hạn lượt gọi. Đợi khoảng một phút rồi hỏi lại nhé.');
  if (res.status === 503) return new MaiLinhError('Máy chủ Google đang quá tải. Đợi vài giây rồi hỏi lại nhé.');
  const err = await res.json().catch(() => ({}));
  const msg: string = err?.error?.message || `HTTP ${res.status}`;
  if (res.status === 401 || res.status === 403 || /api key|permission|unauth/i.test(msg)) return new MaiLinhError('Khóa Gemini không hợp lệ hoặc chưa được cấp quyền. Kiểm tra lại khóa.');
  return new MaiLinhError(`Google báo lỗi (${model}): ${msg}`);
}

/** Hỏi cô Mai Linh, nhận chữ dần dần (onText nhận toàn bộ chữ đã có). */
export async function streamAnswer(grade: Grade, question: string, history: Turn[], onText: (text: string) => void, signal?: AbortSignal): Promise<string> {
  const key = needKey();
  const preferred = getCachedModel();
  const queue = [preferred, ...VALID_TEXT_MODELS.filter((m) => m !== preferred)];
  const contents = [...history, { role: 'user' as const, text: question }].map((t) => ({ role: t.role, parts: [{ text: t.text }] }));
  for (let i = 0; i < queue.length; i++) {
    const model = queue[i];
    const res = await fetch(`${BASE}/models/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: teacherPrompt(grade) }] },
        contents,
        generationConfig: { maxOutputTokens: 1500, temperature: 0.3, thinkingConfig: { thinkingLevel: 'low' } },
        safetySettings: ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT'].map((category) => ({ category, threshold: 'BLOCK_LOW_AND_ABOVE' })),
      }),
      signal,
    });
    if ((res.status === 404 || res.status === 400) && i < queue.length - 1) continue;
    if (!res.ok || !res.body) throw await failText(res, model);
    setCachedModel(model);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let acc = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        try {
          const j = JSON.parse(line.slice(5));
          const parts: { text?: string; thought?: boolean }[] = j?.candidates?.[0]?.content?.parts ?? [];
          const piece = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
          if (piece) {
            acc += piece;
            onText(acc);
          }
        } catch {
          /* dòng chưa đủ, bỏ qua */
        }
      }
    }
    if (!acc) throw new MaiLinhError('Cô chưa nghĩ ra câu trả lời. Em hỏi lại theo cách khác nhé.');
    return acc;
  }
  throw new MaiLinhError('Không có mô hình Gemini nào dùng được với khóa này.');
}

/* ---------- Giọng Gemini ---------- */

const b64ToBytes = (b64: string) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** Bọc PCM 16-bit mono thành WAV để trình duyệt giải mã được. */
export function pcmToWav(pcm: Uint8Array, rate = 24000): ArrayBuffer {
  const buf = new ArrayBuffer(44 + pcm.length);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, pcm.length, true);
  new Uint8Array(buf, 44).set(pcm);
  return buf;
}

const toAudio = (b64: string, mime = '') => {
  const bytes = b64ToBytes(b64);
  const isWav = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  if (isWav) return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const rate = Number(/rate=(\d+)/.exec(mime)?.[1]) || 24000;
  return pcmToWav(bytes, rate);
};

/** Tìm phần âm thanh base64 trong câu trả lời, theo cả cách Interactions lẫn generateContent. */
function findAudio(j: unknown): { data: string; mime: string } | null {
  const seen: unknown[] = [j];
  while (seen.length) {
    const o = seen.pop();
    if (!o || typeof o !== 'object') continue;
    const r = o as Record<string, unknown>;
    const mime = String(r.mimeType ?? r.mime_type ?? '');
    if (typeof r.data === 'string' && r.data.length > 200 && (/audio/i.test(mime) || r.type === 'audio' || !mime)) return { data: r.data, mime };
    for (const v of Object.values(r)) if (v && typeof v === 'object') seen.push(v);
  }
  return null;
}

let ttsModel = 0;
let ttsShape: 'interactions' | 'generate' = 'interactions';

/** Đọc một câu bằng giọng Gemini, trả về tệp WAV. */
export async function geminiTts(text: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const key = needKey();
  for (let attempt = 0; attempt < TTS_MODELS.length * 2; attempt++) {
    const model = TTS_MODELS[ttsModel];
    const res =
      ttsShape === 'interactions'
        ? await fetch(`${BASE}/interactions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              model,
              input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }],
              response_format: { type: 'audio', mime_type: 'audio/wav', sample_rate: 24000 },
              generation_config: { speech_config: [{ voice: VOICE }] },
            }),
            signal,
          })
        : await fetch(`${BASE}/models/${model}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: `Đọc bằng ${STYLE}: ${text}` }] }],
              generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
            }),
            signal,
          });
    if (res.status === 404 || res.status === 400) {
      // Thử cách gọi cũ, rồi mô hình giọng kế tiếp
      if (ttsShape === 'interactions') ttsShape = 'generate';
      else {
        ttsShape = 'interactions';
        ttsModel = (ttsModel + 1) % TTS_MODELS.length;
      }
      continue;
    }
    if (!res.ok) throw await failText(res, model);
    const audio = findAudio(await res.json());
    if (!audio) throw new MaiLinhError('Gemini không trả về âm thanh.');
    return toAudio(audio.data, audio.mime);
  }
  throw new MaiLinhError('Khóa này chưa dùng được mô hình giọng nói của Gemini.');
}
