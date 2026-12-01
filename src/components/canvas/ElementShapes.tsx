/** Vẽ các đối tượng hình học lên bảng (chỉ hiển thị — kéo thả do useElementDrag lo) */
import React, { useEffect, useState } from 'react';
import {
  Circle as KonvaCircle,
  Group,
  Image as KonvaImage,
  Line as KonvaLine,
  Rect,
  Text as KonvaText,
} from 'react-konva';
import type { FunctionElement, GeoElement, GlobalLabelStyle, LatexElement, PointElement } from '../../types/geometry';
import { computeBindings, isSlider } from '../../utils/dynamicGeometry';
import { EXTENSION_DASH, extensionLines } from '../../utils/extensions';
import { formulaSize, graphGeometry } from '../../utils/functionGraph';
import { renderLatexToImage } from '../../utils/latexRenderer';
import { TABLE_FONT } from '../../utils/valueTable';
import { computeTickMarks, computeVisibleLine, lineExtentPoints } from '../../utils/lineLabels';
import { computeAngleDetails, computeSmartPointLabelOffset, getDashArray } from '../../utils/mathUtils';
import { LatexShape } from '../LatexShape';

const SELECTED = '#2563eb';
/** Điểm kéo được (tự do / trượt) hiện màu xanh trên màn hình; khi xuất ảnh trả về màu gốc */
const MOVABLE_COLOR = '#2563eb';
const DEFAULT_POINT_COLOR = '#0f172a';

interface ElementShapesProps {
  elements: GeoElement[];
  selectedIds: string[];
  /** Kích thước vùng nhìn thấy (đơn vị bảng vẽ) */
  width: number;
  height: number;
  globalLabelStyle?: GlobalLabelStyle;
  onRenamePoint: (pt: PointElement) => void;
  onEditLatex?: (el: LatexElement) => void;
  onEditFunction?: (id: string) => void;
}

/** Công thức hàm số dựng bằng KaTeX, căn giữa theo chiều dọc tại (x, middle) */
const Formula: React.FC<{
  id: string;
  latex: string;
  color: string;
  x: number;
  y: number;
  height: number;
  onEdit: () => void;
}> = ({ id, latex, color, x, y, height, onEdit }) => {
  const [image, setImage] = useState<{ img: HTMLImageElement; width: number; height: number } | null>(null);
  const size = formulaSize();
  useEffect(() => {
    let cancelled = false;
    renderLatexToImage(latex, size, color).then((r) => {
      const img = new window.Image();
      img.onload = () => {
        if (!cancelled) setImage({ img, width: r.width, height: r.height });
      };
      img.src = r.dataUrl;
    });
    return () => {
      cancelled = true;
    };
  }, [latex, size, color]);
  if (!image) return null;
  return (
    <Group id={id} x={x} y={y + (height - image.height) / 2} onDblClick={onEdit} onDblTap={onEdit}>
      <KonvaImage image={image.img} width={image.width} height={image.height} />
    </Group>
  );
};

