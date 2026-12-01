export type ToolType =
  | 'select'
  | 'point'
  | 'segment'
  | 'line'
  | 'ray'
  | 'circle'
  | 'polygon'
  | 'angle'
  | 'right_angle'
  | 'latex'
  | 'dashed'
  | 'midpoint'
  | 'perpendicular'
  | 'circumcircle'
  | 'intersect'
  | 'function';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';

export type PointConstraintMode = 'attached' | 'control';

export interface BaseElement {
  id: string;
  type: ToolType;
  stroke: string;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  opacity?: number;
  groupId?: string; // Group ID to bind/anchor related elements together
  constraintMode?: PointConstraintMode;
  /** Đối tượng đang ẩn: không vẽ, không xuất ảnh nhưng vẫn tham gia dựng hình */
  hidden?: boolean;
}

/** Một đường dùng để lấy giao điểm: đường qua 2 điểm, hoặc một đối tượng (cạnh thứ `edge` nếu là đa giác) */
export type CurveRef =
  | { pts: [string, string] }
  /** `axis`: trục Ox / Oy của hệ trục do đồ thị `id` vẽ */
  | { id: string; edge?: number; axis?: 'x' | 'y' };

/** Cách dựng một điểm phụ thuộc — điểm được tính lại mỗi khi hình gốc thay đổi */
export type PointDef =
  | { kind: 'midpoint'; a: string; b: string }
  /** Hình chiếu vuông góc của p lên đường thẳng ab */
  | { kind: 'foot'; p: string; a: string; b: string }
  | { kind: 'circumcenter'; a: string; b: string; c: string }
  /** index chọn một trong hai giao điểm khi có đường tròn */
  | { kind: 'intersection'; first: CurveRef; second: CurveRef; index: number }
  /** Đỉnh thứ tư của hình bình hành: a + c - b */
  | { kind: 'parallelogram'; a: string; b: string; c: string }
  /** Tiếp điểm của tiếp tuyến kẻ từ điểm `from` tới đường tròn; side chọn một trong hai phía */
  | { kind: 'tangent'; from: string; circle: string; side: 1 | -1 };

/** Cách xác định đường tròn từ các điểm */
export type CircleDef = { kind: 'through'; point: string } | { kind: 'circumcircle'; a: string; b: string; c: string };

export interface PointAttachment {
  elementId: string;
  type: 'line' | 'segment' | 'circle' | 'polygon';
  t?: number;
  edgeIndex?: number;
  angle?: number;
  offset?: { dx: number; dy: number };
}

export type AngleArcType = 'single' | 'double' | 'triple' | 'tick' | 'double_tick';

export interface GlobalLabelStyle {
  fontSize: number;
  color: string;
  fontFamily: string;
  fontStyle: string;
}

export interface PointElement extends BaseElement {
  type: 'point';
  x: number;
  y: number;
  radius: number;
  label?: string;
  labelOffset?: { x: number; y: number };
  labelFontSize?: number;
  labelColor?: string;
  labelFontFamily?: string;
  labelFontStyle?: string;
  attachedTo?: PointAttachment;
  def?: PointDef;
  constraintMode?: PointConstraintMode; // 'attached' (Đặc tính 1: điểm trượt) | 'control' (Đặc tính 2: khóa dính / đổi bán kính & kích thước)
}

export interface SegmentElement extends BaseElement {
  type: 'segment';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Ký hiệu đoạn bằng nhau: số gạch nhỏ ở giữa đoạn (1, 2, 3). Các đoạn cùng số gạch là bằng nhau. */
  ticks?: number;
}

export interface LineElement extends BaseElement {
  type: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** true = tia: bắt đầu tại (x1, y1), đi qua (x2, y2) và kéo dài về phía đó */
  isRay?: boolean;
  /** Nhãn ở đầu phía (x1, y1) của đường thẳng, vd "x" trong đường thẳng xy (tia không dùng) */
  startLabel?: string;
  /** Nhãn ở đầu phía (x2, y2): tia Ox → "x"; đường thẳng d → "d"; đường thẳng xy → "y" */
  endLabel?: string;
}

export interface CircleElement extends BaseElement {
  type: 'circle';
  cx: number;
  cy: number;
  radius: number;
  fill: string;
  def?: CircleDef;
}

export interface PolygonElement extends BaseElement {
  type: 'polygon';
  points: number[]; // [x1, y1, x2, y2, ...]
  fill: string;
  closed: boolean;
}

export interface AngleElement extends BaseElement {
  type: 'angle' | 'right_angle';
  vx: number; // vertex x
  vy: number; // vertex y
  p1x: number; // arm 1 point x
  p1y: number; // arm 1 point y
  p2x: number; // arm 2 point x
  p2y: number; // arm 2 point y
  size: number; // symbol arm size / arc radius in px (default 24)
  fill?: string; // fill color for arc sector or square corner
  arcType?: AngleArcType; // 'single' | 'double' | 'triple' | 'tick' | 'double_tick'
  vertexId?: string; // optional anchor point id
  p1Id?: string;
  p2Id?: string;
}

export type RightAngleElement = AngleElement;

export interface LatexElement extends BaseElement {
  type: 'latex';
  x: number;
  y: number;
  latex: string;
  fontSize: number;
  color: string;
}

/** Đồ thị y = f(x) trên đoạn [xMin; xMax], kèm hệ trục Oxy đặt tại (ox, oy) */
export interface FunctionElement extends BaseElement {
  type: 'function';
  ox: number;
  oy: number;
  expr: string;
  xMin: number;
  xMax: number;
  /** Số điểm ảnh ứng với 1 đơn vị */
  unit: number;
  showAxes: boolean;
  showEndpoints: boolean;
  /** Tên đồ thị đặt trước công thức, vd (P), (d) */
  name?: string;
  /** Hiện công thức hàm số cạnh đồ thị */
  showFormula?: boolean;
  /** Hiện bảng giá trị */
  showTable?: boolean;
  /** Hiện các điểm của bảng giá trị, kèm nét đứt dóng xuống hai trục */
  showTablePoints?: boolean;
  /** Các giá trị x tự chọn cho bảng, vd "-2; -1; 0; 1; 2" (bỏ trống = tự chọn) */
  tableXs?: string;
  /** Giới hạn trục Oy do người dùng đặt (đơn vị); bỏ trống thì tự động */
  yFrom?: number;
  yTo?: number;
  /** Vị trí bảng / công thức so với gốc tọa độ (khi người dùng kéo, hoặc công thức được máy xếp chỗ) */
  tableOffset?: { x: number; y: number };
  formulaOffset?: { x: number; y: number };
  /** `formulaOffset` do máy xếp: được xếp lại khi vẽ thêm đồ thị */
  formulaAuto?: boolean;
}

export type GeoElement =
  | PointElement
  | SegmentElement
  | LineElement
  | CircleElement
  | PolygonElement
  | AngleElement
  | LatexElement
  | FunctionElement;

export interface ViewportState {
  x: number;
  y: number;
  scale: number;
}

/** Vị trí (theo khung vẽ trên màn hình) để đặt thanh thuộc tính nổi */
export interface SelectionAnchor {
  x: number;
  /** Mép trên của đối tượng đang chọn */
  y: number;
  /** Mép trên và dưới của cả cụm hình liên kết với nó */
  top: number;
  bottom: number;
}
