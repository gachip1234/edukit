import React, { useEffect, useId, useRef } from 'react';
import { Check, Monitor, Moon, Sun, X } from 'lucide-react';
import { UI_TEMPLATES, type ThemePreference, type UiTemplateId } from '../utils/themeTemplates';
import { useTheme } from '../utils/useTheme';

export interface ThemePickerProps {
  open: boolean;
  onClose: () => void;
}

const MODE_OPTIONS: ReadonlyArray<{
  id: ThemePreference;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'light', label: 'Sáng', Icon: Sun },
  { id: 'dark', label: 'Tối', Icon: Moon },
  { id: 'system', label: 'Theo hệ thống', Icon: Monitor },
];

const PREVIEW_RADIUS: Record<UiTemplateId, { card: string; pill: string }> = {
  'hoc-thuat': { card: '8px', pill: '999px' },
  'kinh-mo': { card: '10px', pill: '999px' },
  'giay-am': { card: '6px', pill: '4px' },
  'toi-gian': { card: '3px', pill: '2px' },
};

/** Bảng chọn chế độ Sáng/Tối/Theo hệ thống và 4 mẫu giao diện */
export const ThemePicker: React.FC<ThemePickerProps> = ({ open, onClose }) => {
  const { preference, isDark, template, setPreference, setTemplate } = useTheme();
  const titleId = useId();
  const modeLabelId = useId();
  const templateLabelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const radioRefs = useRef<Partial<Record<UiTemplateId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (open) {
      closeBtnRef.current?.focus();
    }
  }, [open]);

  const handlePanelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !panelRef.current) return;
    const focusables = panelRef.current.querySelectorAll<HTMLElement>(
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

  const handleRadioKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % UI_TEMPLATES.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + UI_TEMPLATES.length) % UI_TEMPLATES.length;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      const next = UI_TEMPLATES[nextIdx];
      setTemplate(next.id);
      radioRefs.current[next.id]?.focus();
    }
  };

  return (
    <>
      <div
        data-open={open}
        aria-hidden="true"
        onClick={onClose}
        className="ui-picker-backdrop fixed inset-0 z-40"
      />
      <div
        inert={!open}
        aria-hidden={!open}
        className="fixed inset-0 z-50 pointer-events-none flex items-end justify-center lg:items-start lg:justify-end lg:pt-[76px] lg:pr-6 lg:short:items-center lg:short:justify-center lg:short:p-2 short:items-center short:justify-center short:p-2"
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          data-open={open}
          onKeyDown={handlePanelKeyDown}
          className="ui-overlay-surface ui-picker-panel w-full max-w-lg lg:w-[420px] short:max-w-[560px] max-h-[calc(var(--app-h,100%)*0.85)] lg:max-h-[calc(var(--app-h,100%)-92px)] lg:short:max-h-[calc(var(--app-h,100%)-16px)] short:max-h-[calc(var(--app-h,100%)-16px)] overflow-y-auto rounded-t-[var(--ui-radius-card)] lg:rounded-[var(--ui-radius-card)] short:rounded-[var(--ui-radius-card)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:pb-5 short:p-4 flex flex-col gap-5 short:gap-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-lg font-bold text-(--ui-text)">
              Giao diện
            </h2>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="ui-btn-ghost min-w-11 min-h-11 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <section aria-labelledby={modeLabelId} className="flex flex-col gap-2.5">
            <h3 id={modeLabelId} className="text-xs font-semibold uppercase tracking-wide text-(--ui-text-muted)">
              Chế độ
            </h3>
            <div className="grid grid-cols-[1fr_1fr_1.6fr] gap-2">
              {MODE_OPTIONS.map(({ id, label, Icon }) => {
                const active = preference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPreference(id)}
                    className={`min-h-11 px-2 sm:px-2.5 py-2 ui-control border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-(--ui-accent-soft) text-(--ui-accent-text) border-(--ui-accent)'
                        : 'bg-(--ui-surface-2) text-(--ui-text) border-(--ui-border-strong) hover:border-(--ui-accent)'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">{label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-labelledby={templateLabelId} className="flex flex-col gap-2.5">
            <h3 id={templateLabelId} className="text-xs font-semibold uppercase tracking-wide text-(--ui-text-muted)">
              Mẫu giao diện
            </h3>
            <div role="radiogroup" aria-labelledby={templateLabelId} className="grid grid-cols-2 gap-3">
              {UI_TEMPLATES.map((meta, idx) => {
                const selected = template === meta.id;
                const p = meta.palette[isDark ? 'dark' : 'light'];
                const radii = PREVIEW_RADIUS[meta.id];
                return (
                  <button
                    key={meta.id}
                    ref={(el) => {
                      radioRefs.current[meta.id] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setTemplate(meta.id)}
                    onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                    className={`min-h-11 p-3 ui-control border text-left flex flex-col gap-2.5 cursor-pointer transition-colors ${
                      selected
                        ? 'bg-(--ui-accent-soft) border-(--ui-accent) ring-1 ring-(--ui-accent)'
                        : 'bg-(--ui-surface) border-(--ui-border-strong) hover:border-(--ui-accent)'
                    }`}
                  >
                    {/* Hình xem trước mini vẽ từ bảng màu thật của từng mẫu */}
                    <span
                      aria-hidden="true"
                      className="w-full h-14 p-1.5 flex gap-1.5 overflow-hidden"
                      style={{
                        background: p.bg,
                        border: `1px solid ${p.border}`,
                        borderRadius: radii.card,
                      }}
                    >
                      <span
                        className="w-5 h-full shrink-0 flex flex-col gap-1 p-1"
                        style={{
                          background: p.surface,
                          border: `1px solid ${p.border}`,
                          borderRadius: radii.card,
                        }}
                      >
                        <span className="w-full h-1.5" style={{ background: p.accent, borderRadius: radii.pill }} />
                        <span className="w-full h-1 opacity-70" style={{ background: p.text, borderRadius: radii.pill }} />
                        <span className="w-3/4 h-1 opacity-45" style={{ background: p.textMuted, borderRadius: radii.pill }} />
                      </span>
                      <span className="flex-1 flex flex-col gap-1.5 min-w-0">
                        <span
                          className="h-3.5 w-full px-1.5 flex items-center gap-1"
                          style={{
                            background: p.accent,
                            borderRadius: radii.card,
                          }}
                        >
                          <span className="w-6 h-1 opacity-90" style={{ background: p.onAccent, borderRadius: radii.pill }} />
                        </span>
                        <span
                          className="flex-1 w-full p-1.5 flex flex-col justify-center gap-1"
                          style={{
                            background: p.surface,
                            border: `1px solid ${p.border}`,
                            borderRadius: radii.card,
                          }}
                        >
                          <span className="w-4/5 h-1.5" style={{ background: p.text, borderRadius: radii.pill }} />
                          <span className="w-3/5 h-1" style={{ background: p.textMuted, borderRadius: radii.pill }} />
                        </span>
                      </span>
                    </span>

                    <span className="flex items-start justify-between gap-1.5">
                      <span className="flex flex-col gap-0.5 min-w-0">
                        <strong className="text-sm font-bold text-(--ui-text) leading-snug">{meta.name}</strong>
                        <span className="text-xs text-(--ui-text-muted) leading-snug">{meta.description}</span>
                      </span>
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="w-5 h-5 shrink-0 ui-pill bg-(--ui-accent) text-(--ui-on-accent) inline-flex items-center justify-center mt-0.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  );
};
