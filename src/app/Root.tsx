import React, { Activity, Suspense, lazy, useEffect, useState } from 'react';
import { useRoute } from './router';
import { DashboardShell } from './DashboardShell';
import { HomePage } from './HomePage';
import { SubjectPage } from './SubjectPage';
import { SUBJECTS, TOOLS, type ToolId } from '../tools/registry';
import { recordToolOpen } from '../utils/recentTools';

/** Mã của mỗi công cụ chỉ được tải khi mở công cụ đó lần đầu */
const TOOL_COMPONENTS: Record<ToolId, React.LazyExoticComponent<React.ComponentType>> = {
  'hinh-phang': lazy(() => import('../App')),
  'hinh-khong-gian': lazy(() => import('../tools/toan/hinh-khong-gian/SolidApp')),
  'hinh-thuc-te': lazy(() => import('../tools/toan/hinh-thuc-te/HinhThucTeApp')),
  'co-mai-linh': lazy(() => import('../tools/toan/co-mai-linh/CoMaiLinhApp')),
  'tao-de-kiem-tra': lazy(() => import('../tools/dung-chung/tao-de-kiem-tra/ExamApp')),
  'dong-thoi-gian': lazy(() => import('../tools/lich-su-dia-li/dong-thoi-gian/DongThoiGianApp')),
};

const Loading = () => (
  <div
    role="status"
    className="flex items-center justify-center text-sm font-medium text-(--ui-text-muted)"
    style={{ height: 'var(--app-h, 100%)' }}
  >
    Đang mở công cụ…
  </div>
);

export const Root: React.FC = () => {
  const route = useRoute();
  const activeTool = route.page === 'tool' ? route.tool : null;

  // Công cụ đã mở được giữ lại (ẩn đi) để chuyển qua lại không mất hình đang vẽ.
  // <Activity mode="hidden"> giữ nguyên trạng thái nhưng gỡ các effect → phím tắt của công cụ ẩn không hoạt động.
  const [opened, setOpened] = useState<ToolId[]>([]);
  if (activeTool && !opened.includes(activeTool)) setOpened([...opened, activeTool]);

  useEffect(() => {
    if (activeTool) recordToolOpen(activeTool);
  }, [activeTool]);

  const title =
    route.page === 'tool'
      ? TOOLS.find((t) => t.id === route.tool)!.name
      : route.page === 'subject'
        ? SUBJECTS.find((s) => s.id === route.subject)!.name
        : 'Công cụ dạy học trực quan';
  useEffect(() => {
    document.title = `EduKit – ${title}`;
  }, [title]);

  return (
    <>
      {route.page !== 'tool' && (
        <DashboardShell route={route}>
          {route.page === 'home' ? <HomePage /> : <SubjectPage subjectId={route.subject} />}
        </DashboardShell>
      )}
      {opened.map((id) => {
        const Tool = TOOL_COMPONENTS[id];
        return (
          <Activity key={id} mode={id === activeTool ? 'visible' : 'hidden'}>
            <Suspense fallback={<Loading />}>
              <Tool />
            </Suspense>
          </Activity>
        );
      })}
    </>
  );
};
