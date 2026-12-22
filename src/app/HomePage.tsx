import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { ArrowRight, Clapperboard } from 'lucide-react';
import heroArt from './art/hero.svg';
import { ToolThumb } from './ToolThumb';
import { subjectHref, toolHref } from './router';
import { SUBJECTS, TOOLS } from '../tools/registry';
import {
  buildDashboardItems,
  getDashboardStats,
  getGreeting,
  searchDashboard,
  type DashboardItem,
  type SubjectFilter,
} from '../utils/dashboardSearch';
import { getRecentToolsSnapshot, subscribeRecentTools } from '../utils/recentTools';

const VIDEO_ENABLED = Boolean(import.meta.env.DEV || import.meta.env.VITE_VIDEO_API);

const staggerStyle = (index: number): React.CSSProperties =>
  ({ '--i': Math.min(index, 8) }) as React.CSSProperties;

/** Thẻ công cụ dùng chung cho Trang chủ và kết quả tìm kiếm */
export const ToolCard: React.FC<{ item: DashboardItem; index?: number }> = ({ item, index = 0 }) => (
  <a
    href={item.href}
    style={staggerStyle(index)}
    className="ui-card ui-card-interactive ui-enter p-5 flex flex-col gap-3.5 min-w-0 group"
  >
    <div className="h-32 ui-control bg-(--ui-accent-soft) text-(--ui-accent-text) flex items-center justify-center p-3 overflow-hidden">
      {item.kind === 'tool' ? (
        <ToolThumb id={item.toolId} className="w-40 h-24" />
      ) : (
        <Clapperboard className="w-12 h-12" aria-hidden="true" />
      )}
    </div>

    <div className="flex items-center flex-wrap gap-1.5">
      <span className="text-xs font-semibold px-2.5 py-0.5 ui-pill bg-(--ui-surface-2) text-(--ui-text-muted)">
        {item.subjectName}
      </span>
      {item.isNew && (
        <span className="text-xs font-semibold px-2.5 py-0.5 ui-pill bg-(--ui-accent-soft) text-(--ui-accent-text)">
          Mới
        </span>
      )}
    </div>

    <div className="flex-1 flex flex-col gap-1 min-w-0">
      <strong className="text-base font-bold text-(--ui-text) leading-snug">{item.name}</strong>
      <p className="text-sm text-(--ui-text-muted) leading-relaxed">{item.summary}</p>
    </div>

    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-(--ui-accent-text) pt-1">
      Mở công cụ
      <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </span>
  </a>
);

