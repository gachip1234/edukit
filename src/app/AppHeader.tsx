import React from 'react';
import { Menu, Moon, Palette, Search, Sun, X } from 'lucide-react';
import { useTheme } from '../utils/useTheme';

export interface AppHeaderProps {
  title: string;
  query: string;
  onQueryChange: (value: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
  menuButtonRef: React.RefObject<HTMLButtonElement | null>;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  pickerButtonRef: React.RefObject<HTMLButtonElement | null>;
}

/** Thanh trên cùng của khung Dashboard */
export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  query,
  onQueryChange,
  searchInputRef,
  drawerOpen,
  onOpenDrawer,
  menuButtonRef,
  pickerOpen,
  onTogglePicker,
  pickerButtonRef,
}) => {
  const { isDark, toggleDark } = useTheme();

  return (
    <header className="ui-chrome shrink-0 border-b border-(--ui-border) px-4 lg:px-8 short:px-3 py-2 lg:py-0 short:py-0 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
      <div className="flex flex-wrap lg:flex-nowrap short:flex-nowrap items-center gap-x-2.5 gap-y-2 lg:h-[68px] lg:short:h-[52px] short:h-[52px]">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={onOpenDrawer}
          aria-label="Mở menu"
          aria-expanded={drawerOpen}
          className="ui-btn-outline inline-flex lg:hidden lg:short:inline-flex items-center justify-center min-w-11 min-h-11 shrink-0 cursor-pointer"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex-1 lg:flex-1 short:flex-initial min-w-0 short:max-w-[160px]">
          <span className="block truncate text-base lg:text-lg short:text-sm font-bold text-(--ui-text)">
            {title}
          </span>
        </div>

        <label className="ui-input-box order-last lg:order-none short:order-none w-full lg:w-[360px] lg:short:w-auto lg:short:flex-1 short:w-auto short:flex-1 min-w-0 min-h-11 px-3 flex items-center gap-2">
          <Search className="w-4 h-4 text-(--ui-text-muted) shrink-0" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            aria-label="Tìm công cụ"
            placeholder="Tìm công cụ…"
            className="flex-1 min-w-0 bg-transparent text-base text-(--ui-text) placeholder:text-(--ui-text-muted) outline-none select-text"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                searchInputRef.current?.focus();
              }}
              aria-label="Xoá tìm kiếm"
              className="ui-btn-ghost min-w-11 min-h-11 -mr-3 inline-flex items-center justify-center shrink-0 cursor-pointer text-(--ui-text-muted)"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden lg:inline-flex lg:short:hidden items-center justify-center min-w-6 h-6 px-1.5 text-xs font-semibold text-(--ui-text-muted) bg-(--ui-surface-2) border border-(--ui-border) ui-control shrink-0"
            >
              /
            </kbd>
          )}
        </label>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleDark}
            aria-label={isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
            className="ui-btn-outline min-w-11 min-h-11 inline-flex items-center justify-center cursor-pointer"
          >
            {isDark ? <Sun className="w-5 h-5" aria-hidden="true" /> : <Moon className="w-5 h-5" aria-hidden="true" />}
          </button>

          <button
            ref={pickerButtonRef}
            type="button"
            onClick={onTogglePicker}
            aria-label="Chọn giao diện"
            aria-expanded={pickerOpen}
            aria-haspopup="dialog"
            className="ui-btn-outline min-w-11 min-h-11 lg:px-3.5 lg:short:px-0 inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer"
          >
            <Palette className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline lg:short:hidden">Giao diện</span>
          </button>
        </div>
      </div>
    </header>
  );
};
