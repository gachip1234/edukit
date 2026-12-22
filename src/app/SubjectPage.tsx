import React from 'react';
import { ArrowRight, Clapperboard } from 'lucide-react';
import { ToolThumb } from './ToolThumb';
import { homeHref } from './router';
import { SUBJECTS, type SubjectId } from '../tools/registry';
import { buildDashboardItems } from '../utils/dashboardSearch';

const VIDEO_ENABLED = Boolean(import.meta.env.DEV || import.meta.env.VITE_VIDEO_API);

const staggerStyle = (index: number): React.CSSProperties =>
  ({ '--i': Math.min(index, 8) }) as React.CSSProperties;

/** Nội dung Trang môn học (đặt bên trong DashboardShell) */
export const SubjectPage: React.FC<{ subjectId: SubjectId }> = ({ subjectId }) => {
  const subject = SUBJECTS.find((s) => s.id === subjectId)!;
  const items = buildDashboardItems({ videoEnabled: VIDEO_ENABLED }).filter(
    (item) => item.subjectId === subjectId,
  );

  return (
    <>
      <nav aria-label="Đường dẫn" style={staggerStyle(0)} className="ui-enter flex items-center gap-1.5 text-sm text-(--ui-text-muted)">
        <a href={homeHref} className="text-(--ui-accent-text) hover:underline font-medium min-h-11 inline-flex items-center">
          Trang chủ
        </a>
        <span aria-hidden="true">/</span>
        <span className="text-(--ui-text) font-medium truncate">{subject.name}</span>
      </nav>

      <section
        style={staggerStyle(1)}
        className={`ui-banner ui-enter ${subject.solid} text-white px-6 lg:px-8 py-6 short:py-4 flex items-center justify-between gap-6`}
      >
        <div className="flex flex-col gap-1.5 min-w-0">
          <h1 className="text-2xl lg:text-3xl short:text-xl font-bold leading-tight">
            Công cụ môn {subject.name}
          </h1>
          <p className="text-sm lg:text-base opacity-95 leading-relaxed max-w-2xl">
            {subject.description}
          </p>
        </div>
        <div className={`hidden sm:flex short:hidden w-24 h-24 ui-control p-2 shrink-0 items-center justify-center ${subject.tint}`}>
          <img src={subject.art} alt="" className="w-full h-full object-contain" />
        </div>
      </section>

      <section aria-label={`Danh sách công cụ môn ${subject.name}`} className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))]">
        {items.map((item, idx) => (
          <article
            key={item.key}
            style={staggerStyle(idx + 2)}
            className="ui-card ui-enter p-5 flex flex-col gap-4 min-w-0"
          >
            <div className="h-44 ui-control bg-(--ui-accent-soft) text-(--ui-accent-text) flex items-center justify-center p-4 overflow-hidden">
              {item.kind === 'tool' ? (
                <ToolThumb id={item.toolId} className="w-56 h-36" />
              ) : (
                <Clapperboard className="w-16 h-16" aria-hidden="true" />
              )}
            </div>

            <h2 className="text-xl font-bold text-(--ui-text) flex items-center flex-wrap gap-2">
              {item.name}
              {item.isNew && (
                <span className="text-xs font-semibold px-2.5 py-0.5 ui-pill bg-(--ui-accent-soft) text-(--ui-accent-text)">
                  Mới
                </span>
              )}
            </h2>

            <p className="flex-1 text-sm leading-relaxed text-(--ui-text-muted)">
              {item.description}
            </p>

            <a
              href={item.href}
              className="ui-btn-accent min-h-11 px-4 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              Mở công cụ
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          </article>
        ))}
      </section>

      {subject.planned.length > 0 && (
        <section style={staggerStyle(items.length + 2)} className="ui-enter flex flex-col gap-3">
          <h2 className="text-base font-bold text-(--ui-text)">Dự kiến bổ sung</h2>
          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))]">
            {subject.planned.map((name) => (
              <div key={name} className="ui-card-dashed p-4 text-sm font-semibold text-(--ui-text-muted)">
                {name}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
};
