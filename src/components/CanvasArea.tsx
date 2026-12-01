import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  Stage,
  Layer,
  Line as KonvaLine,
  Circle as KonvaCircle,
  Text as KonvaText,
  Group,
  Rect,
} from 'react-konva';
import type Konva from 'konva';
import type {
  GeoElement,
  ToolType,
  PointElement,
  AngleElement,
  LatexElement,
  GlobalLabelStyle,
  SelectionAnchor,
} from '../types/geometry';
import { connectedComponent } from '../utils/dynamicGeometry';
import {
  snapCoordinate,
  distance,
  computeAngleDetails,
  getNextAvailableLabel,
  findEdgeAt,
  getEdgesIntersectionAndArms,
} from '../utils/mathUtils';
import type { EdgeTarget } from '../utils/mathUtils';
import {
  buildCircle,
  buildCircumcircle,
  buildCrossings,
  buildIntersection,
  buildMidpoint,
  buildPerpendicular,
  buildPoint,
  buildPolygon,
  buildStraight,
  curveAt,
  isStraight,
  newId,
  selectionCrossings,
  CROSSING_REACH,
  snapPosition,
  visibleElements,
  type BuildResult,
  type CurveHit,
} from '../utils/construction';
import { describeElement } from '../utils/describeElement';
import { crossingNear, findCrossings, type Crossing } from '../utils/crossings';
import { getElementsBoundingBox } from '../utils/mathUtils';
import { GridLayer } from './GridLayer';
import { computeVisibleLine } from '../utils/lineLabels';
import { ElementShapes } from './canvas/ElementShapes';
import { HoverHalo } from './canvas/HoverHalo';
import { targetIdOf, useElementDrag } from './canvas/useElementDrag';

type Pos = { x: number; y: number };
/** Một lựa chọn trong công cụ dựng hình nhiều bước: một vị trí (điểm) hoặc một đường */
type Pick = { pos: Pos; curve?: undefined } | { curve: CurveHit; pos: Pos };

/** Công cụ vẽ bằng hai điểm: kéo một mạch hoặc bấm lần lượt hai điểm */
const TWO_POINT_TOOLS = ['segment', 'dashed', 'line', 'ray', 'circle'] as const;
type TwoPointTool = (typeof TWO_POINT_TOOLS)[number];
const isTwoPoint = (tool: ToolType): tool is TwoPointTool => (TWO_POINT_TOOLS as readonly string[]).includes(tool);

/** Công cụ đang dựng hình: hiện sẵn các chỗ cắt nhau để bắt dính */
const CROSSING_TOOLS: ToolType[] = [
  'point', 'segment', 'dashed', 'line', 'ray', 'circle', 'polygon', 'midpoint', 'perpendicular', 'circumcircle', 'intersect',
];

/** Hướng dẫn từng bước cho công cụ đang chọn */
function toolHint(tool: ToolType, started: boolean, picks: Pick[]): string | null {
  switch (tool) {
    case 'segment':
    case 'dashed':
    case 'line':
    case 'ray':
      return started ? 'Chọn điểm thứ hai' : 'Chọn điểm thứ nhất (hoặc kéo một mạch)';
    case 'circle':
      return started ? 'Chọn một điểm nằm trên đường tròn' : 'Chọn tâm đường tròn';
    case 'midpoint':
      return picks.length ? 'Chọn điểm thứ hai' : 'Chọn một đoạn thẳng, hoặc lần lượt 2 điểm';
    case 'perpendicular':
      return picks.length === 0
        ? 'Bước 1: chọn điểm cần kẻ đường vuông góc (đỉnh)'
        : picks.length === 1
        ? 'Bước 2: chọn đường đáy (hoặc điểm đáy thứ nhất)'
        : 'Chọn điểm đáy thứ hai';
    case 'circumcircle':
      return `Chọn 3 điểm không thẳng hàng (${picks.length}/3)`;
    case 'intersect':
      return picks.length ? 'Chọn đường thứ hai' : 'Bấm vào chấm cam, hoặc chọn lần lượt hai đường';
    case 'point':
      return 'Bấm chỗ trống, lên đường (điểm trượt) hoặc chấm cam (giao điểm)';
    default:
      return null;
  }
}

interface CanvasAreaProps {
  currentTool: ToolType;
  onToolUsed?: () => void;
  elements: GeoElement[];
  onElementsChange: (elements: GeoElement[]) => void;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  showGrid: boolean;
  showAxes: boolean;
  snapToGrid: boolean;
  stageRef: React.RefObject<Konva.Stage | null>;
  onOpenLatexDialog: (pos: { x: number; y: number }) => void;
  onEditLatexElement?: (element: LatexElement) => void;
  onSelectionPositionChange?: (pos: SelectionAnchor | null) => void;
  zoom: number;
  globalLabelStyle?: GlobalLabelStyle;
  /** Kéo gì cũng tịnh tiến cả cụm hình liên kết */
  moveWholeGroup?: boolean;
  /** Báo lỗi dựng hình (vd: ba điểm thẳng hàng) */
  onNotice?: (message: string) => void;
  /** Hiện chấm gợi ý tại chỗ các đối tượng cắt nhau */
  showCrossings?: boolean;
  onEditFunction?: (id: string) => void;
}

