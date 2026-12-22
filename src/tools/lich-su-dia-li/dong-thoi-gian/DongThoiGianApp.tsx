/** Công cụ Dòng thời gian — môn Lịch sử và Địa lí */
import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Copy, Download, FolderOpen, House, Redo2, Save, Undo2 } from 'lucide-react';
import { subjectHref } from '../../../app/router';
import {
  LIMITS,
  addItem,
  applySuggestions,
  createDoc,
  emptyDraft,
  historyReducer,
  initHistory,
  moveItem,
  removeItem,
  setOrientation,
  setSortMode,
  setSpacing,
  setTitle,
  updateItem,
  type ItemDraft,
  type Orientation,
  type SortMode,
  type Spacing,
  type TimelineDoc,
  type TimelineItem,
} from './model';
import { layoutTimeline } from './layout';
import { copyPng, createCanvasMeasure, downloadPng, timelineToPng } from './exportImage';
import { MAX_FILE_BYTES, parseProject, saveProject } from './projectFile';
import { Board } from './Board';
import { ItemList } from './ItemList';
import { ItemForm } from './ItemForm';
import { AiPanel, type AiPanelHandle } from './AiPanel';

type PanelTab = 'list' | 'form' | 'ai';

const iconButton =
  'h-11 min-w-11 px-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shrink-0';

/** Kiểm tra xem người dùng có đang gõ trong ô nhập văn bản hay không */
const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return target.type !== 'checkbox' && target.type !== 'radio' && target.type !== 'button';
  }
  return false;
};

