/**
 * Kéo thả trên bảng vẽ. Thay cho kéo thả mặc định của Konva: mỗi lần con trỏ nhúc nhích,
 * hình được tính lại từ trạng thái lúc bắt đầu nên mọi đối tượng phụ thuộc cập nhật tức thì.
 */
import { useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import type { GeoElement } from '../../types/geometry';
import { computeBindings, moveSelection, ownerId } from '../../utils/dynamicGeometry';
import { findSnapTarget, snapCoordinate } from '../../utils/mathUtils';

interface DragOptions {
  elements: GeoElement[];
  onElementsChange: (elements: GeoElement[]) => void;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  zoom: number;
  snapToGrid: boolean;
  wholeGroup: boolean;
}

/** Mã đối tượng (hoặc `label-…`, `table-…`, `formula-…`) chứa nút Konva được bấm */
export function targetIdOf(node: Konva.Node, elements: GeoElement[]): string | null {
  for (let current: Konva.Node | null = node; current; current = current.getParent()) {
    const id = current.id();
    if (!id) continue;
    if (elements.some((e) => e.id === ownerId(id))) return id;
  }
  return null;
}

/** Điểm đứng một mình được thả gần đoạn thẳng / đường tròn thì gắn vào đó */
function attachLonePoint(before: GeoElement[], after: GeoElement[], id: string): GeoElement[] {
  const point = before.find((e) => e.id === id);
  if (point?.type !== 'point' || point.def || point.attachedTo) return after;
  const used =
    [...computeBindings(before).values()].some((ids) => ids.includes(id)) ||
    before.some((e) => e.id !== id && 'def' in e && JSON.stringify(e.def ?? '').includes(`"${id}"`));
  if (used) return after;
  const now = after.find((e) => e.id === id);
  if (now?.type !== 'point') return after;
  const snap = findSnapTarget(now, after.filter((e) => !e.hidden), 10, id);
  if (!snap) return after;
  return after.map((e) =>
    e.id === id ? { ...now, x: snap.x, y: snap.y, attachedTo: snap.attachedTo, constraintMode: 'attached' as const } : e,
  );
}

export function useElementDrag(options: DragOptions) {
  const [draft, setDraft] = useState<GeoElement[] | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopRef.current?.(), []);

  const begin = (targetId: string, e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const stage = e.target.getStage();
    if (!stage || stopRef.current) return;
    const touch = 'touches' in e.evt;
    if (!touch && (e.evt as MouseEvent).button !== 0) return;

    const { elements, selectedIds, onSelectIds, onElementsChange, zoom, snapToGrid, wholeGroup } = options;
    const toggle = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
    // Bấm vào bảng giá trị / công thức là chọn đồ thị, nhưng kéo thì chỉ dời phần đó
    const part = /^(table|formula)-/.test(targetId);
    const selectId = part ? ownerId(targetId) : targetId;
    const selected = !part && selectedIds.includes(targetId);
    if (!toggle && !selectedIds.includes(selectId)) onSelectIds([selectId]);
    const ids = selected ? selectedIds : [targetId];

    const clientOf = (event: MouseEvent | TouchEvent) => {
      if (!('touches' in event)) return { x: event.clientX, y: event.clientY };
      const t = event.touches[0] ?? event.changedTouches[0];
      return { x: t.clientX, y: t.clientY };
    };
    const start = clientOf(e.evt);
    let moved = false;
    let latest: GeoElement[] | null = null;

    const onMove = (event: MouseEvent | TouchEvent) => {
      const now = clientOf(event);
      if (!moved) {
        if (Math.hypot(now.x - start.x, now.y - start.y) < (touch ? 6 : 3)) return;
        moved = true;
        if (!selected) onSelectIds([selectId]);
      }
      let dx = (now.x - start.x) / zoom;
      let dy = (now.y - start.y) / zoom;
      const first = elements.find((el) => el.id === ids[0]);
      if (snapToGrid && ids.length === 1 && first?.type === 'point') {
        dx = snapCoordinate(first.x + dx, 25) - first.x;
        dy = snapCoordinate(first.y + dy, 25) - first.y;
      }
      latest = moveSelection(elements, ids, dx, dy, wholeGroup || event.shiftKey);
      setDraft(latest);
    };

    const stop = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
      window.removeEventListener('touchcancel', onCancel);
      window.removeEventListener('blur', onCancel);
      stopRef.current = null;
      setDraft(null);
    };
    const onCancel = () => stop();
    const onUp = () => {
      if (moved && latest) {
        const result = ids.length === 1 && !wholeGroup && !toggle && !part ? attachLonePoint(elements, latest, ids[0]) : latest;
        onElementsChange(result);
      } else if (!moved && toggle) {
        // Shift / Ctrl + bấm: thêm hoặc bỏ khỏi vùng chọn
        onSelectIds(
          selectedIds.includes(selectId) ? selectedIds.filter((id) => id !== selectId) : [...selectedIds, selectId],
        );
      }
      stop();
    };

    if (touch) {
      window.addEventListener('touchmove', onMove);
      window.addEventListener('touchend', onUp);
      window.addEventListener('touchcancel', onCancel);
    } else {
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }
    window.addEventListener('blur', onCancel);
    stopRef.current = stop;
  };

  return { draft, begin, dragging: draft !== null };
}
