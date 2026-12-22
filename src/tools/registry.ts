/**
 * Danh bạ môn học và công cụ của EduKit.
 * Thêm công cụ mới: (1) khai báo ở TOOLS bên dưới, (2) gắn thành phần giao diện trong src/app/Root.tsx.
 * Trang chủ, trang môn học và ô tìm kiếm tự hiển thị theo danh bạ này.
 */
import toanArt from '../app/art/toan.svg';
import khtnArt from '../app/art/khoa-hoc-tu-nhien.svg';
import tinArt from '../app/art/tin-hoc.svg';
import suArt from '../app/art/lich-su-dia-li.svg';
import chungArt from '../app/art/dung-chung.svg';

export type SubjectId = 'toan' | 'khoa-hoc-tu-nhien' | 'tin-hoc' | 'lich-su-dia-li' | 'dung-chung';
export type ToolId = 'hinh-phang' | 'hinh-khong-gian' | 'hinh-thuc-te' | 'co-mai-linh' | 'tao-de-kiem-tra' | 'dong-thoi-gian';

export interface Subject {
  id: SubjectId;
  name: string;
  description: string;
  /** Tên các công cụ dự kiến (chưa lập trình) */
  planned: string[];
  art: string;
  /** Lớp Tailwind cho nền hình minh họa, nhãn và mặt sau thẻ */
  tint: string;
  badge: string;
  solid: string;
  solidText: string;
}

export interface ToolInfo {
  id: ToolId;
  subject: SubjectId;
  name: string;
  summary: string;
  description: string;
  isNew?: boolean;
}

export const SUBJECTS: Subject[] = [
  {
    id: 'toan',
    name: 'Toán học',
    description: 'Vẽ hình phẳng và hình không gian, xuất ảnh cho bài giảng.',
    planned: ['Đồ thị hàm số', 'Biểu đồ thống kê'],
    art: toanArt,
    tint: 'bg-[#dbeafe]',
    badge: 'bg-[#dbeafe] text-[#1d4ed8]',
    solid: 'bg-[#1d4ed8]',
    solidText: 'text-[#1d4ed8]',
  },
  {
    id: 'khoa-hoc-tu-nhien',
    name: 'Khoa học tự nhiên',
    description: 'Công cụ trực quan cho Vật lí, Hóa học, Sinh học.',
    planned: ['Sơ đồ mạch điện', 'Mô hình nguyên tử'],
    art: khtnArt,
    tint: 'bg-[#ccfbf1]',
    badge: 'bg-[#ccfbf1] text-[#0f766e]',
    solid: 'bg-[#0f766e]',
    solidText: 'text-[#0f766e]',
  },
  {
    id: 'tin-hoc',
    name: 'Tin học',
    description: 'Công cụ trực quan cho tư duy thuật toán.',
    planned: ['Sơ đồ khối', 'Chạy thử thuật toán'],
    art: tinArt,
    tint: 'bg-[#ede9fe]',
    badge: 'bg-[#ede9fe] text-[#6d28d9]',
    solid: 'bg-[#6d28d9]',
    solidText: 'text-[#6d28d9]',
  },
  {
    id: 'lich-su-dia-li',
    name: 'Lịch sử và Địa lí',
    description: 'Công cụ minh họa thời gian và không gian.',
    planned: ['Bản đồ ghi chú'],
    art: suArt,
    tint: 'bg-[#ffedd5]',
    badge: 'bg-[#ffedd5] text-[#9a3412]',
    solid: 'bg-[#9a3412]',
    solidText: 'text-[#9a3412]',
  },
  {
    id: 'dung-chung',
    name: 'Dùng chung',
    description: 'Công cụ cho mọi bộ môn: ra đề kiểm tra, ma trận, đáp án.',
    planned: ['Đảo đề, tạo nhiều mã đề', 'Phiếu trả lời trắc nghiệm'],
    art: chungArt,
    tint: 'bg-[#ffe4e6]',
    badge: 'bg-[#ffe4e6] text-[#be123c]',
    solid: 'bg-[#be123c]',
    solidText: 'text-[#be123c]',
  },
];

export const TOOLS: ToolInfo[] = [
  {
    id: 'hinh-phang',
    subject: 'toan',
    name: 'Hình học phẳng',
    summary: 'Vẽ tay, gõ lệnh, trợ lý AI',
    description: 'Điểm, đoạn, đường tròn, đa giác, ký hiệu góc, công thức LaTeX. Vẽ từ đề bài bằng tiếng Việt.',
  },
  {
    id: 'hinh-khong-gian',
    subject: 'toan',
    name: 'Hình học không gian',
    summary: 'Khối đa diện, nét khuất tự động',
    description: 'Hình hộp, lập phương, lăng trụ, hình chóp. Xoay hình, nét khuất tự chuyển thành nét đứt.',
  },
  {
    id: 'hinh-thuc-te',
    subject: 'toan',
    name: 'Hình thực tế',
    summary: 'Ảnh đời thực + mô hình toán',
    description: 'Ảnh cảnh thực tế (AI tạo, ảnh tải lên hoặc cảnh vẽ sẵn) kèm tam giác, góc, số đo vẽ chồng lên: đo chiều cao cây, tòa nhà, bề rộng sông, thang dựa tường.',
    isNew: true,
  },
  {
    id: 'co-mai-linh',
    subject: 'toan',
    name: 'Cô Mai Linh',
    summary: 'Cô giáo 3D giải Toán 6–9, biết nói',
    description: 'Trợ lí AI hình cô giáo 3D trả lời câu hỏi Toán lớp 6–9 theo sách Kết nối tri thức: nói bằng giọng Gemini, viết lời giải từng bước có công thức. Hỏi bằng chữ hoặc giọng nói, chạy tốt trên điện thoại.',
    isNew: true,
  },
  {
    id: 'tao-de-kiem-tra',
    subject: 'dung-chung',
    name: 'Tạo đề kiểm tra',
    summary: 'Ma trận → đề Word và PDF',
    description: 'Nạp ma trận, bản đặc tả và định hướng; AI soạn câu hỏi theo từng ô; xuất đề, đáp án, ma trận ra Word và PDF theo mẫu chọn được.',
    isNew: true,
  },
  {
    id: 'dong-thoi-gian',
    subject: 'lich-su-dia-li',
    name: 'Dòng thời gian',
    summary: 'Trục thời gian, xuất ảnh PNG',
    description: 'Nhập mốc và sự kiện, vẽ trục ngang hoặc dọc, chia đều hoặc theo tỉ lệ năm. AI gợi ý mốc theo bài học; lưu tệp và xuất ảnh nền trong suốt.',
    isNew: true,
  },
];

export const toolsOf = (subject: SubjectId) => TOOLS.filter((t) => t.subject === subject);
