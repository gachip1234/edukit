/** Bảng vẽ trục thời gian: hiển thị SVG, thu phóng và chọn mốc */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import type { TimelineScene } from './layout';
import { sceneToSvg } from './svg';

export interface BoardProps {
  scene: TimelineScene;
  title: string;
  itemCount: number;
  selectedId: string | null;
  zoom: 'fit' | number;
  onZoomChange: (next: 'fit' | number) => void;
  onSelectItem: (id: string) => void;
  onClearSelection: () => void;
  onSwitchEven: () => void;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 1.2;

export const Board: React.FC<BoardProps> = ({
  scene,
  title,
  itemCount,
  selectedId,
  zoom,
  onZoomChange,
  onSelectItem,
  onClearSelection,
  onSwitchEven,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });

  // Đo kích thước khung nhìn; bỏ qua khi công cụ đang ẩn (kích thước bằng 0)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measureBox = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setBox({ width: w, height: h });
    };
    measureBox();
    const observer = new ResizeObserver(measureBox);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hasShapes = scene.shapes.length > 0;
  const baseSize = useMemo(() => {
    if (!hasShapes) return null;
    const { width, height } = sceneToSvg(scene);
    return { width, height };
  }, [scene, hasShapes]);

  const fitScale = useMemo(() => {
    if (!baseSize || baseSize.width <= 0 || baseSize.height <= 0 || box.width <= 0 || box.height <= 0) {
      return 1;
    }
    // Trừ đúng phần đệm của khung cuộn p-3 pb-18 (ngang: 24px, dọc: 12px trên + 72px dưới = 84px)
    const availWidth = Math.max(1, box.width - 24);
    const availHeight = Math.max(1, box.height - 84);
    const raw = Math.min(1.5, availWidth / baseSize.width, availHeight / baseSize.height);
    if (!Number.isFinite(raw) || raw <= 0) return 1;
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, raw));
  }, [baseSize, box.width, box.height]);

  const effectiveScale = zoom === 'fit' ? fitScale : zoom;

  const rendered = useMemo(() => {
    if (!hasShapes) return null;
    return sceneToSvg(scene, { scale: effectiveScale, selectedId });
  }, [scene, hasShapes, effectiveScale, selectedId]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target instanceof Element ? e.target : null;
    const hit = target?.closest('[data-item-id]');
    const id = hit?.getAttribute('data-item-id');
    if (id) {
      onSelectItem(id);
    } else {
      onClearSelection();
    }
  };

  const handleZoomOut = () => {
    onZoomChange(Math.max(MIN_ZOOM, effectiveScale / ZOOM_STEP));
  };

  const handleZoomIn = () => {
    onZoomChange(Math.min(MAX_ZOOM, effectiveScale * ZOOM_STEP));
  };

  const trimmedTitle = title.trim();
  const ariaLabel = trimmedTitle
    ? `Trục thời gian ${trimmedTitle}, ${itemCount} mốc`
    : `Trục thời gian, ${itemCount} mốc`;

  return (
    <main className="canvas-paper relative flex-1 min-w-0 min-h-[220px] short:min-h-0 flex flex-col overflow-hidden">
      {scene.warning && (
        <div
          role="status"
          className="shrink-0 z-10 mx-2 mt-2 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium flex flex-wrap items-center justify-between gap-2"
        >
          <span className="flex-1 min-w-0">{scene.warning}</span>
          <button
            type="button"
            onClick={onSwitchEven}
            className="shrink-0 h-11 px-3 rounded-xl bg-white border border-amber-300 text-amber-800 text-xs font-semibold hover:bg-amber-100"
          >
            Chia đều
          </button>
        </div>
      )}

      <div
        ref={viewportRef}
        onClick={handleCanvasClick}
        className="flex-1 min-h-0 overflow-auto flex p-3 pb-18"
      >
        {rendered ? (
          <div
            role="img"
            aria-label={ariaLabel}
            className="m-auto shrink-0 [&_[data-item-id]]:cursor-pointer"
            dangerouslySetInnerHTML={{ __html: rendered.svg }}
          />
        ) : (
          <div className="m-auto text-center px-6 py-8 max-w-sm">
            <p className="text-base font-bold" style={{ color: '#0f172a' }}>
              Chưa có mốc nào
            </p>
            <p className="mt-1.5 text-sm" style={{ color: '#475569' }}>
              Thêm mốc đầu tiên hoặc nhờ AI gợi ý.
            </p>
          </div>
        )}
      </div>

      {/* Cụm nút thu phóng nổi ở góc dưới phải */}
      <div className="absolute right-3 bottom-3 z-10 flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200 shadow-sm">
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Thu nhỏ"
          title="Thu nhỏ"
          className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange('fit')}
          title="Thu phóng vừa khung hình"
          className={`h-11 px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
            zoom === 'fit' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Vừa khung
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Phóng to"
          title="Phóng to"
          className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
      </div>
    </main>
  );
};
