/** Tuỳ chọn nhỏ của khung giao diện. */
export const SIDEBAR_KEY = 'edukit_sidebar_collapsed';

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(v: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_KEY, v ? '1' : '0');
  } catch {
    /* localStorage có thể bị chặn */
  }
}
