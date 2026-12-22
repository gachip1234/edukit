import { useCallback, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { themeStore } from './themeStore';
import type { ThemePreference, UiTemplateId } from './themeTemplates';

export type { ThemePreference, UiTemplateId } from './themeTemplates';

const ORDER: ThemePreference[] = ['light', 'dark', 'system'];

/** Đổi giao diện mượt bằng View Transitions API nếu trình duyệt hỗ trợ và không bật giảm chuyển động. */
function withTransition(change: () => void) {
  type Transition = Partial<Record<'ready' | 'finished' | 'updateCallbackDone', Promise<unknown>>>;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => Transition | undefined };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (doc.startViewTransition && !reduceMotion) {
    let vt: Transition | undefined;
    try {
      vt = doc.startViewTransition(() => flushSync(change));
    } catch {
      change();
      return;
    }
    // Bấm liên tiếp làm lần chuyển cảnh trước bị huỷ (AbortError): giao diện vẫn đổi, chỉ cần bắt để Console không báo lỗi
    for (const promise of [vt?.ready, vt?.finished, vt?.updateCallbackDone]) promise?.catch(() => {});
  } else {
    change();
  }
}

/**
 * Mẫu giao diện và chế độ Sáng / Tối / Tự động (theo hệ thống).
 * Trạng thái nằm trong themeStore nên mọi nơi gọi hook đều thấy cùng một giá trị.
 */
export function useTheme() {
  const { preference, isDark, template } = useSyncExternalStore(
    themeStore.subscribe,
    themeStore.getSnapshot,
    themeStore.getSnapshot,
  );

  // Giá trị hiện tại được đọc bên trong lần đổi, nên bấm liên tiếp vẫn đi đúng thứ tự
  const cycleTheme = useCallback(() => {
    withTransition(() => {
      const current = themeStore.getSnapshot().preference;
      themeStore.setPreference(ORDER[(ORDER.indexOf(current) + 1) % ORDER.length]);
    });
  }, []);

  const setPreference = useCallback((p: ThemePreference) => {
    withTransition(() => themeStore.setPreference(p));
  }, []);

  const toggleDark = useCallback(() => {
    withTransition(() => themeStore.setPreference(themeStore.getSnapshot().isDark ? 'light' : 'dark'));
  }, []);

  const setTemplate = useCallback((t: UiTemplateId) => {
    withTransition(() => themeStore.setTemplate(t));
  }, []);

  return { preference, isDark, cycleTheme, template, setPreference, toggleDark, setTemplate };
}
