/** Trợ lý AI gợi ý mốc thời gian bằng Gemini, gọi thẳng từ trình duyệt bằng khóa của giáo viên. */
import { VALID_TEXT_MODELS, extractCleanJson, getCachedModel, sanitizeModelName, setCachedModel } from '../../../utils/geminiAiService';
import { readApiKey } from '../../dung-chung/tao-de-kiem-tra/apiKey';
import { COLORS, LIMITS, MAX_ITEMS, cleanText, type ItemDraft } from './model';

export { API_KEY_STORAGE, readApiKey, saveApiKey } from '../../dung-chung/tao-de-kiem-tra/apiKey';

export class AiError extends Error {}

export interface AiSuggestion {
  title: string;
  items: ItemDraft[];
}

const TIMEOUT_MS = 30_000;
const NO_TOPIC = 'Hãy nhập tên bài học hoặc chủ đề trước khi bấm gợi ý.';
const NO_KEY = 'Chưa có Gemini API Key. Hãy nhập khoá ở ô bên trên rồi bấm Lưu khoá.';
const BAD_KEY = 'Khoá Gemini không hợp lệ. Hãy kiểm tra hoặc tạo khoá mới tại aistudio.google.com rồi nhập lại.';
const QUOTA = 'Khoá đã hết lượt gọi tạm thời. Hãy đợi khoảng 1 phút rồi thử lại.';
const BILLING = 'Tài khoản của khoá này đã hết hạn mức trả trước. Hãy kiểm tra mục Billing tại aistudio.google.com hoặc dùng khoá khác.';
const OVERLOAD = 'Máy chủ Google đang quá tải. Hãy đợi vài giây rồi thử lại.';
const NETWORK = 'Không kết nối được tới Gemini. Hãy kiểm tra mạng rồi thử lại.';
const TIMEOUT = 'AI trả lời quá lâu. Hãy thử lại hoặc nhập chủ đề ngắn gọn hơn.';
const CANCELLED = 'Đã huỷ yêu cầu.';
const NO_ITEMS = 'AI chưa trả về danh sách mốc dùng được. Hãy ghi chủ đề cụ thể hơn rồi thử lại.';

const INSTRUCTION = `Bạn là trợ lý của giáo viên Lịch sử và Địa lí Việt Nam. Hãy liệt kê các mốc thời gian cho chủ đề bên dưới.
Yêu cầu:
- Trả về JSON { "title", "items": [{ "time", "name", "description", "period" }] }, từ 5 đến 12 mốc, viết tiếng Việt có dấu.
- "time" đúng một trong 4 dạng: "938", "208 TCN", "02/09/1945", "1945–1954" (khoảng thời gian, vế có thể ghi TCN).
- "description" tối đa 120 ký tự. "period" là tên giai đoạn ngắn, để "" nếu không cần.
- Chỉ nêu sự kiện chắc chắn đúng; không chắc thì bỏ qua.`;

const STRING = { type: 'STRING' };
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: STRING,
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { time: STRING, name: STRING, description: STRING, period: STRING },
        required: ['time', 'name'],
      },
    },
  },
  required: ['title', 'items'],
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? cleanText(v, max) : '');

export function parseSuggestion(rawText: string): AiSuggestion {
  let data: unknown;
  try {
    data = extractCleanJson(rawText);
  } catch {
    throw new AiError(NO_ITEMS);
  }
  if (!isRecord(data) || !Array.isArray(data.items)) throw new AiError(NO_ITEMS);

  const items: ItemDraft[] = [];
  const periodColors = new Map<string, string>();
  for (const raw of data.items) {
    if (items.length >= MAX_ITEMS) break;
    if (!isRecord(raw)) continue;
    const time = text(raw.time, LIMITS.time);
    const name = text(raw.name, LIMITS.name);
    if (!time || !name) continue;
    const period = text(raw.period, LIMITS.period);
    let color = COLORS[items.length % COLORS.length].value;
    if (period) {
      color = periodColors.get(period) ?? COLORS[periodColors.size % COLORS.length].value;
      periodColors.set(period, color);
    }
    items.push({ time, name, description: text(raw.description, LIMITS.description), period, color });
  }
  if (items.length === 0) throw new AiError(NO_ITEMS);
  return { title: text(data.title, LIMITS.title), items };
}

/** Đổi phản hồi lỗi của Google thành thông báo cho giáo viên */
function errorMessage(status: number, body: string): string {
  // Không bắt chữ "billing" đơn lẻ: lỗi hết lượt thông thường cũng nhắc "plan and billing details"
  if (/credits? (are |is )?depleted|prepay|billing (account|is|has)|enable billing/i.test(body)) return BILLING;
  if (status === 401 || status === 403 || /API key not valid|API_KEY_INVALID/i.test(body)) return BAD_KEY;
  if (status === 429) return QUOTA;
  if (status === 500 || status === 503) return OVERLOAD;
  return `Gemini báo lỗi (mã ${status}). Hãy thử lại sau.`;
}

export async function suggestTimeline(topic: string, options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {}): Promise<AiSuggestion> {
  const cleanTopic = cleanText(topic, 300);
  if (!cleanTopic) throw new AiError(NO_TOPIC);
  const key = readApiKey().trim();
  if (!key) throw new AiError(NO_KEY);
  // Khóa có ký tự lạ làm fetch ném lỗi, dễ bị hiểu nhầm là mất mạng
  if (!/^[\x21-\x7e]+$/.test(key)) throw new AiError(BAD_KEY);
  const { signal } = options;
  if (signal?.aborted) throw new AiError(CANCELLED);

  const request = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  let useThinking = true;
  const send = async (model: string): Promise<{ response: Response; body: string }> => {
    const response = await request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${INSTRUCTION}\n\nChủ đề:\n"""\n${cleanTopic}\n"""` }] }],
        generationConfig: {
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          ...(useThinking ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
        },
      }),
      signal: controller.signal,
    });
    const body = await response.text();
    if (response.status === 400 && useThinking && /thinking/i.test(body)) {
      useThinking = false;
      return send(model);
    }
    return { response, body };
  };

  try {
    const first = sanitizeModelName(getCachedModel());
    const queue = [first, ...VALID_TEXT_MODELS.filter((m) => m !== first)];
    let model = queue[0];
    let result = await send(model);
    // Model không tồn tại (404) thì thử model dự phòng
    for (let i = 1; result.response.status === 404 && i < queue.length; i++) {
      model = queue[i];
      result = await send(model);
    }
    if (controller.signal.aborted) throw new AiError(timedOut ? TIMEOUT : CANCELLED);
    if (!result.response.ok) throw new AiError(errorMessage(result.response.status, result.body));

    let answer = '';
    try {
      const parts: { text?: unknown; thought?: boolean }[] = JSON.parse(result.body).candidates[0].content.parts;
      answer = parts.map((p) => (!p.thought && typeof p.text === 'string' ? p.text : '')).join('');
    } catch {
      throw new AiError(NO_ITEMS);
    }
    const suggestion = parseSuggestion(answer);
    setCachedModel(model);
    return suggestion;
  } catch (error) {
    if (signal?.aborted) throw new AiError(CANCELLED);
    if (timedOut) throw new AiError(TIMEOUT);
    if (error instanceof AiError) throw error;
    throw new AiError(NETWORK);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