export const CanvasArea: React.FC<CanvasAreaProps> = ({
  currentTool,
  elements,
  onElementsChange,
  selectedIds,
  onSelectIds,
  showGrid,
  showAxes,
  snapToGrid,
  stageRef,
  onOpenLatexDialog,
  onEditLatexElement,
  onSelectionPositionChange,
  zoom,
  globalLabelStyle,
  moveWholeGroup = false,
  onNotice,
  showCrossings = true,
  onEditFunction,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const [dimensions, setDimensions] = useState({ width: 1200, height: 800 });

  // In-progress drawing states
  /** Điểm đầu của công cụ hai điểm; `pressing`: đang giữ chuột để kéo một mạch */
  const [pending, setPendingState] = useState<{ start: Pos; raw: Pos; pressing: boolean } | null>(null);
  const pendingRef = useRef(pending);
  const setPending = (value: typeof pending) => {
    pendingRef.current = value;
    setPendingState(value);
  };
  const [picks, setPicks] = useState<Pick[]>([]);
  const [currentPointer, setCurrentPointer] = useState<Pos | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [polygonVertices, setPolygonVertices] = useState<number[]>([]);
  const repeatedClickRef = useRef(false);
  const [angleClicks, setAngleClicks] = useState<{ x: number; y: number; id?: string }[]>([]);
  const [hoveredEdge, setHoveredEdge] = useState<EdgeTarget | null>(null);
  const [selectedEdge1, setSelectedEdge1] = useState<EdgeTarget | null>(null);
  const [selectedEdge1ClickPos, setSelectedEdge1ClickPos] = useState<{ x: number; y: number } | null>(null);

  // Đổi công cụ thì bỏ các lựa chọn dở dang
  useEffect(() => {
    pendingRef.current = null;
    setPendingState(null);
    setPicks([]);
    setHover(null);
    setPolygonVertices([]);
    if (currentTool !== 'angle') {
      setAngleClicks([]);
      setHoveredEdge(null);
      setSelectedEdge1(null);
      setSelectedEdge1ClickPos(null);
    }
  }, [currentTool]);

  // Selection marquee box
  const [selectionBox, setSelectionBox] = useState<{
    startX: number;
    startY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const drag = useElementDrag({
    elements,
    onElementsChange,
    selectedIds,
    onSelectIds,
    zoom,
    snapToGrid,
    wholeGroup: moveWholeGroup,
  });
  /** Hình đang hiển thị (bản nháp khi đang kéo) */
  const view = drag.draft ?? elements;

  /** Chỗ cắt nhau chưa có điểm: mọi chỗ khi đang dựng hình, hoặc của đối tượng đang chọn */
  const markers: Crossing[] = useMemo(() => {
    if (!showCrossings || drag.dragging) return [];
    if (currentTool === 'select') return selectionCrossings(elements, selectedIds);
    return CROSSING_TOOLS.includes(currentTool) ? findCrossings(elements) : [];
  }, [showCrossings, drag.dragging, currentTool, elements, selectedIds]);

  // Resize listener
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight,
        });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    // Theo dõi cả khi khung vẽ đổi kích thước mà cửa sổ không đổi (ẩn/hiện thanh công cụ khi xoay máy...)
    const observer =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(updateSize)
        : null;
    if (observer && containerRef.current) observer.observe(containerRef.current);
    return () => {
      window.removeEventListener('resize', updateSize);
      observer?.disconnect();
    };
  }, []);

  // Báo vị trí đối tượng đang chọn cho thanh thuộc tính nổi
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (selectedIds.length === 0 || currentTool !== 'select') {
      onSelectionPositionChange?.(null);
      return;
    }
    const node = stage.findOne(`#${selectedIds[0]}`);
    if (node) {
      const box = node.getClientRect();
      // Mép trên/dưới của cả cụm hình liên kết, để thanh thuộc tính tránh che các điểm còn cần kéo
      let top = box.y;
      let bottom = box.y + box.height;
      for (const id of connectedComponent(elements, selectedIds)) {
        for (const part of [stage.findOne(`#${id}`), stage.findOne(`#label-${id}`)]) {
          if (!part) continue;
          const r = part.getClientRect();
          top = Math.min(top, r.y);
          bottom = Math.max(bottom, r.y + r.height);
        }
      }
      onSelectionPositionChange?.({ x: box.x + box.width / 2, y: box.y, top, bottom });
    }
  }, [selectedIds, currentTool, elements, onSelectionPositionChange, stageRef]);

  // Helper to get adjusted coordinates considering snap
  const getPointerPos = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
      const stage = e.target.getStage();
      if (!stage) return { x: 0, y: 0 };
      const pos = stage.getPointerPosition();
      if (!pos) return { x: 0, y: 0 };

      // adjust by stage scale / offset if any
      const stageScale = stage.scaleX() || 1;
      let rawX = pos.x / stageScale;
      let rawY = pos.y / stageScale;

      // Giao điểm được ưu tiên hơn lưới: nằm lệch ô lưới vẫn bấm trúng
      if (snapToGrid && !crossingNear(elements, { x: rawX, y: rawY }, CROSSING_REACH)) {
        rawX = snapCoordinate(rawX, 25);
        rawY = snapCoordinate(rawY, 25);
      }
      return { x: rawX, y: rawY };
    },
    [snapToGrid, elements]
  );

  // GSP-style point renaming handler
  const handleRenamePoint = (pt: PointElement) => {
    const currentName = pt.label || '';
    const newName = window.prompt('Nhập tên nhãn điểm mới (GSP):', currentName);
    if (newName !== null && newName.trim() !== '') {
      const trimmed = newName.trim();
      const updated = elements.map((item) =>
        item.id === pt.id ? { ...item, label: trimmed } : item
      );
      onElementsChange(updated);
    }
  };

  // Handle stage mouse down
  // Trên điện thoại, sau mỗi lần chạm trình duyệt còn giả lập thêm sự kiện chuột → bỏ qua để không tạo 2 điểm
  const lastTouchAtRef = useRef(0);
  const isEmulatedMouse = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const type = e.evt?.type || '';
    if (type.startsWith('touch')) {
      lastTouchAtRef.current = Date.now();
      return false;
    }
    return type.startsWith('mouse') && Date.now() - lastTouchAtRef.current < 800;
  };

  /** Ghi kết quả dựng hình vào bảng vẽ */
  const commit = (result: BuildResult) => {
    if ('error' in result) {
      onNotice?.(result.error);
      return;
    }
    onElementsChange(result.elements);
    onSelectIds(result.select);
  };

  const finishTwoPoint = (tool: TwoPointTool, from: Pos, to: Pos) => {
    commit(tool === 'circle' ? buildCircle(elements, from, to) : buildStraight(elements, tool, from, to));
  };

  /** Công cụ nhiều bước: trung điểm, vuông góc, ngoại tiếp, giao điểm */
  const handlePick = (pos: Pos) => {
    const visible = visibleElements(elements);
    const hit = snapPosition(pos, visible).hit;
    const onPoint = !!hit && (hit.startsWith('điểm') || hit === 'giao điểm');
    const curve = onPoint ? null : curveAt(pos, visible);
    // Vị trí đã hút để so trùng và xem trước
    const picked: Pos = snapPosition(pos, visible);
    const repeated = picks.some((p) => !p.curve && Math.hypot(p.pos.x - picked.x, p.pos.y - picked.y) < 2);
    const finish = (result: BuildResult) => {
      commit(result);
      setPicks([]);
    };

    switch (currentTool) {
      case 'midpoint':
        if (picks.length === 0 && curve && (curve.kind === 'segment' || curve.kind === 'polygon')) {
          finish(buildMidpoint(elements, curve));
        } else if (!repeated) {
          if (picks.length === 1) finish(buildMidpoint(elements, [picks[0].pos, picked]));
          else setPicks([{ pos: picked }]);
        }
        return;
      case 'perpendicular':
        if (picks.length === 0) setPicks([{ pos: picked }]);
        else if (picks.length === 1 && curve && isStraight(curve.kind)) {
          finish(buildPerpendicular(elements, picks[0].pos, curve));
        } else if (!repeated) {
          if (picks.length === 2) finish(buildPerpendicular(elements, picks[0].pos, [picks[1].pos, picked]));
          else setPicks([...picks, { pos: picked }]);
        }
        return;
      case 'circumcircle':
        if (repeated) return;
        if (picks.length === 2) finish(buildCircumcircle(elements, [picks[0].pos, picks[1].pos, picked]));
        else setPicks([...picks, { pos: picked }]);
        return;
      case 'intersect': {
        // Bấm đúng chỗ cắt nhau: lấy luôn giao điểm đó
        const crossing = picks.length === 0 ? crossingNear(visible, pos, CROSSING_REACH) : undefined;
        if (crossing) {
          finish(buildCrossings(elements, [crossing]));
          return;
        }
        const target = curveAt(pos, visible);
        if (!target) setPicks([]);
        else if (!picks[0]?.curve) setPicks([{ pos, curve: target }]);
        else finish(buildIntersection(elements, picks[0].curve, target));
        return;
      }
    }
  };

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (isEmulatedMouse(e)) return;
    if (e.evt && 'button' in e.evt && e.evt.button !== 0) return;
    const pos = getPointerPos(e);
    setCurrentPointer(pos);

    if (currentTool === 'select') {
      setHover(null);
      // Chạm chấm cam của đối tượng đang chọn: lấy giao điểm (giữ nguyên lựa chọn để lấy tiếp)
      const reach = e.evt.type.startsWith('touch') ? 18 : CROSSING_REACH;
      const marker = markers.find((m) => Math.hypot(m.x - pos.x, m.y - pos.y) <= reach / Math.min(1, zoom));
      if (marker) {
        const result = buildCrossings(elements, [marker]);
        if ('error' in result) onNotice?.(result.error);
        else onElementsChange(result.elements);
        return;
      }
      const targetId = targetIdOf(e.target, elements);
      if (targetId) {
        drag.begin(targetId, e);
      } else {
        onSelectIds([]);
        // Start selection rectangle
        setSelectionBox({ startX: pos.x, startY: pos.y, x: pos.x, y: pos.y, width: 0, height: 0 });
      }
      return;
    }

    if (currentTool === 'point') {
      commit(buildPoint(elements, pos));
      return;
    }

    if (currentTool === 'latex') {
      onOpenLatexDialog(pos);
      return;
    }

    if (isTwoPoint(currentTool)) {
      const first = pendingRef.current;
      if (first) {
        setPending(null);
        finishTwoPoint(currentTool, first.start, pos);
      } else {
        const start = snapPosition(pos, elements);
        setPending({ start: { x: start.x, y: start.y }, raw: pos, pressing: true });
      }
      return;
    }

    if (['midpoint', 'perpendicular', 'circumcircle', 'intersect'].includes(currentTool)) {
      handlePick(pos);
      return;
    }

    if (currentTool === 'angle') {
      // 1. Edge selection mode: Click to pick edge 1, then edge 2
      const clickedEdge = findEdgeAt(pos, view, 20);
      if (clickedEdge) {
        if (!selectedEdge1) {
          // Select Edge 1
          setSelectedEdge1(clickedEdge);
          setSelectedEdge1ClickPos(pos);
          setAngleClicks([]);
          return;
        } else {
          // Select Edge 2
          const isSameEdge =
            selectedEdge1.elementId === clickedEdge.elementId &&
            selectedEdge1.edgeIndex === clickedEdge.edgeIndex;
          if (!isSameEdge) {
            const res = getEdgesIntersectionAndArms(
              selectedEdge1,
              clickedEdge,
              selectedEdge1ClickPos || undefined,
              pos
            );
            if (res) {
              const newAngle: AngleElement = {
                id: newId('angle'),
                type: 'angle',
                vx: res.v.x,
                vy: res.v.y,
                p1x: res.p1.x,
                p1y: res.p1.y,
                p2x: res.p2.x,
                p2y: res.p2.y,
                size: 24,
                stroke: '#2563eb',
                strokeWidth: 1.5,
                strokeStyle: 'solid',
                fill: 'rgba(59, 130, 246, 0.2)',
                vertexId: res.v.id,
                p1Id: res.p1.id,
                p2Id: res.p2.id,
                groupId: res.v.id ? elements.find((e) => e.id === res.v.id)?.groupId : undefined,
              };
              onElementsChange([...elements, newAngle]);
              onSelectIds([newAngle.id]);
              setSelectedEdge1(null);
              setSelectedEdge1ClickPos(null);
              setHoveredEdge(null);
              setAngleClicks([]);
              return;
            }
          }
        }
      }

      // 2. Point selection mode fallback (3 clicks: P1 -> V -> P2)
      if (selectedEdge1) {
        // Cancel edge selection if clicked outside
        setSelectedEdge1(null);
        setSelectedEdge1ClickPos(null);
        return;
      }

      const clickedPt = elements.find(
        (el): el is PointElement =>
          el.type === 'point' && Math.hypot(el.x - pos.x, el.y - pos.y) < 20
      );
      const ptPos = clickedPt
        ? { x: clickedPt.x, y: clickedPt.y, id: clickedPt.id }
        : { x: pos.x, y: pos.y };

      const nextClicks = [...angleClicks, ptPos];

      if (nextClicks.length === 3) {
        const [p1, v, p2] = nextClicks;
        const d1 = Math.hypot(v.x - p1.x, v.y - p1.y);
        const d2 = Math.hypot(v.x - p2.x, v.y - p2.y);
        if (d1 > 2 && d2 > 2) {
          const newAngle: AngleElement = {
            id: newId('angle'),
            type: 'angle',
            vx: v.x,
            vy: v.y,
            p1x: p1.x,
            p1y: p1.y,
            p2x: p2.x,
            p2y: p2.y,
            size: 24,
            stroke: '#2563eb',
            strokeWidth: 1.5,
            strokeStyle: 'solid',
            fill: 'rgba(59, 130, 246, 0.2)',
            vertexId: v.id,
            p1Id: p1.id,
            p2Id: p2.id,
            groupId: v.id ? elements.find((e) => e.id === v.id)?.groupId : undefined,
          };
          onElementsChange([...elements, newAngle]);
          onSelectIds([newAngle.id]);
        }
        setAngleClicks([]);
      } else {
        setAngleClicks(nextClicks);
      }
      return;
    }

    if (currentTool === 'polygon') {
      // If clicking near first vertex, close polygon
      if (polygonVertices.length >= 6) {
        const firstX = polygonVertices[0];
        const firstY = polygonVertices[1];
        if (distance(pos.x, pos.y, firstX, firstY) < 18) {
          finishPolygon();
          return;
        }
      }
      const next = snapPosition(pos, elements);
      const n = polygonVertices.length;
      // Nhấp đúp để đóng hình không tạo thêm đỉnh trùng
      repeatedClickRef.current = n > 0 && distance(next.x, next.y, polygonVertices[n - 2], polygonVertices[n - 1]) < 6;
      if (repeatedClickRef.current) return;
      setPolygonVertices((prev) => [...prev, next.x, next.y]);
    }
  };

  // Handle mouse move
  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (isEmulatedMouse(e)) return;
    const pos = getPointerPos(e);
    setCurrentPointer(pos);

    if (currentTool === 'angle') {
      const edge = findEdgeAt(pos, view, 18);
      setHoveredEdge(edge);
    }

    // Gợi ý khi rê chuột (không áp dụng cho cảm ứng)
    if (currentTool === 'select') {
      const mouse = e.evt.type.startsWith('mouse');
      const id = mouse && !drag.dragging && !selectionBox ? targetIdOf(e.target, elements) : null;
      const stage = e.target.getStage();
      const pointer = stage?.getPointerPosition();
      setHover(id && pointer ? { id, x: pointer.x, y: pointer.y } : null);
    }

    // Update selection marquee box
    if (selectionBox && currentTool === 'select') {
      const sx = selectionBox.startX;
      const sy = selectionBox.startY;
      setSelectionBox({
        startX: sx,
        startY: sy,
        x: Math.min(sx, pos.x),
        y: Math.min(sy, pos.y),
        width: Math.abs(pos.x - sx),
        height: Math.abs(pos.y - sy),
      });
    }
  };

  // Handle mouse up
  const handleMouseUp = (e?: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (e && isEmulatedMouse(e)) return;
    // Select objects within selection marquee box
    if (selectionBox && currentTool === 'select') {
      if (selectionBox.width > 5 || selectionBox.height > 5) {
        const bx = selectionBox.x;
        const by = selectionBox.y;
        const bw = selectionBox.width;
        const bh = selectionBox.height;
        const inside = (x: number, y: number) => x >= bx && x <= bx + bw && y >= by && y <= by + bh;

        const insideIds = visibleElements(elements)
          .filter((el) => {
            if (el.type === 'point' || el.type === 'latex') return inside(el.x, el.y);
            if (el.type === 'segment' || el.type === 'line') return inside(el.x1, el.y1) || inside(el.x2, el.y2);
            if (el.type === 'circle') return inside(el.cx, el.cy);
            if (el.type === 'polygon') {
              return el.points.some((_, i) => i % 2 === 0 && inside(el.points[i], el.points[i + 1]));
            }
            if (el.type === 'function') {
              const box = getElementsBoundingBox([el], 0);
              return !!box && inside(box.minX + box.width / 2, box.minY + box.height / 2);
            }
            return inside(el.vx, el.vy);
          })
          .map((el) => el.id);

        onSelectIds(insideIds);
      }
      setSelectionBox(null);
      return;
    }

    const first = pendingRef.current;
    if (!first?.pressing || !isTwoPoint(currentTool)) return;
    const stage = e?.target.getStage();
    const end = (e && stage?.getPointerPosition() ? getPointerPos(e) : currentPointer) ?? first.raw;
    // Kéo đủ xa thì hoàn tất luôn, còn bấm tại chỗ thì chờ bấm điểm thứ hai
    if (Math.hypot(end.x - first.raw.x, end.y - first.raw.y) > 8) {
      setPending(null);
      finishTwoPoint(currentTool, first.start, end);
    } else {
      setPending({ ...first, pressing: false });
    }
  };

  // Finish polygon drawing
  const finishPolygon = () => {
    if (polygonVertices.length >= 6) {
      const vertices: Pos[] = [];
      for (let i = 0; i < polygonVertices.length; i += 2) {
        vertices.push({ x: polygonVertices[i], y: polygonVertices[i + 1] });
      }
      commit(buildPolygon(elements, vertices));
    }
    setPolygonVertices([]);
  };

  // Double click closes polygon
  const handleDblClick = () => {
    // Bấm nhanh hai đỉnh khác nhau cũng bị tính là nhấp đúp → chỉ đóng khi bấm đúp tại một chỗ
    if (currentTool === 'polygon' && repeatedClickRef.current) {
      finishPolygon();
    }
  };

  // Render preview while drawing
  const renderDrawingPreview = () => {
    if (pending && currentPointer && isTwoPoint(currentTool)) {
      const { x: ax, y: ay } = pending.start;
      const { x: bx, y: by } = snapPosition(currentPointer, view);
      const length = Math.hypot(bx - ax, by - ay);
      const dot = <KonvaCircle x={ax} y={ay} radius={5} fill="#2563eb" stroke="#ffffff" strokeWidth={1.5} />;
      if (length < 1) return <Group listening={false}>{dot}</Group>;
      const style = { stroke: '#2563eb', strokeWidth: 2, dash: [5, 5] };
      return (
        <Group listening={false}>
          {currentTool === 'circle' ? (
            <KonvaCircle x={ax} y={ay} radius={length} fill="rgba(59, 130, 246, 0.1)" {...style} />
          ) : (
            <KonvaLine
              points={
                currentTool === 'line' || currentTool === 'ray'
                  ? computeVisibleLine(
                      ax,
                      ay,
                      bx,
                      by,
                      dimensions.width / zoom,
                      dimensions.height / zoom,
                      currentTool === 'ray',
                    ).points
                  : [ax, ay, bx, by]
              }
              {...style}
            />
          )}
          {dot}
        </Group>
      );
    }
    if (currentTool === 'polygon' && polygonVertices.length > 0 && currentPointer) {
      const previewPoints = [...polygonVertices, currentPointer.x, currentPointer.y];
      return (
        <Group>
          <KonvaLine
            points={previewPoints}
            stroke="#2563eb"
            strokeWidth={2}
            dash={[4, 4]}
            fill="rgba(59, 130, 246, 0.15)"
            closed={polygonVertices.length >= 4}
          />
          {/* Start vertex circle indicator */}
          <KonvaCircle
            x={polygonVertices[0]}
            y={polygonVertices[1]}
            radius={7}
            fill="#2563eb"
            opacity={0.7}
          />
        </Group>
      );
    }
    if (currentTool === 'angle') {
      const previewNodes: React.ReactNode[] = [];

      // A. Edge 1 Selected Highlight
      if (selectedEdge1) {
        const midX = (selectedEdge1.x1 + selectedEdge1.x2) / 2;
        const midY = (selectedEdge1.y1 + selectedEdge1.y2) / 2;
        previewNodes.push(
          <Group key="selected-edge-1" listening={false}>
            {/* Outer glowing halo */}
            <KonvaLine
              points={[selectedEdge1.x1, selectedEdge1.y1, selectedEdge1.x2, selectedEdge1.y2]}
              stroke="#10b981"
              strokeWidth={9}
              opacity={0.65}
              lineCap="round"
            />
            {/* Core sharp line */}
            <KonvaLine
              points={[selectedEdge1.x1, selectedEdge1.y1, selectedEdge1.x2, selectedEdge1.y2]}
              stroke="#059669"
              strokeWidth={3}
              opacity={1}
              lineCap="round"
            />
            {/* Click dot on edge 1 */}
            {selectedEdge1ClickPos && (
              <KonvaCircle
                x={selectedEdge1ClickPos.x}
                y={selectedEdge1ClickPos.y}
                radius={5}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth={2}
              />
            )}
            {/* Label badge */}
            <KonvaText
              text={`Cạnh 1: ${selectedEdge1.label || 'Đã chọn'}`}
              x={midX + 8}
              y={midY - 14}
              fontSize={11}
              fontStyle="bold"
              fill="#065f46"
            />
          </Group>
        );
      }

      // B. Hovered Edge Highlight
      if (
        hoveredEdge &&
        (!selectedEdge1 ||
          selectedEdge1.elementId !== hoveredEdge.elementId ||
          selectedEdge1.edgeIndex !== hoveredEdge.edgeIndex)
      ) {
        const midX = (hoveredEdge.x1 + hoveredEdge.x2) / 2;
        const midY = (hoveredEdge.y1 + hoveredEdge.y2) / 2;
        previewNodes.push(
          <Group key="hovered-edge" listening={false}>
            {/* Outer halo */}
            <KonvaLine
              points={[hoveredEdge.x1, hoveredEdge.y1, hoveredEdge.x2, hoveredEdge.y2]}
              stroke="#f59e0b"
              strokeWidth={9}
              opacity={0.65}
              lineCap="round"
            />
            {/* Core line */}
            <KonvaLine
              points={[hoveredEdge.x1, hoveredEdge.y1, hoveredEdge.x2, hoveredEdge.y2]}
              stroke="#d97706"
              strokeWidth={3}
              opacity={1}
              lineCap="round"
            />
            {/* Label badge */}
            <KonvaText
              text={
                selectedEdge1
                  ? `Cạnh 2 (${hoveredEdge.label || ''}) - Click để tạo góc`
                  : `Click chọn cạnh ${hoveredEdge.label || ''}`
              }
              x={midX + 8}
              y={midY - 14}
              fontSize={11}
              fontStyle="bold"
              fill="#b45309"
            />
          </Group>
        );
      }

      // C. Live angle preview between selectedEdge1 and hoveredEdge
      if (
        selectedEdge1 &&
        hoveredEdge &&
        (selectedEdge1.elementId !== hoveredEdge.elementId ||
          selectedEdge1.edgeIndex !== hoveredEdge.edgeIndex)
      ) {
        const res = getEdgesIntersectionAndArms(
          selectedEdge1,
          hoveredEdge,
          selectedEdge1ClickPos || undefined,
          currentPointer || undefined
        );
        if (res) {
          const details = computeAngleDetails(
            res.v.x,
            res.v.y,
            res.p1.x,
            res.p1.y,
            res.p2.x,
            res.p2.y,
            24
          );
          previewNodes.push(
            <Group key="edge-angle-preview" listening={false}>
              {/* Sector fill preview tightly hugging both edges and vertex */}
              <KonvaLine
                points={details.fillPoints}
                closed={true}
                fill="rgba(59, 130, 246, 0.3)"
              />
              {/* Arc / box stroke preview */}
              <KonvaLine
                points={details.strokePoints}
                stroke="#2563eb"
                strokeWidth={2.5}
              />
              {/* Exact start point K1 on edge 1 */}
              <KonvaCircle
                x={details.k1.x}
                y={details.k1.y}
                radius={4.5}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
              {/* Exact end point K2 on edge 2 */}
              <KonvaCircle
                x={details.k2.x}
                y={details.k2.y}
                radius={4.5}
                fill="#f59e0b"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
              {/* Vertex V dot */}
              <KonvaCircle
                x={res.v.x}
                y={res.v.y}
                radius={5}
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth={2}
              />
              {/* Degree label */}
              <KonvaText
                text={details.isRightAngle ? '90° (Vuông)' : `${Math.round(details.degrees)}°`}
                x={details.labelPos.x}
                y={details.labelPos.y}
                fontSize={12}
                fontStyle="bold"
                fill="#1d4ed8"
              />
            </Group>
          );
        }
      }

      // D. Point-by-point preview if user is clicking points
      if (angleClicks.length === 1 && currentPointer) {
        const p1 = angleClicks[0];
        previewNodes.push(
          <Group key="pt-preview-1" listening={false}>
            <KonvaLine
              points={[p1.x, p1.y, currentPointer.x, currentPointer.y]}
              stroke="#2563eb"
              strokeWidth={1.5}
              dash={[4, 4]}
            />
            <KonvaCircle
              x={p1.x}
              y={p1.y}
              radius={6}
              fill="#bfdbfe"
              stroke="#2563eb"
              strokeWidth={2}
            />
          </Group>
        );
      }
      if (angleClicks.length === 2 && currentPointer) {
        const [p1, v] = angleClicks;
        const details = computeAngleDetails(
          v.x,
          v.y,
          p1.x,
          p1.y,
          currentPointer.x,
          currentPointer.y,
          24
        );
        previewNodes.push(
          <Group key="pt-preview-2" listening={false}>
            <KonvaLine
              points={details.fillPoints}
              closed={true}
              fill="rgba(59, 130, 246, 0.2)"
            />
            <KonvaLine
              points={details.strokePoints}
              stroke="#2563eb"
              strokeWidth={2}
            />
            <KonvaCircle x={p1.x} y={p1.y} radius={5} fill="#3b82f6" />
            <KonvaCircle x={v.x} y={v.y} radius={6} fill="#1d4ed8" stroke="#fff" strokeWidth={2} />
          </Group>
        );
      }

      if (previewNodes.length > 0) {
        return <Group>{previewNodes}</Group>;
      }
    }
    return null;
  };

  // Chấm xem trước tại chỗ sẽ đặt điểm, hút vào điểm / đường gần đó
  const renderGhostCursor = () => {
    if (!currentPointer || ['select', 'latex', 'angle', 'function', 'intersect'].includes(currentTool)) return null;
    const snap = snapPosition(currentPointer, view);
    const isNewPoint = !snap.hit?.startsWith('điểm');
    const label = currentTool === 'point' && isNewPoint ? getNextAvailableLabel(view) : '';
    return (
      <Group x={snap.x} y={snap.y} listening={false}>
        {snap.hit && (
          <KonvaCircle radius={11} stroke="#10b981" strokeWidth={1.5} dash={[3, 3]} fill="rgba(16, 185, 129, 0.18)" />
        )}
        <KonvaCircle radius={4} fill={snap.hit ? '#10b981' : 'rgba(37, 99, 235, 0.7)'} stroke="#ffffff" strokeWidth={1.5} />
        {(label || snap.hit) && (
          <KonvaText
            text={[label, snap.hit ? `(Hút: ${snap.hit})` : ''].filter(Boolean).join(' ')}
            x={9}
            y={-20}
            fontSize={12}
            fontStyle="italic bold"
            fontFamily="serif"
            fill={snap.hit ? '#059669' : 'rgba(37, 99, 235, 0.85)'}
          />
        )}
      </Group>
    );
  };

  const renderHighlights = () => {
    const size = { width: dimensions.width / zoom, height: dimensions.height / zoom };
    const nodes: React.ReactNode[] = [];
    const add = (key: string, id: string, edge?: number, color?: string) => {
      const element = view.find((el) => el.id === id);
      if (element) nodes.push(<HoverHalo key={key} element={element} elements={view} edge={edge} color={color} {...size} />);
    };
    if (currentTool === 'select' && hover && !drag.dragging) add('hover', hover.id);
    // Các đối tượng đã chọn cho công cụ nhiều bước
    picks.forEach((pick, i) => {
      if (pick.curve) add(`pick${i}`, pick.curve.id, pick.curve.edge, '#10b981');
      else {
        nodes.push(
          <KonvaCircle key={`pick${i}`} x={pick.pos.x} y={pick.pos.y} radius={9} stroke="#10b981" strokeWidth={2.5} listening={false} />,
        );
      }
    });
    // Đường sẽ được chọn nếu bấm
    const curveStep =
      currentTool === 'intersect' ||
      (currentTool === 'midpoint' && picks.length === 0) ||
      (currentTool === 'perpendicular' && picks.length === 1);
    if (curveStep && currentPointer && !snapPosition(currentPointer, view).hit?.startsWith('điểm')) {
      const curve = curveAt(currentPointer, view);
      const allowed =
        curve &&
        (currentTool === 'intersect' ||
          (isStraight(curve.kind) && !(currentTool === 'midpoint' && curve.kind === 'line')));
      if (curve && allowed) add('curve', curve.id, curve.edge, '#f59e0b');
    }
    return nodes;
  };

  const renderMarkers = () =>
    markers.map((m, i) => {
      const active = !!currentPointer && Math.hypot(m.x - currentPointer.x, m.y - currentPointer.y) <= CROSSING_REACH;
      return (
        <Group key={`cross${i}`} x={m.x} y={m.y} name="crossing-marker" listening={false}>
          <KonvaCircle radius={active ? 9 : 6} fill={active ? 'rgba(249, 115, 22, 0.35)' : '#ffffff'} stroke="#ea580c" strokeWidth={2} />
          <KonvaCircle radius={1.8} fill="#ea580c" />
        </Group>
      );
    });

  const hint = toolHint(currentTool, !!pending, picks);
  const tooltip = currentTool === 'select' && hover && !drag.dragging ? describeElement(hover.id, elements) : null;
  const onMarker =
    !!currentPointer && markers.some((m) => Math.hypot(m.x - currentPointer.x, m.y - currentPointer.y) <= CROSSING_REACH);
  const cursor =
    currentTool !== 'select' ? 'crosshair' : drag.dragging ? 'grabbing' : onMarker ? 'pointer' : hover ? 'grab' : 'default';
  const hasO = view.some((el) => el.type === 'point' && el.label?.trim().toUpperCase() === 'O' && !el.hidden);

  return (
    <div
      ref={containerRef}
      className="canvas-paper relative w-full h-full overflow-hidden cursor-crosshair select-none"
      style={{
        // Chặn trình duyệt điện thoại cuộn/phóng to trang khi đang vẽ bằng ngón tay
        touchAction: 'none',
        cursor,
      }}
      onMouseLeave={() => {
        setHover(null);
        setCurrentPointer(null);
      }}
    >
      <Stage
        ref={stageRef}
        width={dimensions.width}
        height={dimensions.height}
        scaleX={zoom}
        scaleY={zoom}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDblClick={handleDblClick}
        // Cảm ứng (điện thoại, máy tính bảng): dùng chung xử lý với chuột
        onTouchStart={handleMouseDown}
        onTouchMove={handleMouseMove}
        onTouchEnd={handleMouseUp}
        onDblTap={handleDblClick}
      >
        {/* Layer 1: Coordinate Grid & Axes */}
        <GridLayer
          showGrid={showGrid}
          showAxes={showAxes}
          width={dimensions.width / zoom}
          height={dimensions.height / zoom}
          hideOriginLabel={hasO}
        />

        {/* Layer 2: Main Geometry Shapes */}
        <Layer name="shapes-layer">
          <ElementShapes
            elements={view}
            selectedIds={selectedIds}
            width={dimensions.width / zoom}
            height={dimensions.height / zoom}
            globalLabelStyle={globalLabelStyle}
            onRenamePoint={(pt) => {
              if (currentTool === 'select') handleRenamePoint(pt);
            }}
            onEditLatex={onEditLatexElement}
            onEditFunction={(id) => {
              if (currentTool === 'select') onEditFunction?.(id);
            }}
          />

          {/* Active drawing rubber-band preview */}
          {renderDrawingPreview()}
          {renderGhostCursor()}
        </Layer>

        {/* Layer 3: gợi ý rê chuột và khung chọn */}
        <Layer name="helper-layer" listening={false}>
          {renderHighlights()}
          {renderMarkers()}

          {/* Marquee Selection Box */}
          {selectionBox && (
            <Rect
              x={selectionBox.x}
              y={selectionBox.y}
              width={selectionBox.width}
              height={selectionBox.height}
              fill="rgba(59, 130, 246, 0.12)"
              stroke="#3b82f6"
              strokeWidth={1}
              dash={[4, 4]}
            />
          )}
        </Layer>
      </Stage>

      {tooltip && hover && (
        <div
          className="pointer-events-none absolute z-10 max-w-64 rounded-lg bg-[#0f172a]/90 px-2.5 py-1.5 text-[#fff] shadow-lg"
          style={{
            left: Math.min(hover.x + 14, dimensions.width - 264),
            top: Math.min(hover.y + 16, dimensions.height - 64),
          }}
        >
          <div className="text-xs font-semibold">{tooltip.title}</div>
          <div className="text-[11px] text-[#cbd5e1]">{tooltip.hint}</div>
        </div>
      )}

      {hint && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-10 w-max max-w-[92%] -translate-x-1/2 rounded-full bg-[#0f172a]/80 px-3.5 py-1.5 text-center text-xs font-medium text-[#fff] shadow-md">
          {hint}
        </div>
      )}

      {/* Polygon in-progress notice */}
      {currentTool === 'polygon' && polygonVertices.length > 0 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg flex items-center gap-2 animate-bounce">
          <span>
            Click điểm tiếp theo hoặc click đúp / click điểm đầu để đóng đa giác ({polygonVertices.length / 2} đỉnh)
          </span>
          <button
            onClick={finishPolygon}
            className="bg-white text-blue-700 px-2 py-0.5 rounded-full text-[11px] font-bold hover:bg-blue-50"
          >
            Hoàn tất
          </button>
        </div>
      )}
    </div>
  );
};
