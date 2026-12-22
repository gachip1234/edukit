/**
 * Danh sách mục trên Dashboard, tìm kiếm tiếng Việt không dấu, số liệu tổng quan và lời chào.
 */
import { toolHref } from '../app/router';
import { SUBJECTS, TOOLS, type SubjectId, type ToolId } from '../tools/registry';

interface ItemBase {
  key: string;
  subjectId: SubjectId;
  subjectName: string;
  name: string;
  summary: string;
  description: string;
  isNew: boolean;
  href: string;
}

export type DashboardItem =
  | (ItemBase & { kind: 'tool'; toolId: ToolId })
  | (ItemBase & { kind: 'video' });
export type SubjectFilter = SubjectId | 'all';

export interface DashboardStats {
  subjectCount: number;
  toolCount: number;
  newCount: number;
}

export function foldVietnamese(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

const subjectName = (id: SubjectId) => SUBJECTS.find((s) => s.id === id)!.name;

export function buildDashboardItems(opts: { videoEnabled: boolean }): DashboardItem[] {
  const items: DashboardItem[] = TOOLS.map((t) => ({
    kind: 'tool',
    toolId: t.id,
    key: t.id,
    subjectId: t.subject,
    subjectName: subjectName(t.subject),
    name: t.name,
    summary: t.summary,
    description: t.description,
    isNew: Boolean(t.isNew),
    href: toolHref(t.id),
  }));
  if (opts.videoEnabled) {
    // Tạo video là trang riêng (/video/) nên không nằm trong TOOLS
    items.push({
      kind: 'video',
      key: 'video',
      subjectId: 'toan',
      subjectName: subjectName('toan'),
      name: 'Video giải Toán',
      summary: 'Dựng video có giọng đọc',
      description:
        'Gõ đề hoặc tải PDF, Word, ảnh chụp; AI soạn lời giải để thầy/cô duyệt rồi dựng video có giọng đọc. Dành cho giáo viên được cấp quyền.',
      isNew: true,
      href: '/video/',
    });
  }
  return items;
}

export function searchDashboard(
  items: readonly DashboardItem[],
  query: string,
  subject: SubjectFilter = 'all',
): DashboardItem[] {
  const inSubject = items.filter((i) => subject === 'all' || i.subjectId === subject);
  const words = foldVietnamese(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return inSubject;

  const has = (text: string) => {
    const folded = foldVietnamese(text);
    return words.every((w) => folded.includes(w));
  };
  const byName: DashboardItem[] = [];
  const byOther: DashboardItem[] = [];
  for (const item of inSubject) {
    if (has(item.name)) byName.push(item);
    else if (has(`${item.name} ${item.summary} ${item.subjectName} ${item.description}`)) byOther.push(item);
  }
  return [...byName, ...byOther];
}

export function getDashboardStats(items: readonly DashboardItem[]): DashboardStats {
  return {
    subjectCount: SUBJECTS.length,
    toolCount: items.length,
    newCount: items.filter((i) => i.isNew).length,
  };
}

export function getGreeting(date: Date): 'Chào buổi sáng' | 'Chào buổi chiều' | 'Chào buổi tối' {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Chào buổi sáng';
  if (hour >= 12 && hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}
