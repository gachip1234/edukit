import type Konva from 'konva';
import type { GeoElement } from '../types/geometry';
import { getElementsBoundingBox } from './mathUtils';

export interface ExportResult {
  success: boolean;
  message: string;
  blob?: Blob;
  dataUrl?: string;
}

/**
 * Exports Konva Stage to transparent PNG (capped size) and writes directly to clipboard
 */
export async function copyStageToClipboard(
  stage: Konva.Stage,
  elements: GeoElement[],
  selectedIds: string[] = [],
  mode: 'all' | 'selection' = 'all',
  writeClipboard = true
): Promise<ExportResult> {
  try {
    const targetElements =
      mode === 'selection' && selectedIds.length > 0
        ? elements.filter((el) => selectedIds.includes(el.id))
        : elements;

    if (targetElements.length === 0) {
      return {
        success: false,
        message: mode === 'selection'
          ? 'Chưa chọn đối tượng nào để sao chép!'
          : 'Bản vẽ đang trống, không có đối tượng để sao chép!',
      };
    }

    const bbox = getElementsBoundingBox(targetElements, 24);
    if (!bbox) {
      return {
        success: false,
        message: 'Không tính được kích thước vùng xuất ảnh!',
      };
    }

    // Hide grid layer, transformer, selection highlights if any
    const gridLayer = stage.findOne('.grid-layer');
    const helperLayer = stage.findOne('.helper-layer');
    const transformer = stage.findOne('Transformer');

    const wasGridVisible = gridLayer ? gridLayer.visible() : true;
    const wasHelperVisible = helperLayer ? helperLayer.visible() : true;
    const wasTransformerVisible = transformer ? transformer.visible() : true;

    if (gridLayer) gridLayer.visible(false);
    if (helperLayer) helperLayer.visible(false);
    if (transformer) transformer.visible(false);

    // If exporting selection only, temporarily hide non-selected shapes
    const hiddenNodes: Konva.Node[] = [];
    if (mode === 'selection' && selectedIds.length > 0) {
      elements.forEach((el) => {
        if (!selectedIds.includes(el.id)) {
          // Không chọn điểm thì tên điểm cũng ẩn theo
          const ids = el.type === 'point' ? [el.id, `label-${el.id}`] : [el.id];
          ids.forEach((id) => {
            const node = stage.findOne(`#${id}`);
            if (node && node.visible() && !selectedIds.includes(id)) {
              node.visible(false);
              hiddenNodes.push(node);
            }
          });
        }
      });
    }

    if (mode === 'selection' && selectedIds.length > 0) {
      stage.find('.extension').forEach((node) => {
        const points: string[] = node.getAttr('pointIds') ?? [];
        const kept = selectedIds.includes(node.getAttr('sourceId')) && points.some((id) => selectedIds.includes(id));
        if (!kept && node.visible()) {
          node.visible(false);
          hiddenNodes.push(node);
        }
      });
    }

    // Trên màn hình điểm kéo được tô xanh; ảnh xuất dùng đúng màu của điểm
    const dots = stage.find('.point-dot').map((node) => {
      const dot = node as Konva.Circle;
      const screen = dot.fill();
      dot.fill(dot.getAttr('exportFill'));
      return () => dot.fill(screen);
    });

    stage.batchDraw();

    // Word (Windows) chokes on very large clipboard bitmaps, so cap the size.
    const MAX_SIDE = 2400;
    const MAX_PIXELS = 4_000_000;
    let pixelRatio = 2;
    pixelRatio = Math.min(pixelRatio, MAX_SIDE / Math.max(bbox.width, bbox.height));
    pixelRatio = Math.min(pixelRatio, Math.sqrt(MAX_PIXELS / (bbox.width * bbox.height)));
    pixelRatio = Math.max(0.5, pixelRatio);

    let rawCanvas: HTMLCanvasElement;
    try {
      rawCanvas = stage.toCanvas({
        x: bbox.minX,
        y: bbox.minY,
        width: bbox.width,
        height: bbox.height,
        pixelRatio,
      });
    } finally {
      // Restore visibility
      if (gridLayer) gridLayer.visible(wasGridVisible);
      if (helperLayer) helperLayer.visible(wasHelperVisible);
      if (transformer) transformer.visible(wasTransformerVisible);
      hiddenNodes.forEach((node) => node.visible(true));
      dots.forEach((restore) => restore());
      stage.batchDraw();
    }

    const out = rawCanvas; // keep transparent background

    const dataUrl = out.toDataURL('image/png');
    const blobPromise = new Promise<Blob>((resolve, reject) => {
      out.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh PNG'))), 'image/png');
    });

    const filename = `hinh-hoc-${Date.now()}.png`;
    const okMessage = mode === 'selection'
      ? 'Đã sao chép vùng chọn (PNG trong suốt) — mở Word và nhấn Ctrl+V để dán.'
      : 'Đã sao chép hình vẽ (PNG trong suốt) — mở Word và nhấn Ctrl+V để dán.';

    if (!writeClipboard) {
      return { success: true, message: 'Đã tạo ảnh PNG', blob: await blobPromise, dataUrl };
    }

    if (navigator.clipboard && typeof window.ClipboardItem !== 'undefined') {
      try {
        // Hand the Promise to ClipboardItem synchronously so Safari keeps the
        // user-gesture permission.
        const item = new ClipboardItem({ 'image/png': blobPromise });
        await navigator.clipboard.write([item]);
        return { success: true, message: okMessage, blob: await blobPromise, dataUrl };
      } catch (clipErr) {
        console.warn('Clipboard image write failed, falling back to download', clipErr);
      }
    }

    // Fallback: download image if clipboard write is blocked/unsupported
    downloadDataUrl(dataUrl, filename);
    return {
      success: true,
      message: 'Trình duyệt không cho chép ảnh trực tiếp — đã tải file PNG về, hãy chèn vào Word bằng Insert → Pictures.',
      blob: await blobPromise,
      dataUrl,
    };
  } catch (err: any) {
    console.error('Export error:', err);
    return {
      success: false,
      message: `Lỗi khi xuất ảnh: ${err.message || 'Không thể tạo ảnh'}`,
    };
  }
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
