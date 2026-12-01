/** Tên và gợi ý hiện khi rê chuột lên một đối tượng */
import type { GeoElement, PointElement } from '../types/geometry';
import { computeBindings, pointRole } from './dynamicGeometry';

const DEPENDENT: Record<NonNullable<PointElement['def']>['kind'], string> = {
  midpoint: 'Trung điểm',
  foot: 'Chân đường vuông góc',
  circumcenter: 'Tâm đường tròn ngoại tiếp',
  intersection: 'Giao điểm',
  parallelogram: 'Đỉnh hình bình hành',
  tangent: 'Tiếp điểm',
};

export function describeElement(targetId: string, elements: GeoElement[]): { title: string; hint: string } | null {
  if (targetId.startsWith('table-')) return { title: 'Bảng giá trị', hint: 'Kéo để đặt lại chỗ · nhấp đúp để chỉnh' };
  if (targetId.startsWith('formula-')) return { title: 'Công thức hàm số', hint: 'Kéo để đặt lại chỗ · nhấp đúp để chỉnh' };
  const isLabel = targetId.startsWith('label-');
  const id = isLabel ? targetId.slice('label-'.length) : targetId;
  const el = elements.find((e) => e.id === id);
  if (!el) return null;
  const bindings = computeBindings(elements);
  const names = (bindings.get(el.id) ?? [])
    .map((pid) => elements.find((e) => e.id === pid))
    .map((p) => (p?.type === 'point' ? p.label ?? '' : ''))
    .join('');
  const moveAll = 'Kéo để tịnh tiến cả cụm hình liên kết';

  if (isLabel) {
    return { title: `Nhãn ${el.type === 'point' ? el.label : ''}`, hint: 'Kéo để chỉnh vị trí · nhấp đúp để đổi tên' };
  }
  switch (el.type) {
    case 'point': {
      const title = `Điểm ${el.label ?? ''}`.trim();
      const role = pointRole(el, elements, bindings);
      if (role === 'dependent') return { title, hint: `${DEPENDENT[el.def!.kind]} — ${moveAll.toLowerCase()}` };
      if (role === 'slider') {
        const host = elements.find((e) => e.id === el.attachedTo?.elementId);
        const where = host?.type === 'circle' ? 'đường tròn' : host?.type === 'line' ? 'đường thẳng' : 'đoạn thẳng';
        return { title, hint: `Điểm trượt — kéo để chạy trên ${where}` };
      }
      return { title, hint: 'Điểm tự do — kéo để biến đổi hình (giữ Shift để kéo cả khối)' };
    }
    case 'segment':
      return { title: `Đoạn thẳng ${names}`.trim(), hint: moveAll };
    case 'line':
      return { title: el.isRay ? `Tia ${names}`.trim() : `Đường thẳng ${names}`.trim(), hint: moveAll };
    case 'circle': {
      if (el.def?.kind === 'circumcircle') {
        const abc = [el.def.a, el.def.b, el.def.c]
          .map((pid) => elements.find((e) => e.id === pid))
          .map((p) => (p?.type === 'point' ? p.label ?? '' : ''))
          .join('');
        return { title: `Đường tròn ngoại tiếp △${abc}`, hint: moveAll };
      }
      return { title: names ? `Đường tròn tâm ${names}` : 'Đường tròn', hint: moveAll };
    }
    case 'polygon':
      return { title: `Đa giác ${names}`.trim(), hint: moveAll };
    case 'angle':
    case 'right_angle':
      return { title: el.type === 'angle' ? 'Ký hiệu góc' : 'Góc vuông', hint: 'Tự cập nhật theo các đỉnh' };
    case 'function':
      return { title: `y = ${el.expr}  trên [${el.xMin}; ${el.xMax}]`, hint: 'Kéo để di chuyển cả hệ trục và đồ thị' };
    case 'latex':
      return { title: 'Công thức', hint: 'Kéo để di chuyển · nhấp đúp để sửa' };
  }
}
