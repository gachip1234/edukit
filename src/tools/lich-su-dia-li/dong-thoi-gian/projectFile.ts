/** Lưu và mở tệp trục thời gian (.json). Nội dung tệp là dữ liệu không đáng tin. */
import { downloadBlob } from '../../toan/hinh-khong-gian/exportImage';
import { COLORS, LIMITS, MAX_ITEMS, stripText, type TimelineDoc, type TimelineItem } from './model';

export const APP_ID = 'edukit-dong-thoi-gian';
export const FILE_VERSION = 1;
export const MAX_FILE_BYTES = 1_000_000;

const TOO_BIG = 'Tệp quá lớn. Hãy chọn đúng tệp .json đã lưu từ công cụ Dòng thời gian.';
const BROKEN = 'Tệp bị hỏng, không đọc được. Hãy chọn tệp khác hoặc lưu lại từ bản gốc.';
const NOT_OURS = 'Đây không phải tệp Dòng thời gian. Hãy chọn tệp .json đã lưu từ công cụ này.';
const TOO_NEW = 'Tệp được lưu bằng phiên bản mới hơn. Hãy tải lại trang để cập nhật rồi mở lại.';
const BAD_SHAPE = 'Tệp sai cấu trúc nên chưa mở được. Hãy chọn tệp khác.';
const TOO_MANY = 'Tệp có hơn 40 mốc nên chưa mở được. Hãy tách thành nhiều trục thời gian.';

const CUT_WARNING = 'Một số chữ quá dài đã được cắt bớt.';
const COLOR_WARNING = 'Một số màu không hợp lệ đã được đổi.';
const OPTION_WARNING = 'Một số tuỳ chọn hiển thị không hợp lệ đã được đặt lại.';

export function serializeProject(doc: TimelineDoc): string {
  return JSON.stringify({ app: APP_ID, version: FILE_VERSION, doc }, null, 2);
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && /^m\d+$/.test(v);

export function parseProject(content: string): { doc: TimelineDoc; warnings: string[] } {
  if (content.length > MAX_FILE_BYTES) throw new Error(TOO_BIG);
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\ufeff/, ''));
  } catch {
    throw new Error(BROKEN);
  }
  if (!isRecord(data) || data.app !== APP_ID || !isRecord(data.doc)) throw new Error(NOT_OURS);
  const { version } = data;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new Error(BAD_SHAPE);
  if (version > FILE_VERSION) throw new Error(TOO_NEW);
  const raw = data.doc;
  if (!Array.isArray(raw.items)) throw new Error(BAD_SHAPE);
  if (raw.items.length > MAX_ITEMS) throw new Error(TOO_MANY);

  const warnings = new Set<string>();
  /** Lọc và cắt chữ, không trim */
  const limited = (v: unknown, max: number) => {
    const chars = Array.from(typeof v === 'string' ? stripText(v) : '');
    if (chars.length > max) warnings.add(CUT_WARNING);
    return chars.slice(0, max).join('');
  };

  const records = raw.items.map((item: unknown) => {
    if (!isRecord(item) || typeof item.time !== 'string' || typeof item.name !== 'string') throw new Error(BAD_SHAPE);
    return item;
  });

  // Giữ trước các mã hợp lệ để mã cấp mới không đụng mã ở phía sau
  const reserved = new Set(records.map((r) => r.id).filter(isId));
  const used = new Set<string>();
  let counter = 1;
  const takeId = (id: unknown) => {
    if (isId(id) && !used.has(id)) {
      used.add(id);
      return id;
    }
    while (reserved.has(`m${counter}`) || used.has(`m${counter}`)) counter++;
    used.add(`m${counter}`);
    return `m${counter}`;
  };

  const items: TimelineItem[] = records.map((r, index) => {
    const time = limited(r.time, LIMITS.time).trim();
    const name = limited(r.name, LIMITS.name).trim();
    if (!time || !name) throw new Error(BAD_SHAPE);
    let color: string;
    if (typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color)) {
      color = r.color.toLowerCase();
    } else {
      color = COLORS[index % COLORS.length].value;
      warnings.add(COLOR_WARNING);
    }
    return {
      id: takeId(r.id),
      time,
      name,
      description: limited(r.description, LIMITS.description).trim(),
      period: limited(r.period, LIMITS.period).trim(),
      color,
    };
  });

  const option = <T extends string>(v: unknown, allowed: readonly T[]): T => {
    const found = allowed.find((a) => a === v);
    if (found) return found;
    warnings.add(OPTION_WARNING);
    return allowed[0];
  };

  const doc: TimelineDoc = {
    title: limited(raw.title, LIMITS.title),
    items,
    sortMode: option(raw.sortMode, ['auto', 'manual'] as const),
    orientation: option(raw.orientation, ['horizontal', 'vertical'] as const),
    spacing: option(raw.spacing, ['even', 'scale'] as const),
  };
  return { doc, warnings: [...warnings] };
}

export function saveProject(doc: TimelineDoc): void {
  downloadBlob(new Blob([serializeProject(doc)], { type: 'application/json' }), `dong-thoi-gian-${Date.now()}.json`);
}
