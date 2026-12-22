/** Đọc nhãn thời gian giáo viên gõ: năm, năm TCN, ngày/tháng/năm, khoảng thời gian. */

export interface TimePoint {
  /** Năm; âm là Trước Công nguyên (208 TCN = -208). Không có năm 0. */
  year: number;
  month?: number; // 1–12
  day?: number; // 1–31
}
export interface TimeValue {
  kind: 'year' | 'bce' | 'date' | 'range';
  start: TimePoint;
  end?: TimePoint; // chỉ có khi kind === 'range'
}
export type TimeParse = { ok: true; value: TimeValue } | { ok: false; message: string };

const FORMAT_ERROR = 'Chưa đọc được mốc này. Hãy ghi theo một trong các dạng: 938, 208 TCN, 02/09/1945, 1945–1954.';
const DATE_ERROR = 'Ngày này không có trong lịch. Hãy kiểm tra lại ngày, tháng, năm.';
const ZERO_ERROR = 'Không có năm 0. Hãy kiểm tra lại năm.';
const ORDER_ERROR = 'Mốc kết thúc đang đứng trước mốc bắt đầu. Hãy đổi lại thứ tự hai mốc.';

type Side = { kind: 'year' | 'bce' | 'date'; point: TimePoint } | { error: string };

const daysInMonth = (month: number, year: number) => {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
};

/** Đọc một vế. `asBce`: vế không ghi TCN nhưng được hiểu là TCN theo vế phải. */
function parseSide(text: string, asBce: boolean): Side {
  const bce = /^(\d{1,7}) ?TCN$/i.exec(text) ?? (asBce ? /^(\d{1,7})$/.exec(text) : null);
  if (bce) {
    const year = Number(bce[1]);
    return year === 0 ? { error: ZERO_ERROR } : { kind: 'bce', point: { year: -year } };
  }
  if (/^\d{1,4}$/.test(text)) {
    const year = Number(text);
    return year === 0 ? { error: ZERO_ERROR } : { kind: 'year', point: { year } };
  }
  const date = /^(\d{1,2}) ?\/ ?(\d{1,2}) ?\/ ?(\d{1,4})$/.exec(text);
  if (!date) return { error: FORMAT_ERROR };
  const [day, month, year] = [Number(date[1]), Number(date[2]), Number(date[3])];
  if (year === 0) return { error: ZERO_ERROR };
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(month, year)) return { error: DATE_ERROR };
  return { kind: 'date', point: { year, month, day } };
}

export function parseTime(label: string): TimeParse {
  const parts = label.replace(/\s+/g, ' ').trim().split(/[-–—]/).map((p) => p.trim());
  const fail = (message: string): TimeParse => ({ ok: false, message });
  if (parts.length > 2) return fail(FORMAT_ERROR);

  if (parts.length === 1) {
    const side = parseSide(parts[0], false);
    return 'error' in side ? fail(side.error) : { ok: true, value: { kind: side.kind, start: side.point } };
  }

  const right = parseSide(parts[1], false);
  const left = parseSide(parts[0], !('error' in right) && right.kind === 'bce');
  // Sai dạng được báo trước các lỗi về giá trị
  if ('error' in left) return fail('error' in right && right.error === FORMAT_ERROR ? FORMAT_ERROR : left.error);
  if ('error' in right) return fail(right.error);
  // Một vế chỉ ghi năm thì không biết ngày, nên chỉ so theo năm
  const bothDated = left.kind === 'date' && right.kind === 'date';
  const reversed = bothDated ? timeNumber(right.point) < timeNumber(left.point) : right.point.year < left.point.year;
  if (reversed) return fail(ORDER_ERROR);
  return { ok: true, value: { kind: 'range', start: left.point, end: right.point } };
}

/** Số dùng để so sánh và chia tỉ lệ (bỏ năm 0). */
export function timeNumber(point: TimePoint): number {
  const year = point.year < 0 ? point.year + 1 : point.year;
  return year + ((point.month ?? 1) - 1) / 12 + ((point.day ?? 1) - 1) / 372;
}

/** "9 năm" cho mốc khoảng; null nếu không phải khoảng hoặc dưới 1 năm */
export function durationText(value: TimeValue): string | null {
  if (value.kind !== 'range' || !value.end) return null;
  // Cộng một chút để sai số dấu phẩy động không làm mất một năm tròn
  const years = Math.floor(timeNumber(value.end) - timeNumber(value.start) + 1e-6);
  return years >= 1 ? `${years} năm` : null;
}
