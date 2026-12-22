/** Danh sách các mốc thời gian và điều khiển sắp xếp, xoá */
import React from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { SortMode, TimelineItem } from './model';
import { parseTime } from './time';

export interface ItemListProps {
  items: TimelineItem[];
  sortMode: SortMode;
  selectedId: string | null;
  onSortModeChange: (mode: SortMode) => void;
  onSelect: (item: TimelineItem) => void;
  onMove: (id: string, step: -1 | 1) => void;
  onRemove: (id: string) => void;
}

export const ItemList: React.FC<ItemListProps> = ({
  items,
  sortMode,
  selectedId,
  onSortModeChange,
  onSelect,
  onMove,
  onRemove,
}) => {
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2.5 min-h-11 px-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={sortMode === 'auto'}
          onChange={(e) => onSortModeChange(e.target.checked ? 'auto' : 'manual')}
          className="w-5 h-5 rounded border-slate-300 shrink-0"
        />
        <span className="text-xs font-semibold text-slate-700">Tự sắp xếp theo thời gian</span>
      </label>

      {items.length === 0 ? (
        <p className="py-6 px-3 text-center text-sm text-slate-500">
          Chưa có mốc nào. Bấm &quot;Thêm mốc&quot; hoặc dùng &quot;AI gợi ý&quot;.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((item, index) => {
            const selected = item.id === selectedId;
            const timeValid = parseTime(item.time).ok;
            return (
              <li
                key={item.id}
                className={`flex items-center gap-1 p-1 rounded-xl border transition-colors ${
                  selected
                    ? 'border-blue-300 bg-blue-50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="flex-1 min-w-0 min-h-11 px-2 py-1.5 rounded-lg text-left flex items-start gap-2"
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 mt-1"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-bold text-slate-900 truncate">
                      {item.time}
                    </span>
                    <span className="block text-xs text-slate-700 truncate">{item.name}</span>
                    {!timeValid && (
                      <span className="block text-xs text-amber-700 mt-0.5">
                        Chưa đọc được thời gian
                      </span>
                    )}
                  </span>
                </button>

                <div className="shrink-0 flex items-center">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMove(item.id, -1)}
                    aria-label={`Đưa mốc ${item.name} lên`}
                    title="Đưa lên"
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === items.length - 1}
                    onClick={() => onMove(item.id, 1)}
                    aria-label={`Đưa mốc ${item.name} xuống`}
                    title="Đưa xuống"
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Xoá mốc ${item.name}`}
                    title="Xoá mốc"
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