const FunctionShape: React.FC<{
  el: FunctionElement;
  elements: GeoElement[];
  selected: boolean;
  onEdit: () => void;
}> = ({ el, elements, selected, onEdit }) => {
  const graph = graphGeometry(el, elements);
  const { axes } = graph;
  const axisProps = { stroke: '#475569', strokeWidth: 1.3, hitStrokeWidth: 10 };
  const textProps = { fontFamily: 'serif', fill: '#334155', listening: false };
  return (
    <Group id={el.id}>
      {axes && (
        <>
          <KonvaLine points={[axes.left, el.oy, axes.right, el.oy]} {...axisProps} />
          <KonvaLine points={[axes.right - 9, el.oy - 4, axes.right, el.oy, axes.right - 9, el.oy + 4]} {...axisProps} />
          <KonvaLine points={[el.ox, axes.bottom, el.ox, axes.top]} {...axisProps} />
          <KonvaLine points={[el.ox - 4, axes.top + 9, el.ox, axes.top, el.ox + 4, axes.top + 9]} {...axisProps} />
          <KonvaText text="x" x={axes.right - 6} y={el.oy + 6} fontSize={15} fontStyle="italic bold" {...textProps} />
          <KonvaText text="y" x={el.ox + 9} y={axes.top - 4} fontSize={15} fontStyle="italic bold" {...textProps} />
          {axes.xTicks.map((t) => (
            <KonvaLine key={`x${t.value}`} points={[t.x, t.y - 3, t.x, t.y + 3]} stroke="#475569" strokeWidth={1} listening={false} />
          ))}
          {axes.yTicks.map((t) => (
            <KonvaLine key={`y${t.value}`} points={[t.x - 3, t.y, t.x + 3, t.y]} stroke="#475569" strokeWidth={1} listening={false} />
          ))}
        </>
      )}
      {/* Nét đứt dóng từ các điểm của bảng giá trị xuống hai trục */}
      {graph.marks.map((m, i) =>
        m.guides.map((line, j) => (
          <KonvaLine key={`g${i}-${j}`} points={line} stroke="#64748b" strokeWidth={1.2} dash={[4, 4]} listening={false} />
        )),
      )}
      {graph.axisValues.map((v) => (
        <KonvaText key={`v${v.x},${v.y}`} text={v.text} x={v.x - 24} y={v.y - 5.5} width={48} align="center" fontSize={11} {...textProps} />
      ))}
      {graph.branches.map((points, i) => (
        <KonvaLine
          key={i}
          points={points}
          stroke={selected ? SELECTED : el.stroke}
          strokeWidth={selected ? el.strokeWidth + 1.5 : el.strokeWidth}
          dash={getDashArray(el.strokeStyle, el.strokeWidth)}
          lineJoin="round"
          hitStrokeWidth={14}
        />
      ))}
      {graph.endpoints.map((p, i) => (
        <KonvaCircle key={`end${i}`} x={p.x} y={p.y} radius={3.5} fill={el.stroke} listening={false} />
      ))}
      {graph.marks.map((m, i) => (
        <KonvaCircle key={`m${i}`} x={m.x} y={m.y} radius={3.5} fill={el.stroke} stroke="#ffffff" strokeWidth={1} listening={false} />
      ))}
      {graph.table && (
        <Group id={`table-${el.id}`} onDblClick={onEdit} onDblTap={onEdit}>
          {graph.table.cells.map((c) => (
            <React.Fragment key={`${c.x},${c.y}`}>
              <Rect x={c.x} y={c.y} width={c.width} height={c.height} fill={c.header ? '#f1f5f9' : '#ffffff'} stroke="#475569" strokeWidth={1} />
              <KonvaText
                text={c.text}
                x={c.x}
                y={c.y}
                width={c.width}
                height={c.height}
                align="center"
                verticalAlign="middle"
                fontSize={TABLE_FONT}
                fontFamily="serif"
                fontStyle={c.header ? 'italic bold' : 'normal'}
                fill="#0f172a"
                listening={false}
              />
            </React.Fragment>
          ))}
        </Group>
      )}
      {graph.formula && (
        <Formula id={`formula-${el.id}`} color={el.stroke} onEdit={onEdit} {...graph.formula} />
      )}
    </Group>
  );
};