/** Nội dung Trang chủ dạng Dashboard (đặt bên trong DashboardShell) */
export const HomePage: React.FC = () => {
  const allItems = useMemo(() => buildDashboardItems({ videoEnabled: VIDEO_ENABLED }), []);
  const stats = useMemo(() => getDashboardStats(allItems), [allItems]);
  const [greeting] = useState(() => getGreeting(new Date()));
  const recentEntries = useSyncExternalStore(subscribeRecentTools, getRecentToolsSnapshot);
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>('all');

  const subjectsWithTools = useMemo(
    () => SUBJECTS.filter((s) => allItems.some((item) => item.subjectId === s.id)),
    [allItems],
  );

  const filteredTools = useMemo(
    () => searchDashboard(allItems, '', subjectFilter),
    [allItems, subjectFilter],
  );

  const recentTools = useMemo(
    () =>
      recentEntries
        .map((entry) => {
          const tool = TOOLS.find((t) => t.id === entry.id);
          if (!tool) return null;
          const subject = SUBJECTS.find((s) => s.id === tool.subject);
          return { tool, subjectName: subject?.name ?? '' };
        })
        .filter((x): x is { tool: (typeof TOOLS)[number]; subjectName: string } => x !== null),
    [recentEntries],
  );

  return (
    <>
      {/* 1. Hero chào theo khung giờ */}
      <section
        style={staggerStyle(0)}
        className="ui-hero ui-enter px-6 lg:px-10 py-6 lg:py-8 short:p-3 flex flex-wrap items-center justify-between gap-6 short:gap-3"
      >
        <div className="flex-[1_1_300px] min-w-0 flex flex-col items-start gap-3.5 short:flex-row short:items-center short:justify-between short:gap-3">
          <div className="flex flex-col gap-2.5 min-w-0">
            <h1 className="text-2xl lg:text-4xl short:text-[18px] font-bold leading-tight">
              {greeting}, thầy/cô!
            </h1>
            <p className="text-sm lg:text-base leading-relaxed opacity-95 max-w-xl short:hidden">
              Chọn công cụ, dựng hình minh họa rồi sao chép sang Word hoặc PowerPoint.
            </p>
          </div>
          <a
            href={subjectHref('toan')}
            style={{ background: 'var(--ui-on-hero)', color: 'var(--ui-hero-from)' }}
            className="min-h-11 px-5 ui-control text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-opacity hover:opacity-90"
          >
            Khám phá môn Toán
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
        <img
          src={heroArt}
          alt=""
          className="flex-[0_1_340px] min-w-0 w-full max-w-[340px] h-auto hidden sm:block short:hidden"
        />
      </section>

      {/* 2. Ba thẻ số liệu tổng quan */}
      <section aria-label="Tổng quan" style={staggerStyle(1)} className="ui-enter grid grid-cols-3 gap-2.5 lg:gap-4">
        <div className="ui-card p-3 lg:p-5 flex flex-col gap-1 min-w-0">
          <span className="text-xl lg:text-3xl font-bold text-(--ui-text) tabular-nums">{stats.subjectCount}</span>
          <span className="text-xs lg:text-sm font-medium text-(--ui-text-muted) leading-snug">Môn học</span>
        </div>
        <div className="ui-card p-3 lg:p-5 flex flex-col gap-1 min-w-0">
          <span className="text-xl lg:text-3xl font-bold text-(--ui-accent-text) tabular-nums">{stats.toolCount}</span>
          <span className="text-xs lg:text-sm font-medium text-(--ui-text-muted) leading-snug">Công cụ sẵn sàng</span>
        </div>
        <div className="ui-card p-3 lg:p-5 flex flex-col gap-1 min-w-0">
          <span className="text-xl lg:text-3xl font-bold text-(--ui-text) tabular-nums">{stats.newCount}</span>
          <span className="text-xs lg:text-sm font-medium text-(--ui-text-muted) leading-snug">Công cụ mới</span>
        </div>
      </section>

      {/* 3. Vừa dùng gần đây (chỉ hiện khi có lịch sử) */}
      {recentTools.length > 0 && (
        <section style={staggerStyle(2)} className="ui-enter flex flex-col gap-3">
          <h2 className="text-lg font-bold text-(--ui-text)">Vừa dùng gần đây</h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:overflow-visible">
            {recentTools.map(({ tool, subjectName }) => (
              <a
                key={tool.id}
                href={toolHref(tool.id)}
                className="ui-card ui-card-interactive shrink-0 w-[232px] sm:w-auto p-3.5 min-h-[68px] flex items-center gap-3 min-w-0"
              >
                <span className="w-14 h-11 ui-control bg-(--ui-accent-soft) text-(--ui-accent-text) flex items-center justify-center shrink-0 p-1">
                  <ToolThumb id={tool.id} className="w-12 h-9" />
                </span>
                <span className="flex flex-col min-w-0">
                  <strong className="text-sm font-bold text-(--ui-text) truncate">{tool.name}</strong>
                  <span className="text-xs text-(--ui-text-muted) truncate">{subjectName}</span>
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* 4. Lưới Môn học (bấm thẳng vào môn, không lật 3D) */}
      <section style={staggerStyle(3)} className="ui-enter flex flex-col gap-3.5">
        <h2 className="text-lg font-bold text-(--ui-text)">Môn học</h2>
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))]">
          {SUBJECTS.map((subject) => {
            const subjectItems = allItems.filter((item) => item.subjectId === subject.id);
            const hasTools = subjectItems.length > 0;
            const previewNames = subjectItems.slice(0, 3).map((item) => item.name);
            const remaining = subjectItems.length - previewNames.length;

            const inner = (
              <>
                <div className={`h-32 ui-control overflow-hidden flex items-center justify-center p-2 ${subject.tint}`}>
                  <img src={subject.art} alt="" className="w-full h-full object-contain" />
                </div>

                <div className="flex items-start justify-between gap-2 min-w-0">
                  <strong className="text-base font-bold text-(--ui-text) leading-snug">{subject.name}</strong>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 ui-pill shrink-0 ${
                      hasTools ? subject.badge : 'bg-(--ui-surface-2) text-(--ui-text-muted)'
                    }`}
                  >
                    {hasTools ? `${subjectItems.length} công cụ` : 'Sắp có'}
                  </span>
                </div>

                <div className="flex-1 text-xs text-(--ui-text-muted) leading-relaxed">
                  {hasTools ? (
                    <ul className="flex flex-col gap-0.5">
                      {previewNames.map((name) => (
                        <li key={name} className="truncate">
                          • {name}
                        </li>
                      ))}
                      {remaining > 0 && <li className="font-medium">+{remaining} công cụ khác</li>}
                    </ul>
                  ) : (
                    <p>Dự kiến: {subject.planned.join(', ')}</p>
                  )}
                </div>

                {hasTools ? (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-(--ui-accent-text) pt-1">
                    Vào môn {subject.name}
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-(--ui-text-muted) pt-1">Sắp có</span>
                )}
              </>
            );

            return hasTools ? (
              <a
                key={subject.id}
                href={subjectHref(subject.id)}
                className="ui-card ui-card-interactive p-4 flex flex-col gap-3 min-w-0 group"
              >
                {inner}
              </a>
            ) : (
              <article key={subject.id} className="ui-card p-4 flex flex-col gap-3 min-w-0 opacity-85">
                {inner}
              </article>
            );
          })}
        </div>
      </section>

      {/* 5. Lưới Công cụ kèm chip lọc theo môn */}
      <section style={staggerStyle(4)} className="ui-enter flex flex-col gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <h2 className="text-lg font-bold text-(--ui-text)">Công cụ</h2>
          <div role="group" aria-label="Lọc công cụ theo môn học" className="flex items-center gap-2 overflow-x-auto no-scrollbar p-1 -m-1">
            <button
              type="button"
              aria-pressed={subjectFilter === 'all'}
              onClick={() => setSubjectFilter('all')}
              className={`min-h-11 px-4 ui-pill border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subjectFilter === 'all'
                  ? 'bg-(--ui-accent) text-(--ui-on-accent) border-(--ui-accent)'
                  : 'bg-(--ui-surface) text-(--ui-text) border-(--ui-border-strong) hover:bg-(--ui-surface-2)'
              }`}
            >
              Tất cả
            </button>
            {subjectsWithTools.map((subject) => {
              const active = subjectFilter === subject.id;
              return (
                <button
                  key={subject.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSubjectFilter(subject.id)}
                  className={`min-h-11 px-4 ui-pill border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-(--ui-accent) text-(--ui-on-accent) border-(--ui-accent)'
                      : 'bg-(--ui-surface) text-(--ui-text) border-(--ui-border-strong) hover:bg-(--ui-surface-2)'
                  }`}
                >
                  {subject.name}
                </button>
              );
            })}
          </div>
        </div>

        {filteredTools.length === 0 ? (
          <div className="ui-card p-6 flex flex-col items-start gap-3">
            <p className="text-sm text-(--ui-text-muted)">
              Môn này chưa có công cụ. Thầy/cô chọn “Tất cả” để xem công cụ khác.
            </p>
            <button
              type="button"
              onClick={() => setSubjectFilter('all')}
              className="ui-btn-outline min-h-11 px-4 text-sm font-semibold cursor-pointer"
            >
              Tất cả
            </button>
          </div>
        ) : (
          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))]">
            {filteredTools.map((item, idx) => (
              <ToolCard key={item.key} item={item} index={idx} />
            ))}
          </div>
        )}
      </section>
    </>
  );
};
