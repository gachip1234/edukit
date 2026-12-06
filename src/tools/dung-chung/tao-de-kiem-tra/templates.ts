/** Các mẫu trình bày có sẵn. Người dùng chọn một mẫu rồi chỉnh tiếp; mẫu tự lưu nằm trong localStorage. */
import type { ExamTemplate } from './model';

const sectionTitle = {
  tn: 'PHẦN {roman}. Câu trắc nghiệm nhiều phương án lựa chọn',
  ds: 'PHẦN {roman}. Câu trắc nghiệm đúng sai',
  tln: 'PHẦN {roman}. Câu trắc nghiệm trả lời ngắn',
  tl: 'PHẦN {roman}. Tự luận',
};
const intro = {
  tn: '(Từ câu {from} đến câu {to}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.) {points}',
  ds: '(Từ câu {from} đến câu {to}. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.) {points}',
  tln: '(Từ câu {from} đến câu {to}. Thí sinh ghi đáp số vào phiếu trả lời.) {points}',
  tl: '(Thí sinh trình bày lời giải đầy đủ.) {points}',
};

export const BUILTIN_TEMPLATES: ExamTemplate[] = [
  {
    id: 'chuan-hai-cot',
    name: 'Chuẩn hai cột (THCS/THPT)',
    description: 'Đầu đề hai cột: cơ quan, trường bên trái; tên kỳ thi, môn, thời gian bên phải. Có dòng họ tên thí sinh.',
    header: 'hai-cot',
    fontSize: 13,
    marginCm: 2,
    lineSpacing: 1.15,
    showStudentLine: true,
    showCode: true,
    showPointsInSection: true,
    showEndNote: true,
    optionColumns: 0,
    includeKey: true,
    includeMatrix: true,
    includeSpec: true,
    footerText: '',
    showPageNumber: true,
    intro,
    sectionTitle,
  },
  {
    id: 'mot-cot',
    name: 'Tiêu đề giữa trang',
    description: 'Tên trường và tên kỳ thi căn giữa, gọn. Hợp đề kiểm tra thường xuyên, 15–45 phút.',
    header: 'mot-cot',
    fontSize: 13,
    marginCm: 2,
    lineSpacing: 1.15,
    showStudentLine: true,
    showCode: false,
    showPointsInSection: true,
    showEndNote: true,
    optionColumns: 0,
    includeKey: true,
    includeMatrix: false,
    includeSpec: false,
    footerText: '',
    showPageNumber: true,
    intro,
    sectionTitle,
  },
  {
    id: 'gon',
    name: 'Gọn một trang',
    description: 'Cỡ chữ 12, lề hẹp, dòng sát hơn để dồn đề vào ít trang nhất. Không kèm ma trận.',
    header: 'hai-cot',
    fontSize: 12,
    marginCm: 1.5,
    lineSpacing: 1.05,
    showStudentLine: false,
    showCode: true,
    showPointsInSection: false,
    showEndNote: false,
    optionColumns: 0,
    includeKey: true,
    includeMatrix: false,
    includeSpec: false,
    footerText: '',
    showPageNumber: true,
    intro: {
      tn: '(Câu {from} – {to}, chọn một phương án.)',
      ds: '(Câu {from} – {to}, chọn đúng hoặc sai ở mỗi ý.)',
      tln: '(Câu {from} – {to}, ghi đáp số.)',
      tl: '(Trình bày lời giải.)',
    },
    sectionTitle,
  },
];

const KEY = 'edukit_exam_templates';

export function loadCustomTemplates(): ExamTemplate[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCustomTemplates(list: ExamTemplate[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* localStorage có thể bị chặn */
  }
}

/** Bù các trường còn thiếu (mẫu cũ/tệp cũ) bằng mẫu chuẩn */
export function normalizeTemplate(t: Partial<ExamTemplate>): ExamTemplate {
  const base = BUILTIN_TEMPLATES[0];
  return {
    ...base,
    ...t,
    intro: { ...base.intro, ...(t.intro ?? {}) },
    sectionTitle: { ...base.sectionTitle, ...(t.sectionTitle ?? {}) },
  } as ExamTemplate;
}