export const ElementShapes: React.FC<ElementShapesProps> = ({
  elements,
  selectedIds,
  width,
  height,
  globalLabelStyle,
  onRenamePoint,
  onEditLatex,
  onEditFunction,
}) => {
  const bindings = computeBindings(elements);
  const byId = new Map(elements.map((e) => [e.id, e]));
  const shown = elements.filter((e) => !e.hidden);

  const renderShape = (el: GeoElement) => {
    const isSelected = selectedIds.includes(el.id);
    const dash = getDashArray(el.strokeStyle, el.strokeWidth);
    const stroke = isSelected ? SELECTED : el.stroke;
    const strokeWidth = isSelected ? el.strokeWidth + 1.5 : el.strokeWidth;

    switch (el.type) {
      case 'segment': {
        // Ký hiệu đoạn bằng nhau (gạch nhỏ ở giữa đoạn)
        // Nếu giữa đoạn đã có một điểm (vd: trung điểm M trên AB) thì không vẽ gạch đè lên điểm đó
        const midX = (el.x1 + el.x2) / 2;
        const midY = (el.y1 + el.y2) / 2;
        const pointAtMiddle = shown.some((p) => p.type === 'point' && Math.hypot(p.x - midX, p.y - midY) < 10);
        const tickLines = el.ticks && !pointAtMiddle ? computeTickMarks(el.x1, el.y1, el.x2, el.y2, el.ticks) : [];
        return (
          <React.Fragment key={el.id}>
            {tickLines.map((pts, i) => (
              <KonvaLine key={`${el.id}-tick${i}`} points={pts} stroke={el.stroke} strokeWidth={1.6} listening={false} />
            ))}
            <KonvaLine
              id={el.id}
              points={[el.x1, el.y1, el.x2, el.y2]}
              stroke={stroke}
              strokeWidth={strokeWidth}
              dash={dash}
              hitStrokeWidth={16}
            />
          </React.Fragment>
        );
      }

      case 'line': {
        // Đường thẳng / tia vẽ vừa đủ: qua các điểm trên nó và cắt các đối tượng khác thêm một đoạn ngắn
        const visible = computeVisibleLine(
          el.x1,
          el.y1,
          el.x2,
          el.y2,
          width,
          height,
          Boolean(el.isRay),
          lineExtentPoints(el, shown),
        );
        const lineLabelProps = {
          fontSize: globalLabelStyle?.fontSize || 15,
          fontFamily: globalLabelStyle?.fontFamily || 'serif',
          fontStyle: globalLabelStyle?.fontStyle || 'italic bold',
          fill: globalLabelStyle?.color || el.stroke || '#0f172a',
          listening: false,
        };
        return (
          <React.Fragment key={el.id}>
            {/* Nhãn tia / đường thẳng (Ox, xy, d...) */}
            {el.endLabel?.trim() && (
              <KonvaText x={visible.end.x} y={visible.end.y} text={el.endLabel.trim()} {...lineLabelProps} />
            )}
            {!el.isRay && el.startLabel?.trim() && visible.start && (
              <KonvaText x={visible.start.x} y={visible.start.y} text={el.startLabel.trim()} {...lineLabelProps} />
            )}
            <KonvaLine
              id={el.id}
              points={visible.points}
              stroke={stroke}
              strokeWidth={strokeWidth}
              dash={dash}
              hitStrokeWidth={16}
            />
          </React.Fragment>
        );
      }

      case 'circle':
        return (
          <KonvaCircle
            key={el.id}
            id={el.id}
            x={el.cx}
            y={el.cy}
            radius={el.radius}
            stroke={stroke}
            strokeWidth={strokeWidth}
            // Không tô thì bấm vào lòng đường tròn không chọn nhầm đường tròn
            fill={el.fill && el.fill !== 'transparent' ? el.fill : undefined}
            dash={dash}
            hitStrokeWidth={16}
          />
        );

      case 'polygon':
        return (
          <KonvaLine
            key={el.id}
            id={el.id}
            points={el.points}
            closed={el.closed}
            fill={el.fill && el.fill !== 'transparent' ? el.fill : undefined}
            stroke={stroke}
            strokeWidth={strokeWidth}
            dash={dash}
            hitStrokeWidth={16}
          />
        );

      case 'angle':
      case 'right_angle': {
        const details = computeAngleDetails(
          el.vx,
          el.vy,
          el.p1x,
          el.p1y,
          el.p2x,
          el.p2y,
          el.size || 24,
          el.arcType || 'single',
        );
        return (
          <Group key={el.id}>
            {/* Angle sector / square fill */}
            {el.fill && el.fill !== 'transparent' && details.fillPoints.length > 0 && (
              <KonvaLine
                id={`${el.id}-fill`}
                points={details.fillPoints}
                closed={true}
                fill={isSelected ? 'rgba(59, 130, 246, 0.35)' : el.fill}
                listening={false}
              />
            )}
            {/* Primary Angle arc or right angle corner line */}
            <KonvaLine
              id={el.id}
              points={details.strokePoints}
              stroke={stroke}
              strokeWidth={strokeWidth}
              dash={dash}
              hitStrokeWidth={16}
            />
            {/* Extra parallel arcs or tick marks for diverse styles (nét đôi, nét ba, nét gạch) */}
            {details.extraStrokeLines?.map((pts, idx) => (
              <KonvaLine
                key={`${el.id}-extra-${idx}`}
                points={pts}
                stroke={stroke}
                strokeWidth={strokeWidth}
                dash={dash}
                listening={false}
              />
            ))}
            {/* When selected: show anchor dots at k1 on arm 1 and k2 on arm 2 */}
            {isSelected && (
              <Group listening={false}>
                {[details.k1, details.k2].map((k, i) => (
                  <KonvaCircle key={i} x={k.x} y={k.y} radius={3.5} fill={SELECTED} stroke="#ffffff" strokeWidth={1.5} />
                ))}
              </Group>
            )}
          </Group>
        );
      }

      case 'function':
        return (
          <FunctionShape
            key={el.id}
            el={el}
            elements={shown}
            selected={isSelected}
            onEdit={() => onEditFunction?.(el.id)}
          />
        );

      case 'latex':
        return (
          <LatexShape key={el.id} element={el} isSelected={isSelected} onDoubleClick={() => onEditLatex?.(el)} />
        );

      default:
        return null;
    }
  };

  const renderPoint = (el: PointElement) => {
    const isSelected = selectedIds.includes(el.id);
    const movable = !el.def || isSlider(el, byId, bindings);
    const color = movable && el.stroke === DEFAULT_POINT_COLOR ? MOVABLE_COLOR : el.stroke;
    return (
      <Group
        key={el.id}
        id={el.id}
        x={el.x}
        y={el.y}
        onDblClick={() => onRenamePoint(el)}
        onDblTap={() => onRenamePoint(el)}
      >
        <KonvaCircle
          name="point-dot"
          exportFill={el.stroke}
          radius={el.radius}
          fill={color}
          stroke={isSelected ? '#f59e0b' : '#ffffff'}
          strokeWidth={isSelected ? 3 : 1.5}
          hitStrokeWidth={12}
          shadowColor="rgba(0,0,0,0.2)"
          shadowBlur={isSelected ? 6 : 2}
        />
      </Group>
    );
  };

  const renderLabel = (el: PointElement) => {
    if (!el.label) return null;
    const isSelected = selectedIds.includes('label-' + el.id);
    const offset = computeSmartPointLabelOffset(el, shown);
    const fSize = el.labelFontSize || globalLabelStyle?.fontSize || 15;
    return (
      <Group
        key={'label-' + el.id}
        id={'label-' + el.id}
        x={el.x + offset.x}
        y={el.y + offset.y}
        onDblClick={() => onRenamePoint(el)}
        onDblTap={() => onRenamePoint(el)}
      >
        {/* Selection Halo Box */}
        {isSelected && (
          <Rect
            x={-3}
            y={-2}
            width={Math.max(18, el.label.length * (fSize * 0.72) + 6)}
            height={fSize + 4}
            stroke={SELECTED}
            strokeWidth={1.5}
            dash={[3, 3]}
            fill="rgba(37, 99, 235, 0.12)"
            cornerRadius={3}
            listening={false}
          />
        )}
        <KonvaText
          text={el.label}
          fontSize={fSize}
          fontStyle={el.labelFontStyle || globalLabelStyle?.fontStyle || 'italic bold'}
          fontFamily={el.labelFontFamily || globalLabelStyle?.fontFamily || 'serif'}
          fill={isSelected ? SELECTED : el.labelColor || globalLabelStyle?.color || el.stroke || '#0f172a'}
        />
      </Group>
    );
  };

  const points = shown.filter((e): e is PointElement => e.type === 'point');
  return (
    <>
      {/* Phần kéo dài nét đứt tới giao điểm / chân đường cao nằm ngoài đoạn */}
      {extensionLines(elements).map((ext, i) => (
        <KonvaLine
          key={`extension-${i}`}
          name="extension"
          // Xuất riêng phần đang chọn: chỉ giữ khi cả đối tượng được kéo dài và điểm đều được chọn
          sourceId={ext.sourceId}
          pointIds={ext.pointIds}
          points={ext.points}
          stroke={ext.stroke}
          strokeWidth={ext.width}
          dash={EXTENSION_DASH}
          listening={false}
        />
      ))}
      {shown.filter((e) => e.type !== 'point').map(renderShape)}
      {/* Điểm và tên điểm luôn nằm trên các đường */}
      {points.map(renderPoint)}
      {points.map(renderLabel)}
    </>
  );
};
