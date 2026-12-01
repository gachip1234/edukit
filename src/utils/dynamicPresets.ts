/** Mẫu hình động: kéo các điểm xanh, mọi quan hệ (đường cao, giao điểm, tiếp tuyến...) vẫn giữ đúng */
import type { CircleDef, GeoElement, PointDef, PointElement, StrokeStyle } from '../types/geometry';
import { newId, Sketch } from './construction';

type Vec = { x: number; y: number };

class Figure {
  private sketch = new Sketch([]);

  get elements(): GeoElement[] {
    return this.sketch.list;
  }

  /** Điểm tự do */
  point(label: string, pos: Vec, extra: Partial<PointElement> = {}): PointElement {
    return this.sketch.add({
      id: newId('pt'),
      type: 'point',
      x: pos.x,
      y: pos.y,
      label,
      radius: 4.5,
      stroke: '#0f172a',
      strokeWidth: 2,
      strokeStyle: 'solid',
      ...extra,
    });
  }

  /** Điểm dựng từ các điểm khác */
  derived(label: string, def: PointDef, extra: Partial<PointElement> = {}): PointElement {
    const p = this.sketch.derived(def, [label])!;
    return Object.assign(p, extra);
  }

  segment(a: PointElement, b: PointElement, strokeStyle: StrokeStyle = 'solid') {
    this.sketch.add({
      id: newId('seg'),
      type: 'segment',
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      stroke: '#0f172a',
      strokeWidth: strokeStyle === 'solid' ? 2 : 1.5,
      strokeStyle,
    });
  }

  rightAngle(arm1: PointElement, vertex: PointElement, arm2: PointElement) {
    this.sketch.add({
      id: newId('angle'),
      type: 'right_angle',
      vx: vertex.x,
      vy: vertex.y,
      p1x: arm1.x,
      p1y: arm1.y,
      p2x: arm2.x,
      p2y: arm2.y,
      vertexId: vertex.id,
      p1Id: arm1.id,
      p2Id: arm2.id,
      size: 12,
      stroke: '#dc2626',
      strokeWidth: 1.5,
      strokeStyle: 'solid',
      fill: 'transparent',
    });
  }

  circle(center: Vec, radius: number, def?: CircleDef, hidden = false) {
    return this.sketch.add({
      id: newId('circle'),
      type: 'circle',
      cx: center.x,
      cy: center.y,
      radius,
      ...(def ? { def } : {}),
      ...(hidden ? { hidden } : {}),
      fill: 'transparent',
      stroke: '#0f172a',
      strokeWidth: 1.6,
      strokeStyle: 'solid',
    });
  }

  add(el: GeoElement) {
    this.sketch.add(el);
  }
}

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const AC = (a: PointElement, c: PointElement): [string, string] => [a.id, c.id];

