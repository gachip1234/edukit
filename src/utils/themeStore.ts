/**
 * Kho giao diện dùng chung: đọc/ghi lựa chọn, gắn lên <html>, theo dõi hệ thống và tab khác.
 * Mọi nơi gọi useTheme() cùng đọc một kho này nên không ghi đè lẫn nhau.
 */
import {
  THEME_STORAGE_KEY,
  TEMPLATE_STORAGE_KEY,
  UI_TEMPLATES,
  normalizeTemplateId,
  normalizeThemePreference,
  resolveIsDark,
  type ThemePreference,
  type UiTemplateId,
} from './themeTemplates';

export interface ThemeSnapshot {
  preference: ThemePreference;
  template: UiTemplateId;
  isDark: boolean;
}

export interface ThemeEnv {
  storage(): Pick<Storage, 'getItem' | 'setItem'> | null;
  root(): {
    classList: { toggle(name: string, force?: boolean): unknown };
    setAttribute(name: string, value: string): void;
  } | null;
  /** (prefers-color-scheme: dark) */
  media(): { matches: boolean; addEventListener(type: 'change', cb: () => void): void } | null;
  /** Sự kiện 'storage' từ tab khác */
  onStorage(cb: (key: string | null) => void): void;
  /** Đặt content cho mọi meta[name=theme-color] */
  setThemeColor(color: string): void;
}

export interface ThemeStore {
  getSnapshot(): ThemeSnapshot;
  subscribe(cb: () => void): () => void;
  setPreference(p: ThemePreference): void;
  setTemplate(t: UiTemplateId): void;
}

export function createThemeStore(env: ThemeEnv): ThemeStore {
  const listeners = new Set<() => void>();
  let media: ReturnType<ThemeEnv['media']> = null;
  let snapshot: ThemeSnapshot | null = null;

  /** Trả về undefined khi không đọc được, để giữ nguyên giá trị đang có trong bộ nhớ. */
  const read = (key: string): string | null | undefined => {
    try {
      return env.storage()?.getItem(key);
    } catch {
      return undefined;
    }
  };

  const write = (key: string, value: string) => {
    try {
      env.storage()?.setItem(key, value);
    } catch {
      /* localStorage bị chặn hoặc đầy: lựa chọn vẫn giữ trong bộ nhớ */
    }
  };

  const makeSnapshot = (preference: ThemePreference, template: UiTemplateId): ThemeSnapshot => ({
    preference,
    template,
    isDark: resolveIsDark(preference, media?.matches ?? false),
  });

  const apply = ({ template, isDark }: ThemeSnapshot) => {
    const root = env.root();
    root?.classList.toggle('dark', isDark);
    root?.setAttribute('data-template', template);
    const meta = UI_TEMPLATES.find((t) => t.id === template)!;
    env.setThemeColor(meta.palette[isDark ? 'dark' : 'light'].bg);
  };

  /** Áp dụng rồi mới báo người nghe; không đổi gì thì giữ nguyên tham chiếu snapshot. */
  const update = (preference: ThemePreference, template: UiTemplateId) => {
    const next = makeSnapshot(preference, template);
    const prev = snapshot!;
    if (next.preference === prev.preference && next.template === prev.template && next.isDark === prev.isDark) return;
    snapshot = next;
    apply(next);
    for (const cb of [...listeners]) cb();
  };

  const reload = () => {
    const current = snapshot!;
    const theme = read(THEME_STORAGE_KEY);
    const template = read(TEMPLATE_STORAGE_KEY);
    update(
      theme === undefined ? current.preference : normalizeThemePreference(theme),
      template === undefined ? current.template : normalizeTemplateId(template),
    );
  };

  const init = (): ThemeSnapshot => {
    if (snapshot) return snapshot;
    media = env.media();
    snapshot = makeSnapshot(
      normalizeThemePreference(read(THEME_STORAGE_KEY)),
      normalizeTemplateId(read(TEMPLATE_STORAGE_KEY)),
    );
    apply(snapshot);
    // Kho là singleton nên hai listener này tồn tại suốt phiên, không cần gỡ
    media?.addEventListener('change', () => update(snapshot!.preference, snapshot!.template));
    env.onStorage((key) => {
      if (key === null || key === THEME_STORAGE_KEY || key === TEMPLATE_STORAGE_KEY) reload();
    });
    return snapshot;
  };

  return {
    getSnapshot: init,
    subscribe(cb) {
      init();
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    setPreference(p) {
      const { template } = init();
      const preference = normalizeThemePreference(p);
      write(THEME_STORAGE_KEY, preference);
      update(preference, template);
    },
    setTemplate(t) {
      const { preference } = init();
      const template = normalizeTemplateId(t);
      write(TEMPLATE_STORAGE_KEY, template);
      update(preference, template);
    },
  };
}

/** Môi trường trình duyệt thật; chỉ đụng window/document khi hàm được gọi. */
const browserEnv: ThemeEnv = {
  storage() {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  },
  root: () => (typeof document === 'undefined' ? null : document.documentElement),
  media: () =>
    typeof window === 'undefined' ? null : (window.matchMedia?.('(prefers-color-scheme: dark)') ?? null),
  onStorage(cb) {
    if (typeof window !== 'undefined') window.addEventListener('storage', (e) => cb(e.key));
  },
  setThemeColor(color) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
  },
};

export const themeStore: ThemeStore = createThemeStore(browserEnv);