export const DongThoiGianApp: React.FC = () => {
  const [history, dispatch] = useReducer(historyReducer, undefined, () => initHistory(createDoc()));
  const { doc } = history;
  const historyRef = useRef(history);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const [draft, setDraft] = useState<ItemDraft>(() => emptyDraft(history.doc));
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [activeTab, setActiveTab] = useState<PanelTab>('list');
  const [toast, setToast] = useState<{ text: string; error?: boolean; id: number } | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const aiPanelRef = useRef<AiPanelHandle>(null);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const measure = useMemo(() => createCanvasMeasure(), []);
  const scene = useMemo(() => layoutTimeline(doc, measure), [doc, measure]);

  const change = (update: (current: TimelineDoc) => TimelineDoc, key?: string) => {
    dispatch({ type: 'change', update, key, time: Date.now() });
  };

  const notify = (text: string, error = false) => {
    setToast({ text, error, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleUndo = () => {
    const current = historyRef.current;
    if (current.past.length === 0) return;
    const previousDoc = current.past[current.past.length - 1];
    dispatch({ type: 'undo' });
    setSelectedId(null);
    setDraft(emptyDraft(previousDoc));
  };

  const handleRedo = () => {
    const current = historyRef.current;
    if (current.future.length === 0) return;
    const nextDoc = current.future[0];
    dispatch({ type: 'redo' });
    setSelectedId(null);
    setDraft(emptyDraft(nextDoc));
  };

  // Phím tắt toàn cục (gỡ bỏ khi chuyển sang công cụ khác)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
        e.preventDefault();
        const current = historyRef.current;
        if (key === 'y' || e.shiftKey) {
          if (current.future.length === 0) return;
          const nextDoc = current.future[0];
          dispatch({ type: 'redo' });
          setSelectedId(null);
          setDraft(emptyDraft(nextDoc));
        } else {
          if (current.past.length === 0) return;
          const previousDoc = current.past[current.past.length - 1];
          dispatch({ type: 'undo' });
          setSelectedId(null);
          setDraft(emptyDraft(previousDoc));
        }
      } else if (key === 'escape') {
        if (selectedIdRef.current !== null) {
          setSelectedId(null);
          setDraft(emptyDraft(historyRef.current.doc));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectItemObject = (item: TimelineItem) => {
    setSelectedId(item.id);
    setDraft({
      time: item.time,
      name: item.name,
      description: item.description,
      period: item.period,
      color: item.color,
    });
    setActiveTab('form');
  };

  const handleSelectItemById = (id: string) => {
    const found = doc.items.find((item) => item.id === id);
    if (found) handleSelectItemObject(found);
  };

  const handleClearSelection = () => {
    if (!selectedId) return;
    setSelectedId(null);
    setDraft(emptyDraft(doc));
  };

  const handleFormSubmit = () => {
    if (selectedId) {
      const nextDoc = updateItem(doc, selectedId, draft);
      if (nextDoc !== doc) change(() => nextDoc);
      setSelectedId(null);
      setDraft(emptyDraft(nextDoc));
      setActiveTab('list');
    } else {
      const nextDoc = addItem(doc, draft);
      if (nextDoc !== doc) {
        change(() => nextDoc);
        // Giữ lại tên giai đoạn vừa nhập để tiện thêm nhiều mốc cùng giai đoạn
        setDraft({ ...emptyDraft(nextDoc), period: draft.period });
      }
    }
  };

  const handleFormCancel = () => {
    setSelectedId(null);
    setDraft(emptyDraft(doc));
    setActiveTab('list');
  };

  const handleSortModeChange = (mode: SortMode) => {
    change((d) => setSortMode(d, mode));
  };

  const handleMoveItem = (id: string, step: -1 | 1) => {
    const wasAuto = doc.sortMode === 'auto';
    const nextDoc = moveItem(doc, id, step);
    if (nextDoc === doc) return;
    change(() => nextDoc);
    if (wasAuto) {
      notify('Đã chuyển sang sắp xếp thủ công.');
    }
  };

  const handleRemoveItem = (id: string) => {
    const nextDoc = removeItem(doc, id);
    if (nextDoc === doc) return;
    change(() => nextDoc);
    if (selectedId === id) {
      setSelectedId(null);
      setDraft(emptyDraft(nextDoc));
    }
    notify('Đã xoá mốc. Nhấn Hoàn tác nếu xoá nhầm.');
  };

  const handleOrientationChange = (next: Orientation) => {
    change((d) => setOrientation(d, next));
    setZoom('fit');
  };

  const handleSpacingChange = (next: Spacing) => {
    change((d) => setSpacing(d, next));
    setZoom('fit');
  };

  const handleApplyAi = (items: ItemDraft[], mode: 'append' | 'replace', suggestedTitle?: string) => {
    const nextDoc = applySuggestions(doc, items, mode, suggestedTitle);
    if (nextDoc !== doc) change(() => nextDoc);
    setSelectedId(null);
    setDraft(emptyDraft(nextDoc));
    setZoom('fit');
    setActiveTab('list');
  };

  const handleSave = () => {
    try {
      saveProject(doc);
      notify('Đã tải tệp .json về máy. Giữ tệp này để mở lại và sửa.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không lưu được tệp.', true);
    }
  };

  const handleOpen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      notify('Tệp quá lớn. Hãy chọn đúng tệp .json đã lưu từ công cụ Dòng thời gian.', true);
      return;
    }
    try {
      const content = await file.text();
      const { doc: loadedDoc, warnings } = parseProject(content);
      change(() => loadedDoc);
      setSelectedId(null);
      setDraft(emptyDraft(loadedDoc));
      setZoom('fit');
      const suffix = warnings.length > 0 ? ` ${warnings.join(' ')}` : '';
      notify(`Đã mở: ${file.name}${suffix}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không mở được tệp.', true);
    }
  };

  const handleDownloadPng = async () => {
    if (doc.items.length === 0) return;
    try {
      await downloadPng(timelineToPng(scene));
      notify('Đã tải ảnh PNG nền trong suốt về máy.');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không tạo được ảnh PNG. Hãy bớt mốc hoặc mô tả rồi thử lại.',
        true,
      );
    }
  };

  const handleCopyPng = async () => {
    if (doc.items.length === 0) return;
    try {
      const result = await copyPng(timelineToPng(scene));
      notify(
        result === 'copied'
          ? 'Đã sao chép ảnh PNG nền trong suốt. Mở Word hoặc PowerPoint rồi nhấn Ctrl+V.'
          : 'Trình duyệt không cho chép ảnh trực tiếp nên đã tải tệp PNG về.',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không tạo được ảnh PNG. Hãy bớt mốc hoặc mô tả rồi thử lại.',
        true,
      );
    }
  };

  const optionButton = (active: boolean) =>
    `h-11 px-3 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
      active
        ? 'bg-blue-600 border-blue-600 text-white'
        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
    }`;

  const tabButton = (active: boolean) =>
    `flex-1 min-h-11 px-2 text-xs font-bold border-b-2 transition-colors whitespace-nowrap ${
      active
        ? 'border-blue-600 text-blue-700 bg-blue-50'
        : 'border-transparent text-slate-600 hover:bg-slate-50'
    }`;

  return (
    <div
      className="flex flex-col w-full overflow-hidden bg-white"
      style={{ height: 'var(--app-h, 100%)' }}
    >
      {/* Thanh đầu: 56px thường, 48px khi màn hình ngang thấp; nút luôn >= 44px */}
      <header className="shrink-0 h-14 short:h-12 px-2 md:px-4 short:px-2 flex items-center gap-1 md:gap-2 short:gap-1 border-b border-slate-200 bg-white">
        <a
          href={subjectHref('lich-su-dia-li')}
          title="Về môn Lịch sử và Địa lí"
          aria-label="Về môn Lịch sử và Địa lí"
          className="w-11 h-11 shrink-0 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center"
        >
          <House className="w-5 h-5" />
        </a>

        <div className="hidden sm:flex items-center gap-1.5 min-w-0 px-1 text-sm">
          <a
            href={subjectHref('lich-su-dia-li')}
            className="text-blue-700 hover:underline whitespace-nowrap"
          >
            Lịch sử và Địa lí
          </a>
          <span className="text-slate-400" aria-hidden="true">
            /
          </span>
          <span className="font-bold text-slate-900 truncate">Dòng thời gian</span>
        </div>

        <span className="hidden sm:block flex-1" />

        <button
          type="button"
          onClick={handleUndo}
          disabled={history.past.length === 0}
          aria-label="Hoàn tác (Ctrl+Z)"
          title="Hoàn tác (Ctrl+Z)"
          className={iconButton}
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={history.future.length === 0}
          aria-label="Làm lại (Ctrl+Y)"
          title="Làm lại (Ctrl+Y)"
          className={iconButton}
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <span className="flex-1 sm:hidden" />

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="Mở tệp"
          title="Mở tệp"
          className={iconButton}
        >
          <FolderOpen className="w-4 h-4" />
          <span className="hidden lg:inline">Mở</span>
        </button>
        <button
          type="button"
          onClick={handleSave}
          aria-label="Lưu tệp"
          title="Lưu tệp"
          className={iconButton}
        >
          <Save className="w-4 h-4" />
          <span className="hidden lg:inline">Lưu</span>
        </button>
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={doc.items.length === 0}
          aria-label="Tải PNG"
          title="Tải PNG"
          className={iconButton}
        >
          <Download className="w-4 h-4" />
          <span className="hidden lg:inline">Tải PNG</span>
        </button>
        <button
          type="button"
          onClick={handleCopyPng}
          disabled={doc.items.length === 0}
          aria-label="Sao chép ảnh"
          title="Sao chép ảnh"
          className="h-11 min-w-11 px-2.5 lg:px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Copy className="w-4 h-4" />
          <span className="hidden lg:inline">Sao chép ảnh</span>
        </button>
      </header>

      {/* Thân ứng dụng: dọc trên điện thoại, 2 cột trên md và short */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row short:flex-row overflow-hidden">
        {/* Bảng điều khiển: dưới (52%) trên điện thoại dọc, trái (360px / short: 288px) trên màn hình rộng */}
        <aside
          aria-label="Bảng điều khiển"
          className="order-2 md:order-1 short:order-1 shrink-0 h-[52%] md:h-auto short:h-auto md:w-[360px] short:w-72 border-t md:border-t-0 md:border-r short:border-t-0 short:border-r border-slate-200 bg-white flex flex-col min-h-0 overflow-hidden short:overflow-y-auto"
        >
          <div className="shrink-0 p-3 border-b border-slate-200">
            <label htmlFor="dtg-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Tiêu đề trục (không bắt buộc)
            </label>
            <input
              id="dtg-title"
              type="text"
              value={doc.title}
              maxLength={LIMITS.title}
              placeholder="Vd: Các mốc lịch sử Việt Nam"
              onChange={(e) => change((d) => setTitle(d, e.target.value), 'title')}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div
            role="tablist"
            aria-label="Chức năng quản lý mốc"
            className="shrink-0 flex border-b border-slate-200 bg-white"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
              className={tabButton(activeTab === 'list')}
            >
              Mốc ({doc.items.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'form'}
              onClick={() => setActiveTab('form')}
              className={tabButton(activeTab === 'form')}
            >
              {selectedId ? 'Sửa mốc' : 'Thêm mốc'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ai'}
              onClick={() => {
                setActiveTab('ai');
                aiPanelRef.current?.refreshKey();
              }}
              className={tabButton(activeTab === 'ai')}
            >
              AI gợi ý
            </button>
          </div>

          {/* Giữ các tab luôn mounted (ẩn bằng hidden) để không mất nháp hoặc kết quả AI */}
          <div className="flex-1 min-h-0 overflow-y-auto short:flex-none short:overflow-visible p-3">
            <div role="tabpanel" className={activeTab === 'list' ? undefined : 'hidden'}>
              <ItemList
                items={doc.items}
                sortMode={doc.sortMode}
                selectedId={selectedId}
                onSortModeChange={handleSortModeChange}
                onSelect={handleSelectItemObject}
                onMove={handleMoveItem}
                onRemove={handleRemoveItem}
              />
            </div>

            <div role="tabpanel" className={activeTab === 'form' ? undefined : 'hidden'}>
              <ItemForm
                draft={draft}
                isEditing={selectedId !== null}
                itemCount={doc.items.length}
                onChange={setDraft}
                onSubmit={handleFormSubmit}
                onCancel={handleFormCancel}
              />
            </div>

            <div role="tabpanel" className={activeTab === 'ai' ? undefined : 'hidden'}>
              <AiPanel
                panelRef={aiPanelRef}
                currentItemCount={doc.items.length}
                onApply={handleApplyAi}
                onNotify={notify}
              />
            </div>
          </div>
        </aside>

        {/* Vùng làm việc bên phải (hoặc phía trên trên điện thoại dọc): hàng tuỳ chọn + bảng vẽ */}
        <div className="order-1 md:order-2 short:order-2 flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-2 md:px-3 py-1 short:py-0 border-b border-slate-200 bg-white flex items-center gap-2 overflow-x-auto no-scrollbar">
            <div role="group" aria-label="Hướng trục" className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-pressed={doc.orientation === 'horizontal'}
                onClick={() => handleOrientationChange('horizontal')}
                className={optionButton(doc.orientation === 'horizontal')}
              >
                Trục ngang
              </button>
              <button
                type="button"
                aria-pressed={doc.orientation === 'vertical'}
                onClick={() => handleOrientationChange('vertical')}
                className={optionButton(doc.orientation === 'vertical')}
              >
                Trục dọc
              </button>
            </div>

            <span className="w-px h-6 bg-slate-200 shrink-0" aria-hidden="true" />

            <div role="group" aria-label="Khoảng cách" className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-pressed={doc.spacing === 'even'}
                onClick={() => handleSpacingChange('even')}
                className={optionButton(doc.spacing === 'even')}
              >
                Chia đều
              </button>
              <button
                type="button"
                aria-pressed={doc.spacing === 'scale'}
                onClick={() => handleSpacingChange('scale')}
                className={optionButton(doc.spacing === 'scale')}
              >
                Theo tỉ lệ năm
              </button>
            </div>
          </div>

          <Board
            scene={scene}
            title={doc.title}
            itemCount={doc.items.length}
            selectedId={selectedId}
            zoom={zoom}
            onZoomChange={setZoom}
            onSelectItem={handleSelectItemById}
            onClearSelection={handleClearSelection}
            onSwitchEven={() => handleSpacingChange('even')}
          />
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        onChange={handleOpen}
        className="hidden"
      />

      {toast && (
        <div
          role="status"
          className={`fixed left-3 right-3 md:left-auto md:right-4 bottom-4 z-50 px-4 py-3 rounded-2xl border shadow-xl bg-white text-xs font-semibold max-w-md ${
            toast.error ? 'border-rose-300 text-rose-700' : 'border-slate-200 text-slate-800'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default DongThoiGianApp;