export const DYNAMIC_PRESETS: { id: string; title: string; desc: string; build: (c: Vec) => GeoElement[] }[] = [
  {
    id: 'orthocenter',
    title: 'Tam giác nội tiếp – trực tâm H',
    desc: 'Tam giác nhọn ABC nội tiếp (O), hai đường cao BE, CF cắt nhau tại H',
    build: ({ x, y }) => {
      const f = new Figure();
      const A = f.point('A', { x: x - 35, y: y - 140 });
      const B = f.point('B', { x: x - 155, y: y + 105 });
      const C = f.point('C', { x: x + 165, y: y + 105 });
      const O = f.derived('O', { kind: 'circumcenter', a: A.id, b: B.id, c: C.id });
      f.circle(O, distance(O, A), { kind: 'circumcircle', a: A.id, b: B.id, c: C.id });
      f.segment(A, B);
      f.segment(B, C);
      f.segment(C, A);
      const E = f.derived('E', { kind: 'foot', p: B.id, a: A.id, b: C.id });
      const F = f.derived('F', { kind: 'foot', p: C.id, a: A.id, b: B.id });
      f.segment(B, E);
      f.segment(C, F);
      f.rightAngle(B, E, C);
      f.rightAngle(C, F, B);
      const H = f.derived('H', { kind: 'intersection', first: { pts: AC(B, E) }, second: { pts: AC(C, F) }, index: 0 });
      f.segment(A, H, 'dashed');
      return f.elements;
    },
  },
  {
    id: 'diameter',
    title: 'Đường tròn đường kính AB',
    desc: 'Điểm C chạy trên đường tròn (góc ACB = 90°), đường cao CH',
    build: ({ x, y }) => {
      const f = new Figure();
      const R = 145;
      const O = f.point('O', { x, y: y + 20 });
      const A = f.point('A', { x: x - R, y: y + 20 });
      const circle = f.circle(O, R, { kind: 'through', point: A.id });
      const B = f.derived('B', { kind: 'parallelogram', a: O.id, b: A.id, c: O.id });
      const angle = -Math.PI / 3;
      const C = f.point(
        'C',
        { x: O.x + R * Math.cos(angle), y: O.y + R * Math.sin(angle) },
        { attachedTo: { elementId: circle.id, type: 'circle', angle }, constraintMode: 'attached' },
      );
      const H = f.derived('H', { kind: 'foot', p: C.id, a: A.id, b: B.id });
      f.segment(A, B);
      f.segment(A, C);
      f.segment(B, C);
      f.segment(C, H);
      f.rightAngle(A, C, B);
      f.rightAngle(C, H, B);
      return f.elements;
    },
  },
  {
    id: 'altitude',
    title: 'Tam giác vuông – đường cao AH',
    desc: 'Kéo đỉnh A, góc A luôn bằng 90°',
    build: ({ x, y }) => {
      const f = new Figure();
      const B = f.point('B', { x: x - 165, y: y + 80 });
      const C = f.point('C', { x: x + 165, y: y + 80 });
      const M = f.derived('M', { kind: 'midpoint', a: B.id, b: C.id }, { hidden: true });
      const thales = f.circle(M, 165, { kind: 'through', point: B.id }, true);
      const angle = -Math.PI * 0.68;
      const A = f.point(
        'A',
        { x: M.x + 165 * Math.cos(angle), y: M.y + 165 * Math.sin(angle) },
        { attachedTo: { elementId: thales.id, type: 'circle', angle }, constraintMode: 'attached' },
      );
      const H = f.derived('H', { kind: 'foot', p: A.id, a: B.id, b: C.id });
      f.segment(A, B);
      f.segment(B, C);
      f.segment(C, A);
      f.segment(A, H);
      f.rightAngle(B, A, C);
      f.rightAngle(A, H, C);
      return f.elements;
    },
  },
  {
    id: 'parallelogram_center',
    title: 'Hình bình hành tâm O',
    desc: 'Đỉnh D và giao điểm hai đường chéo tự cập nhật khi kéo A, B, C',
    build: ({ x, y }) => {
      const f = new Figure();
      const A = f.point('A', { x: x - 80, y: y - 85 });
      const B = f.point('B', { x: x - 160, y: y + 85 });
      const C = f.point('C', { x: x + 100, y: y + 85 });
      const D = f.derived('D', { kind: 'parallelogram', a: A.id, b: B.id, c: C.id });
      f.segment(A, B);
      f.segment(B, C);
      f.segment(C, D);
      f.segment(D, A);
      f.segment(A, C, 'dashed');
      f.segment(B, D, 'dashed');
      f.derived('O', { kind: 'intersection', first: { pts: AC(A, C) }, second: { pts: AC(B, D) }, index: 0 });
      return f.elements;
    },
  },
  {
    id: 'tangents',
    title: 'Hai tiếp tuyến MA, MB',
    desc: 'Kéo điểm M, hai tiếp tuyến luôn bám sát đường tròn (O)',
    build: ({ x, y }) => {
      const f = new Figure();
      const O = f.point('O', { x: x - 80, y });
      const circle = f.circle(O, 95);
      const M = f.point('M', { x: x + 175, y });
      const A = f.derived('A', { kind: 'tangent', from: M.id, circle: circle.id, side: -1 });
      const B = f.derived('B', { kind: 'tangent', from: M.id, circle: circle.id, side: 1 });
      f.segment(M, A);
      f.segment(M, B);
      f.segment(O, A, 'dashed');
      f.segment(O, B, 'dashed');
      f.segment(O, M, 'dashed');
      f.segment(A, B, 'dashed');
      f.rightAngle(O, A, M);
      f.rightAngle(O, B, M);
      return f.elements;
    },
  },
  {
    id: 'pyramid',
    title: 'Hình chóp S.ABCD',
    desc: 'Đáy hình bình hành tâm O, cạnh khuất vẽ nét đứt chuẩn SGK',
    build: ({ x, y }) => {
      const f = new Figure();
      const S = f.point('S', { x: x - 45, y: y - 155 });
      const A = f.point('A', { x: x - 75, y: y + 35 });
      const B = f.point('B', { x: x - 175, y: y + 125 });
      const C = f.point('C', { x: x + 105, y: y + 125 });
      const D = f.derived('D', { kind: 'parallelogram', a: A.id, b: B.id, c: C.id });
      f.segment(S, A, 'dashed');
      f.segment(A, B, 'dashed');
      f.segment(A, D, 'dashed');
      f.segment(A, C, 'dashed');
      f.segment(B, D, 'dashed');
      f.segment(S, B);
      f.segment(S, C);
      f.segment(S, D);
      f.segment(B, C);
      f.segment(C, D);
      f.derived('O', { kind: 'intersection', first: { pts: AC(A, C) }, second: { pts: AC(B, D) }, index: 0 });
      return f.elements;
    },
  },
  {
    id: 'parabola',
    title: 'Parabol y = x²',
    desc: 'Đồ thị hàm số trên đoạn [-2; 2] kèm hệ trục Oxy',
    build: ({ x, y }) => {
      const f = new Figure();
      const O = f.point('O', { x, y: y + 100 }, { labelOffset: { x: -16, y: 5 } });
      f.add({
        id: newId('func'),
        type: 'function',
        name: '(P)',
        showFormula: true,
        ox: O.x,
        oy: O.y,
        expr: 'x^2',
        xMin: -2,
        xMax: 2,
        unit: 50,
        showAxes: true,
        showEndpoints: false,
        stroke: '#2563eb',
        strokeWidth: 2,
        strokeStyle: 'solid',
      });
      return f.elements;
    },
  },
];
