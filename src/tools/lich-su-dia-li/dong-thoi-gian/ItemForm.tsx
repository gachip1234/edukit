/** Biểu mẫu thêm hoặc sửa một mốc thời gian */
import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { COLORS, LIMITS, MAX_ITEMS, draftError, type ItemDraft } from './model';
import { parseTime } from './time';

export interface ItemFormProps {
  draft: ItemDraft;
  isEditing: boolean;
  itemCount: number;
  onChange: (next: ItemDraft) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

const inputClass =
  'w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400';

export const ItemForm: React.FC<ItemFormProps> = ({
  draft,
  isEditing,
  itemCount,
  onChange,
  onSubmit,
  onCancel,
}) => {
  const [errorState, setErrorState] = useState<{
    message: string;
    draft: ItemDraft;
    isEditing: boolean;
  } | null>(null);

  const error =
    errorState && errorState.draft === draft && errorState.isEditing === isEditing
      ? errorState.message
      : null;

  const timeCheck = draft.time.trim() ? parseTime(draft.time) : null;

  const updateField = <K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) => {
    if (errorState) setErrorState(null);
    onChange({ ...draft, [key]: value });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isEditing && itemCount >= MAX_ITEMS) {
      setErrorState({
        message: `Đã đủ ${MAX_ITEMS} mốc. Hãy xoá bớt trước khi thêm.`,
        draft,
        isEditing,
      });
      return;
    }
    const validationError = draftError(draft);
    if (validationError) {
      setErrorState({ message: validationError, draft, isEditing });
      return;
    }
    setErrorState(null);
    onSubmit();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div>
        <label htmlFor="dtg-time" className="block text-xs font-semibold text-slate-700 mb-1">
          Thời gian
        </label>
        <input
          id="dtg-time"
          type="text"
          value={draft.time}
          maxLength={LIMITS.time}
          placeholder="938, 208 TCN, 02/09/1945, 1945–1954"
          onChange={(e) => updateField('time', e.target.value)}
          className={inputClass}
        />
        {timeCheck && !timeCheck.ok && (
          <p className="mt-1 text-xs text-amber-700">{timeCheck.message}</p>
        )}
      </div>

      <div>
        <label htmlFor="dtg-name" className="block text-xs font-semibold text-slate-700 mb-1">
          Tên sự kiện
        </label>
        <input
          id="dtg-name"
          type="text"
          value={draft.name}
          maxLength={LIMITS.name}
          placeholder="Vd: Chiến thắng Bạch Đằng"
          onChange={(e) => updateField('name', e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="dtg-desc" className="block text-xs font-semibold text-slate-700 mb-1">
          Mô tả ngắn (không bắt buộc)
        </label>
        <textarea
          id="dtg-desc"
          rows={3}
          value={draft.description}
          maxLength={LIMITS.description}
          onChange={(e) => updateField('description', e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400 resize-y"
        />
      </div>

      <div>
        <label htmlFor="dtg-period" className="block text-xs font-semibold text-slate-700 mb-1">
          Giai đoạn (không bắt buộc)
        </label>
        <input
          id="dtg-period"
          type="text"
          value={draft.period}
          maxLength={LIMITS.period}
          placeholder="Vd: Thời Bắc thuộc"
          onChange={(e) => updateField('period', e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">Màu</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Màu">
          {COLORS.map((color) => {
            const active = draft.color === color.value;
            return (
              <button
                key={color.value}
                type="button"
                aria-label={`Màu ${color.label}`}
                title={color.label}
                aria-pressed={active}
                onClick={() => updateField('color', color.value)}
                className={`w-11 h-11 rounded-full flex items-center justify-center border-2 transition-transform ${
                  active ? 'border-blue-600 bg-blue-50 scale-105' : 'border-transparent hover:bg-slate-100'
                }`}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: color.value }}
                >
                  {active && <Check className="w-4 h-4 text-white" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-3 py-2 rounded-xl border border-rose-300 bg-rose-50 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          className="flex-1 h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
        >
          {isEditing ? 'Cập nhật mốc' : 'Thêm mốc'}
        </button>
        {isEditing && (
          <button
            type="button"
            onClick={() => {
              setErrorState(null);
              onCancel();
            }}
            className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
          >
            Huỷ sửa
          </button>
        )}
      </div>
    </form>
  );
};
