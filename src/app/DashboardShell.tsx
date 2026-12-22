import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Clock,
  Cpu,
  FlaskConical,
  Globe2,
  Home,
  Layers,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Shapes,
  Sigma,
  X,
} from 'lucide-react';
import { AppHeader } from './AppHeader';
import { ToolCard } from './HomePage';
import { ThemePicker } from './ThemePicker';
import { homeHref, subjectHref, toolHref, type Route } from './router';
import { SUBJECTS, TOOLS, type SubjectId } from '../tools/registry';
import { buildDashboardItems, searchDashboard } from '../utils/dashboardSearch';
import { getRecentToolsSnapshot, subscribeRecentTools } from '../utils/recentTools';
import { readSidebarCollapsed, writeSidebarCollapsed } from '../utils/uiPrefs';

export interface DashboardShellProps {
  route: Exclude<Route, { page: 'tool' }>;
  children: React.ReactNode;
}

const SUBJECT_ICONS: Record<SubjectId, React.ComponentType<{ className?: string }>> = {
  toan: Sigma,
  'khoa-hoc-tu-nhien': FlaskConical,
  'tin-hoc': Cpu,
  'lich-su-dia-li': Globe2,
  'dung-chung': Layers,
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, select, math-field, [contenteditable]'));
}

function isDesktopLayout(): boolean {
  return (
    window.matchMedia('(min-width: 1024px)').matches &&
    !window.matchMedia('(max-height: 500px) and (orientation: landscape)').matches
  );
}

const VIDEO_ENABLED = Boolean(import.meta.env.DEV || import.meta.env.VITE_VIDEO_API);

