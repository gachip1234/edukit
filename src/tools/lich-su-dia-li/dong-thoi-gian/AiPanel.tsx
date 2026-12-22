/** Trợ lý AI gợi ý mốc thời gian bằng Gemini */
import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Sparkles } from 'lucide-react';
import {
  AiError,
  readApiKey,
  saveApiKey,
  suggestTimeline,
  type AiSuggestion,
} from './ai';
import { MAX_ITEMS, type ItemDraft } from './model';

export interface AiPanelHandle {
  refreshKey: () => void;
}

export interface AiPanelProps {
  panelRef?: React.Ref<AiPanelHandle>;
  currentItemCount: number;
  onApply: (items: ItemDraft[], mode: 'append' | 'replace', title?: string) => void;
  onNotify: (text: string, error?: boolean) => void;
}

export const AiPanel: React.FC<AiPanelProps> = ({
  panelRef,
  currentItemCount,
  onApply,
  onNotify,
}) => {
  const [savedKey, setSavedKey] = useState(() => readApiKey());
  const [editingKey, setEditingKey] = useState(false);
  const [keyInput, setKeyInput] = useState(() => readApiKey());
  const [showKey, setShowKey] = useState(false);

  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<AiSuggestion | null>(null);
  const [checked, setChecked] = useState<boolean[]>([]);

  const abortRef = useRef<AbortController | null>(null);

  // Đọc lại khoá khi mở tab hoặc khi tab trình duyệt khác thay đổi localStorage
  const refreshKey = () => {
    const latest = readApiKey();
    setSavedKey(latest);
    setKeyInput(latest);
    if (latest) setEditingKey(false);
  };

  useImperativeHandle(panelRef, () => ({ refreshKey }));

  useEffect(() => {
    const onStorage = () => {
      const latest = readApiKey();
      setSavedKey(latest);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleSaveKey = () => {
    saveApiKey(keyInput);
    const updated = readApiKey();
    setSavedKey(updated);
    setKeyInput(updated);
    setShowKey(false);
    setEditingKey(false);
    setError(null);
  };

  const handleSuggest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const result = await suggestTimeline(topic, { signal: controller.signal });
      setSuggestion(result);
      setChecked(result.items.map(() => true));
    } catch (err) {
      if (err instanceof AiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError('Không thể gợi ý mốc lúc này. Hãy thử lại sau.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
    }
  };

  const handleCancelRequest = () => {
    abortRef.current?.abort();
  };

  const toggleIndex = (index: number) => {
    setChecked((prev) => prev.map((v, i) => (i === index ? !v : v)));
  };

  const selectedItems = suggestion ? suggestion.items.filter((_, i) => checked[i]) : [];

  const handleApply = (mode: 'append' | 'replace') => {
    if (!suggestion || selectedItems.length === 0) return;
    const total = mode === 'append' ? currentItemCount + selectedItems.length : selectedItems.length;
    if (total > MAX_ITEMS) {
      onNotify(`Chỉ thêm được đến ${MAX_ITEMS} mốc.`);
    }
    onApply(selectedItems, mode, suggestion.title);
  };

  const showKeyEditor = !savedKey || editingKey;

  return (
    <div className="space-y-4">
      {showKeyEditor ? (
        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
          <label htmlFor="dtg-api-key" className="block text-xs font-semibold text-slate-700">
            Gemini API Key
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="dtg-api-key"
              type={showKey ? 'text' : 'password'}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              spellCheck={false}
              className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Ẩn khoá' : 'Hiện khoá'}
              title={showKey ? 'Ẩn khoá' : 'Hiện khoá'}
              className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveKey}
              className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Lưu khoá
            </button>
            {savedKey && (
              <button
                type="button"
                onClick={() => {
                  setKeyInput(savedKey);
                  setShowKey(false);
                  setEditingKey(false);
                }}
                className="h-11 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Huỷ
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Khoá chỉ lưu trong trình duyệt này và dùng chung cho các công cụ EduKit.
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
          <span className="flex items-center gap-2 text-xs font-medium text-slate-700 min-w-0">
            <KeyRound className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="truncate">Đã cài Gemini API Key</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setKeyInput(savedKey);
              setShowKey(false);
              setEditingKey(true);
            }}
            className="h-11 px-3 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 shrink-0"
          >
            Đổi khoá
          </button>
        </div>
      )}

      <form onSubmit={handleSuggest} className="space-y-2.5">
        <div>
          <label htmlFor="dtg-topic" className="block text-xs font-semibold text-slate-700 mb-1">
            Tên bài học hoặc chủ đề
          </label>
          <input
            id="dtg-topic"
            type="text"
            value={topic}
            maxLength={300}
            placeholder="Vd: Khởi nghĩa Lam Sơn"
            onChange={(e) => setTopic(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{loading ? 'Đang gợi ý…' : 'Gợi ý mốc'}</span>
          </button>
          {loading && (
            <button
              type="button"
              onClick={handleCancelRequest}
              className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold shrink-0"
            >
              Huỷ
            </button>
          )}
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="px-3 py-2.5 rounded-xl border border-rose-300 bg-rose-50 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      {suggestion && (
        <div className="space-y-3 pt-1 border-t border-slate-200">
          {suggestion.title && (
            <p className="text-sm font-bold text-slate-900">{suggestion.title}</p>
          )}
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            AI có thể nhầm. Thầy cô hãy kiểm tra lại mốc trước khi dùng.
          </p>

          <ul className="space-y-1.5">
            {suggestion.items.map((item, idx) => (
              <li key={`${item.time}-${item.name}-${idx}`}>
                <label className="flex items-start gap-2.5 min-h-11 p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(checked[idx])}
                    onChange={() => toggleIndex(idx)}
                    className="w-5 h-5 mt-0.5 rounded border-slate-300 shrink-0"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-bold text-slate-900">{item.time}</span>
                    </span>
                    <span className="block text-xs font-semibold text-slate-800 mt-0.5">
                      {item.name}
                    </span>
                    {item.description && (
                      <span className="block text-xs text-slate-600 mt-0.5">{item.description}</span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => handleApply('append')}
              className="flex-1 min-w-[130px] h-11 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Thêm vào trục
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => handleApply('replace')}
              className="flex-1 min-w-[130px] h-11 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Thay trục hiện tại
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
