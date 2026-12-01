/** Quầng sáng quanh đối tượng đang được rê chuột / đang được chọn làm đầu vào dựng hình */
import React from 'react';
import { Circle as KonvaCircle, Line as KonvaLine } from 'react-konva';
import type { GeoElement } from '../../types/geometry';
import { graphGeometry } from '../../utils/functionGraph';
import { computeAngleDetails } from '../../utils/mathUtils';

interface HoverHaloProps {
  element: GeoElement;
  elements: GeoElement[];
  /** Cạnh cụ thể của đa giác */
  edge?: number;
  width: number;
  height: number;
  color?: string;
}

export const HoverHalo: React.FC<HoverHaloProps> = ({ element: el, elements, edge, width, height, color = '#3b82f6' }) => {
  const line = { stroke: color, strokeWidth: 9, opacity: 0.25, lineCap: 'round', lineJoin: 'round', listening: false } as const;
  switch (el.type) {
    case 'point':
      return <KonvaCircle x={el.x} y={el.y} radius={11} fill={color} opacity={0.22} listening={false} />;
    case 'segment':
      return <KonvaLine points={[el.x1, el.y1, el.x2, el.y2]} {...line} />;
    case 'line': {
      // Phần kéo dài đủ xa theo phương của đường (vùng nhìn thấy)
      const reach = (width + height) / Math.max(1, Math.hypot(el.x2 - el.x1, el.y2 - el.y1));
      const back = el.isRay ? 0 : -reach;
      const at = (t: number) => [el.x1 + t * (el.x2 - el.x1), el.y1 + t * (el.y2 - el.y1)];
      return <KonvaLine points={[...at(back), ...at(reach)]} {...line} />;
    }
    case 'circle':
      return <KonvaCircle x={el.cx} y={el.cy} radius={el.radius} {...line} />;
    case 'polygon': {
      if (edge === undefined) return <KonvaLine points={el.points} closed {...line} />;
      const j = (edge + 1) % (el.points.length / 2);
      return (
        <KonvaLine points={[el.points[2 * edge], el.points[2 * edge + 1], el.points[2 * j], el.points[2 * j + 1]]} {...line} />
      );
    }
    case 'angle':
    case 'right_angle': {
      const d = computeAngleDetails(el.vx, el.vy, el.p1x, el.p1y, el.p2x, el.p2y, el.size || 24, el.arcType || 'single');
      return <KonvaLine points={d.strokePoints} {...line} />;
    }
    case 'function':
      return (
        <>
          {graphGeometry(el, elements).branches.map((points, i) => (
            <KonvaLine key={i} points={points} {...line} />
          ))}
        </>
      );
    default:
      return null;
  }
};