/** Khung Dashboard dùng chung cho Trang chủ và Trang môn học */
export const DashboardShell: React.FC<DashboardShellProps> = ({ route, children }) => {
  const allItems = useMemo(() => buildDashboardItems({ videoEnabled: VIDEO_ENABLED }), []);
  const recentEntries = useSyncExternalStore(subscribeRecentTools, getRecentToolsSnapshot);

  const [collapsed, setCollapsed] = useState<boolean>(() => readSidebarCollapsed());
  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const routeKey = route.page === 'home' ? 'home' : route.subject;
  const [prevRouteKey, setPrevRouteKey] = useState(routeKey);
  if (prevRouteKey !== routeKey) {
    setPrevRouteKey(routeKey);
    setDrawerOpen(false);
    setPickerOpen(false);
    setQuery('');
  }

  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const headerPickerButtonRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const drawerCloseBtnRef = useRef<HTMLButtonElement>(null);
  const mainScrollRef = useRef<HTMLElement>(null);
  const pickerTriggerRef = useRef<HTMLElement | null>(null);

  const pageTitle =
    route.page === 'home'
      ? 'Trang chủ'
      : SUBJECTS.find((s) => s.id === route.subject)?.name ?? 'Trang chủ';

  const countsBySubject = useMemo(() => {
    const map: Record<SubjectId, number> = {
      toan: 0,
      'khoa-hoc-tu-nhien': 0,
      'tin-hoc': 0,
      'lich-su-dia-li': 0,
      'dung-chung': 0,
    };
    for (const item of allItems) {
      map[item.subjectId] += 1;
    }
    return map;
  }, [allItems]);

  const recentTools = useMemo(
    () =>
      recentEntries
        .map((entry) => TOOLS.find((t) => t.id === entry.id))
        .filter((t): t is (typeof TOOLS)[number] => Boolean(t)),
    [recentEntries],
  );

  const trimmedQuery = query.trim();
  const searchResults = useMemo(
    () => (trimmedQuery ? searchDashboard(allItems, trimmedQuery) : []),
    [allItems, trimmedQuery],
  );

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      writeSidebarCollapsed(next);
      return next;
    });
  }, []);

  const closeDrawer = useCallback((restoreFocus: boolean) => {
    setDrawerOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => menuButtonRef.current?.focus());
    }
  }, []);

  const openPickerFrom = useCallback((trigger: HTMLElement | null) => {
    pickerTriggerRef.current = trigger;
    setDrawerOpen(false);
    setPickerOpen(true);
  }, []);

  const closePicker = useCallback((restoreFocus: boolean) => {
    setPickerOpen(false);
    if (restoreFocus) {
      const target = pickerTriggerRef.current ?? headerPickerButtonRef.current;
      requestAnimationFrame(() => target?.focus());
    }
  }, []);

  const togglePickerFromHeader = useCallback(() => {
    setPickerOpen((prev) => {
      if (prev) {
        const target = pickerTriggerRef.current ?? headerPickerButtonRef.current;
        requestAnimationFrame(() => target?.focus());
        return false;
      }
      pickerTriggerRef.current = headerPickerButtonRef.current;
      setDrawerOpen(false);
      return true;
    });
  }, []);

  // Đổi trang: cuộn vùng nội dung về đầu
  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [routeKey]);

  // Đưa tiêu điểm vào ngăn kéo khi mở trên màn hình nhỏ
  useEffect(() => {
    if (drawerOpen) {
      drawerCloseBtnRef.current?.focus();
    }
  }, [drawerOpen]);

  // Tự đóng ngăn kéo khi mở rộng cửa sổ sang bố cục máy tính
  useEffect(() => {
    const onResize = () => {
      if (isDesktopLayout()) setDrawerOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Phím tắt toàn khung: / hoặc Ctrl+K (⌘K) để tìm, Esc để đóng/xoá
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return;

      const isSlash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
      const isCmdK = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k';

      if (isSlash || isCmdK) {
        if (isEditableElement(e.target)) return;
        e.preventDefault();
        const hadOverlay = drawerOpen || pickerOpen;
        setDrawerOpen(false);
        setPickerOpen(false);
        const focusSearch = () => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        };
        if (hadOverlay) {
          requestAnimationFrame(focusSearch);
        } else {
          focusSearch();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (pickerOpen) {
          e.preventDefault();
          closePicker(true);
          return;
        }
        if (query.length > 0) {
          e.preventDefault();
          setQuery('');
          return;
        }
        if (document.activeElement === searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current?.blur();
          return;
        }
        if (drawerOpen) {
          e.preventDefault();
          closeDrawer(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, pickerOpen, query, closeDrawer, closePicker]);

  const handleDrawerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !drawerPanelRef.current) return;
    const focusables = drawerPanelRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  /** Nội dung thanh bên dùng chung cho desktop sidebar và mobile drawer */
  const renderNavContent = (mode: 'sidebar' | 'drawer') => {
    const isCollapsed = mode === 'sidebar' && collapsed;
    const handleNavClick = () => {
      setQuery('');
      if (mode === 'drawer') setDrawerOpen(false);
    };

    return (
      <>
        <div className="h-[68px] short:h-[52px] shrink-0 px-3.5 border-b border-(--ui-border) flex items-center justify-between gap-2">
          <a
            href={homeHref}
            onClick={handleNavClick}
            aria-label={isCollapsed ? 'EduKit – Trang chủ' : undefined}
            title={isCollapsed ? 'EduKit' : undefined}
            className={`min-h-11 inline-flex items-center gap-2.5 text-lg font-bold text-(--ui-text) min-w-0 ${
              isCollapsed ? 'w-full justify-center' : ''
            }`}
          >
            <span className="w-9 h-9 ui-control bg-(--ui-accent) text-(--ui-on-accent) inline-flex items-center justify-center shrink-0">
              <Shapes className="w-5 h-5" aria-hidden="true" />
            </span>
            {!isCollapsed && <span className="truncate">EduKit</span>}
          </a>

          {mode === 'drawer' && (
            <button
              ref={drawerCloseBtnRef}
              type="button"
              onClick={() => closeDrawer(true)}
              aria-label="Đóng menu"
              className="ui-btn-ghost min-w-11 min-h-11 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav
          aria-label={mode === 'drawer' ? 'Điều hướng chính (di động)' : 'Điều hướng chính'}
          className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1">
            <a
              href={homeHref}
              onClick={handleNavClick}
              aria-current={route.page === 'home' ? 'page' : undefined}
              aria-label={isCollapsed ? 'Trang chủ' : undefined}
              title={isCollapsed ? 'Trang chủ' : undefined}
              className={`min-h-11 px-3 ui-control flex items-center gap-3 text-sm transition-colors ${
                isCollapsed ? 'justify-center px-0' : ''
              } ${
                route.page === 'home'
                  ? 'bg-(--ui-accent-soft) text-(--ui-accent-text) font-semibold'
                  : 'text-(--ui-text) font-medium hover:bg-(--ui-surface-2)'
              }`}
            >
              <Home className="w-5 h-5 shrink-0" aria-hidden="true" />
              {!isCollapsed && <span className="truncate">Trang chủ</span>}
            </a>
          </div>

          <div className="flex flex-col gap-1">
            {!isCollapsed && (
              <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-(--ui-text-muted)">
                Môn học
              </div>
            )}
            {SUBJECTS.map((subject) => {
              const Icon = SUBJECT_ICONS[subject.id];
              const count = countsBySubject[subject.id];
              const isActive = route.page === 'subject' && route.subject === subject.id;

              if (count > 0) {
                return (
                  <a
                    key={subject.id}
                    href={subjectHref(subject.id)}
                    onClick={handleNavClick}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={isCollapsed ? `${subject.name} (${count} công cụ)` : undefined}
                    title={isCollapsed ? `${subject.name} (${count})` : undefined}
                    className={`min-h-11 px-3 ui-control flex items-center gap-3 text-sm transition-colors ${
                      isCollapsed ? 'justify-center px-0' : ''
                    } ${
                      isActive
                        ? 'bg-(--ui-accent-soft) text-(--ui-accent-text) font-semibold'
                        : 'text-(--ui-text) font-medium hover:bg-(--ui-surface-2)'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                    {!isCollapsed && (
                      <>
                        <span className="flex-1 truncate">{subject.name}</span>
                        <span className="text-xs font-semibold px-2 py-0.5 ui-pill bg-(--ui-surface-2) text-(--ui-text-muted) tabular-nums shrink-0">
                          {count}
                        </span>
                      </>
                    )}
                  </a>
                );
              }

              return (
                <div
                  key={subject.id}
                  aria-disabled="true"
                  title={isCollapsed ? `${subject.name} – Sắp có` : undefined}
                  className={`min-h-11 px-3 ui-control flex items-center gap-3 text-sm text-(--ui-text-muted) opacity-75 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {!isCollapsed && (
                    <>
                      <span className="flex-1 truncate">{subject.name}</span>
                      <span className="text-xs font-medium shrink-0">Sắp có</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {!isCollapsed && (
            <div className="flex flex-col gap-1">
              <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-(--ui-text-muted) flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Mở gần đây</span>
              </div>
              {recentTools.length === 0 ? (
                <p className="px-3 py-1.5 text-xs text-(--ui-text-muted) leading-relaxed">
                  Công cụ vừa mở sẽ hiện ở đây.
                </p>
              ) : (
                recentTools.map((tool) => (
                  <a
                    key={tool.id}
                    href={toolHref(tool.id)}
                    onClick={handleNavClick}
                    className="min-h-11 px-3 ui-control flex items-center text-sm font-medium text-(--ui-text) hover:bg-(--ui-surface-2) transition-colors"
                  >
                    <span className="truncate">{tool.name}</span>
                  </a>
                ))
              )}
            </div>
          )}
        </nav>

        <div className="shrink-0 border-t border-(--ui-border) p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-1.5">
          <button
            type="button"
            onClick={(e) =>
              openPickerFrom(mode === 'drawer' ? headerPickerButtonRef.current : e.currentTarget)
            }
            aria-label="Chọn giao diện"
            aria-expanded={pickerOpen}
            aria-haspopup="dialog"
            title={isCollapsed ? 'Giao diện' : undefined}
            className={`ui-btn-ghost min-h-11 px-3 flex items-center gap-3 text-sm font-semibold cursor-pointer ${
              isCollapsed ? 'justify-center px-0' : ''
            }`}
          >
            <Palette className="w-5 h-5 shrink-0" aria-hidden="true" />
            {!isCollapsed && <span>Giao diện</span>}
          </button>

          {mode === 'sidebar' && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              className={`ui-btn-ghost min-h-11 px-3 flex items-center gap-3 text-sm font-medium text-(--ui-text-muted) cursor-pointer ${
                isCollapsed ? 'justify-center px-0' : ''
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-5 h-5 shrink-0" aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Thu gọn</span>
                </>
              )}
            </button>
          )}
        </div>
      </>
    );
  };

  const overlayOpen = drawerOpen || pickerOpen;

  return (
    <div className="ui-shell flex">
      {/* Khung chính: bị đặt inert khi drawer hoặc bảng chọn giao diện đang mở */}
      <div inert={overlayOpen} className="flex flex-1 min-w-0 h-full overflow-hidden">
        <aside
          aria-label="Thanh bên"
          className={`ui-chrome ui-sidebar hidden lg:flex lg:short:hidden flex-col shrink-0 border-r border-(--ui-border) overflow-hidden ${
            collapsed ? 'w-[76px]' : 'w-[264px]'
          }`}
        >
          {renderNavContent('sidebar')}
        </aside>

        <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
          <AppHeader
            title={pageTitle}
            query={query}
            onQueryChange={setQuery}
            searchInputRef={searchInputRef}
            drawerOpen={drawerOpen}
            onOpenDrawer={() => {
              setPickerOpen(false);
              setDrawerOpen(true);
            }}
            menuButtonRef={menuButtonRef}
            pickerOpen={pickerOpen}
            onTogglePicker={togglePickerFromHeader}
            pickerButtonRef={headerPickerButtonRef}
          />

          <main key={routeKey} ref={mainScrollRef} className="flex-1 min-w-0 overflow-y-auto">
            <div className="max-w-[1120px] mx-auto px-4 lg:px-8 py-4 lg:py-8 short:py-3 pb-[max(2rem,env(safe-area-inset-bottom))] flex flex-col gap-7 short:gap-4">
              {trimmedQuery ? (
                <section aria-live="polite" className="ui-enter flex flex-col gap-4">
                  <h1 className="text-xl font-bold text-(--ui-text)">
                    Kết quả tìm kiếm ({searchResults.length})
                  </h1>
                  {searchResults.length === 0 ? (
                    <div className="ui-card p-6 flex flex-col items-start gap-3">
                      <p className="text-sm text-(--ui-text-muted) leading-relaxed">
                        Chưa có công cụ phù hợp với “{trimmedQuery}”. Thầy/cô thử từ ngắn hơn, ví dụ “hình” hoặc “đề”.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          searchInputRef.current?.focus();
                        }}
                        className="ui-btn-outline min-h-11 px-4 text-sm font-semibold cursor-pointer"
                      >
                        Xoá tìm kiếm
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))]">
                      {searchResults.map((item, idx) => (
                        <ToolCard key={item.key} item={item} index={idx} />
                      ))}
                    </div>
                  )}
                </section>
              ) : (
                children
              )}
            </div>
          </main>
        </div>
      </div>

      {/* Ngăn kéo di động và lớp mờ (con trực tiếp của .ui-shell) */}
      <div
        data-open={drawerOpen}
        aria-hidden="true"
        onClick={() => closeDrawer(true)}
        className="ui-backdrop fixed inset-0 z-40"
      />
      <div
        ref={drawerPanelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu điều hướng"
        data-open={drawerOpen}
        inert={!drawerOpen}
        aria-hidden={!drawerOpen}
        onKeyDown={handleDrawerKeyDown}
        className="ui-overlay-surface ui-drawer fixed inset-y-0 left-0 z-50 w-[min(304px,86vw)] border-r border-(--ui-border) flex flex-col overflow-hidden pl-[env(safe-area-inset-left)]"
      >
        {renderNavContent('drawer')}
      </div>

      {/* Bảng chọn giao diện (con trực tiếp của .ui-shell) */}
      <ThemePicker open={pickerOpen} onClose={() => closePicker(true)} />
    </div>
  );
};
