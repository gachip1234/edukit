/**
 * Lịch sử "Mở gần đây": tối đa 5 công cụ, chỉ lưu trên trình duyệt của giáo viên.
 * Dữ liệu đọc từ localStorage được xem là không đáng tin và luôn được lọc lại.
 */
import { TOOLS, type ToolId } from '../tools/registry';

export interface RecentToolEntry {
  id: ToolId;
  /** Thời điểm mở, tính bằng mili giây */
  openedAt: number;
}

export const RECENT_TOOLS_KEY = 'edukit_recent_tools';
export const MAX_RECENT_TOOLS = 5;
const MAX_RAW_LENGTH = 10_000;

const isToolId = (v: unknown): v is ToolId => TOOLS.some((t) => t.id === v);

export function parseRecentTools(raw: string | null): RecentToolEntry[] {
  if (!raw || raw.length > MAX_RAW_LENGTH) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  const latest = new Map<ToolId, number>();
  for (const item of data as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const { id, openedAt } = item as { id?: unknown; openedAt?: unknown };
    if (!isToolId(id) || typeof openedAt !== 'number' || !Number.isFinite(openedAt) || openedAt <= 0) continue;
    latest.set(id, Math.max(openedAt, latest.get(id) ?? 0));
  }
  return Array.from(latest, ([id, openedAt]) => ({ id, openedAt }))
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, MAX_RECENT_TOOLS);
}

const listeners = new Set<() => void>();
let cache: readonly RecentToolEntry[] = [];
let cachedRaw: string | null = null;

export function getRecentToolsSnapshot(): readonly RecentToolEntry[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(RECENT_TOOLS_KEY);
  } catch {
    return cache;
  }
  // Chỉ phân tích lại khi chuỗi đã lưu đổi, để tham chiếu trả về ổn định
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cache = parseRecentTools(raw);
  }
  return cache;
}

export function subscribeRecentTools(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === RECENT_TOOLS_KEY) cb();
  };
  const target = typeof window === 'undefined' ? null : window;
  target?.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    target?.removeEventListener('storage', onStorage);
  };
}

export function recordToolOpen(id: ToolId, now: number = Date.now()): void {
  if (!isToolId(id)) return;
  const openedAt = Number.isFinite(now) && now > 0 ? now : Date.now();
  cache = [{ id, openedAt }, ...getRecentToolsSnapshot().filter((e) => e.id !== id)].slice(0, MAX_RECENT_TOOLS);
  try {
    const raw = JSON.stringify(cache);
    localStorage.setItem(RECENT_TOOLS_KEY, raw);
    cachedRaw = raw;
  } catch {
    /* Không ghi được: danh sách vẫn giữ trong bộ nhớ */
  }
  for (const cb of [...listeners]) cb();
}
