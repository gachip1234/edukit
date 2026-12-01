import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type Konva from "konva";
import type {
  GeoElement,
  ToolType,
  LatexElement,
  PointElement,
  PolygonElement,
  FunctionElement,
  GlobalLabelStyle,
  SelectionAnchor,
} from "./types/geometry";
import { FunctionDialog } from "./components/FunctionDialog";
import {
  buildCrossings,
  buildFunction,
  newId,
  selectionCrossings,
  type FunctionParams,
} from "./utils/construction";
import {
  duplicateElements,
  moveSelection,
  ownerId,
  pruneRelations,
  releasePoint,
  translateElement,
} from "./utils/dynamicGeometry";
import { inferDependencies } from "./utils/inferDependencies";
import { axisRange, diverges, keepFormulaVisible, setAxisRange } from "./utils/functionGraph";
import { buildSvg, buildTikz, downloadText } from "./utils/vectorExport";
import { Toolbar, MobileToolbar } from "./components/Toolbar";
import { HeaderBar } from "./components/HeaderBar";
import { CanvasArea } from "./components/CanvasArea";
import { FloatingPropertyBar } from "./components/FloatingPropertyBar";
import { LatexDialog } from "./components/LatexDialog";
import { PresetsModal } from "./components/PresetsModal";
import { LabelSettingsModal } from "./components/LabelSettingsModal";
import { CommandInputBar } from "./components/CommandInputBar";
import { RightChatSidebar } from "./components/RightChatSidebar";
import type { AgentInteractionLevel } from "./components/RightChatSidebar";
import {
  exportProjectToFile,
  readProjectFromFile,
} from "./utils/projectFileManager";
import { copyStageToClipboard, downloadDataUrl } from "./utils/clipboardExport";
import { parseAndExecuteCommand } from "./utils/commandParser";
import { parseVietnameseGeometry, isSimpleSingleObjectCommand } from "./utils/nlpGeometryParser";
import { solveClassicGeometry } from "./utils/geometrySolver";
import { callGeminiGeometryAi, getCachedModel } from "./utils/geminiAiService";
import { canvasToFigureSpec } from "./utils/figureContext";
import { getCanvasOrigin } from "./utils/coordinateSystem";
import { useTheme } from "./utils/useTheme";
import {
  insertPointIntoPolygon,
  isPointNearPolygonEdge,
} from "./utils/mathUtils";
import { CheckCircle2, AlertCircle, Info, Move } from "lucide-react";

export const App: React.FC = () => {
  // Giao diện Sáng / Tối / Tự động
  const { preference: themePreference, isDark: themeIsDark, cycleTheme } = useTheme();

  // Elements & History state
  // Mỗi lần mở/tải lại trang, canvas luôn bắt đầu trống
  // (muốn giữ hình thì dùng "Lưu file" / "Mở file")
  const [elements, setElements] = useState<GeoElement[]>([]);
  const [history, setHistory] = useState<GeoElement[][]>([[]]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // Active Tool & Selection
  const [currentTool, setCurrentTool] = useState<ToolType>("select");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionPos, setSelectionPos] = useState<SelectionAnchor | null>(null);

  // Grid, Axes & Snapping settings
  const [showGrid, setShowGrid] = useState(true);
  // Trục tọa độ ẩn khi mở trang; bật lại bằng nút "Trục tọa độ" trên thanh công cụ
  const [showAxes, setShowAxes] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(false);
  /** Chấm gợi ý tại chỗ các đối tượng cắt nhau */
  const [showCrossings, setShowCrossings] = useState(true);
  /** Chiều cao bảng thuộc tính đang đặt ở mép dưới (nút "Kéo cả khối" né lên trên) */
  const [propertyBarBottom, setPropertyBarBottom] = useState(0);
  const [zoom, setZoom] = useState(1);

  // Modals & Dialogs
  const [latexDialogOpen, setLatexDialogOpen] = useState(false);
  const [latexPos, setLatexPos] = useState<{ x: number; y: number }>({
    x: 400,
    y: 300,
  });
  const [editingLatexElement, setEditingLatexElement] =
    useState<LatexElement | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [canvasCenter, setCanvasCenter] = useState({ x: 400, y: 300 });
  const [isExporting, setIsExporting] = useState(false);
  // Trên điện thoại / máy tính bảng khung chat che phần lớn chỗ vẽ → mặc định đóng, mở bằng nút ✦ "Trợ lý AI"
  const [isChatOpen, setIsChatOpen] = useState(() => window.innerWidth >= 1024 && window.innerHeight >= 500);
  const [labelSettingsOpen, setLabelSettingsOpen] = useState(false);

  // Global Point Label Style
  const [globalLabelStyle, setGlobalLabelStyle] = useState<GlobalLabelStyle>({
    fontSize: 15,
    color: "#0f172a",
    fontFamily: "serif",
    fontStyle: "italic bold",
  });

  const handleSaveGlobalLabelStyle = (
    newStyle: GlobalLabelStyle,
    applyToAll: boolean,
  ) => {
    setGlobalLabelStyle(newStyle);
    if (applyToAll) {
      const updated = elements.map((item) => {
        if (item.type === "point") {
          return {
            ...item,
            labelFontSize: newStyle.fontSize,
            labelColor: newStyle.color,
            labelFontFamily: newStyle.fontFamily,
            labelFontStyle: newStyle.fontStyle,
          };
        }
        return item;
      });
      updateElementsWithHistory(updated);
      showToast("Đã đồng bộ định dạng nhãn toàn Canvas!");
    } else {
      showToast("Đã lưu định dạng nhãn mặc định!");
    }
  };

  /** Kéo gì cũng tịnh tiến cả cụm hình liên kết */
  const [moveWholeGroup, setMoveWholeGroup] = useState(false);
  /** Hộp nhập hàm số đang mở (element = đồ thị đang sửa) */
  const [functionDialog, setFunctionDialog] = useState<{ element: FunctionElement | null } | null>(null);

  // Command feedback
  const [lastCommandMessage, setLastCommandMessage] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);

  const stageRef = useRef<Konva.Stage | null>(null);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;
  const isArrowRepeatingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Các yêu cầu chat Gemini đã vẽ ra hình hiện tại (để AI vẽ tiếp đúng ngữ cảnh). Xóa khi bắt đầu hình mới.
  const chatHistoryRef = useRef<string[]>([]);


  // Save project (.edukit) to computer
  const handleSaveProject = () => {
    exportProjectToFile(elements, globalLabelStyle);
    showToast("Đã tải tệp phiên làm việc (.edukit) về máy tính!", "success");
  };

  // Trigger open project file dialog
  const handleOpenProject = () => {
    fileInputRef.current?.click();
  };

  // Handle uploaded project file (.edukit or .json)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await readProjectFromFile(file);
      updateElementsWithHistory(data.elements);
      chatHistoryRef.current = [];
      if (data.globalLabelStyle) {
        setGlobalLabelStyle(data.globalLabelStyle);
      }
      setSelectedIds([]);
      showToast(`Đã mở thành công: ${file.name} (${data.elements.length} đối tượng)`, "success");
    } catch (err: any) {
      console.error("Open project error:", err);
      showToast(`Lỗi mở tệp: ${err?.message || "Định dạng không hợp lệ"}`, "error");
    } finally {
      e.target.value = "";
    }
  };

  const showToast = (
    message: string,
    type: "success" | "error" | "info" = "success",
  ) => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3800);
  };

  // Khung chat (416px) nằm đè lên mép phải bảng vẽ trên màn hình rộng
  const chatInset = isChatOpen && window.innerWidth >= 1024 ? 416 : 0;
  /** Giữa phần bảng vẽ đang nhìn thấy (đơn vị bảng vẽ) */
  const visibleCenter = () => {
    const stage = stageRef.current;
    const width = stage ? stage.width() : window.innerWidth;
    const height = stage ? stage.height() : window.innerHeight;
    return {
      x: Math.round((width - chatInset) / 2 / zoom),
      y: Math.round(height / 2 / zoom),
    };
  };

  /** Mép phải phần bảng vẽ đang nhìn thấy (đơn vị bảng vẽ) */
  const visibleRight = () => ((stageRef.current?.width() ?? window.innerWidth) - chatInset) / zoom - 6;

  // Push state to history
  const updateElementsWithHistory = useCallback(
    (newElements: GeoElement[]) => {
      setElements(newElements);
      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push(newElements);
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
    },
    [history, historyIndex],
  );

  /**
   * Hình do máy vẽ (AI, bộ giải đề, lệnh, mẫu): nhận ra cách dựng (trung điểm, đường cao, giao điểm...)
   * để kéo điểm gốc thì cả hình đi theo. Đối tượng đã có trên bảng giữ nguyên.
   */
  const applyGeneratedElements = (newElements: GeoElement[]) => {
    updateElementsWithHistory(inferDependencies(newElements, new Set(elements.map((el) => el.id))));
  };

  // Undo / Redo
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const nextIndex = historyIndex - 1;
      setHistoryIndex(nextIndex);
      setElements(history[nextIndex]);
      setSelectedIds([]);
    }
  }, [history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextIndex = historyIndex + 1;
      setHistoryIndex(nextIndex);
      setElements(history[nextIndex]);
      setSelectedIds([]);
    }
  }, [history, historyIndex]);

  // Clear canvas
  const handleClear = useCallback(() => {
    if (elements.length === 0) return;
    if (window.confirm("Bạn có chắc chắn muốn xóa toàn bộ bản vẽ không?")) {
      updateElementsWithHistory([]);
      setSelectedIds([]);
      chatHistoryRef.current = [];
      showToast("Đã xóa trắng bản vẽ", "info");
    }
  }, [elements, updateElementsWithHistory]);

  // Selected element for property editing
  const selectedElement =
    selectedIds.length === 1
      ? elements.find((el) => el.id === ownerId(selectedIds[0])) || null
      : null;

  /** Chỗ cắt nhau chưa lấy điểm của các đối tượng đang chọn */
  const selectedCrossings = useMemo(
    () => selectionCrossings(elements, selectedIds),
    [elements, selectedIds],
  );
  const handleTakeCrossings = () => {
    const result = buildCrossings(elements, selectedCrossings);
    if ("error" in result) {
      showToast(result.error, "info");
      return;
    }
    updateElementsWithHistory(result.elements);
    showToast(`Đã lấy ${selectedCrossings.length} giao điểm`);
  };

  // Update selected element property
  const handleUpdateElement = (updated: Partial<GeoElement>) => {
    if (selectedIds.length === 0) return;

    // Khi người dùng chọn Đặc tính 2 (Khóa) cho 1 điểm:
    if (updated.constraintMode === "control") {
      const selectedPt = elements.find(
        (el): el is PointElement =>
          el.type === "point" && selectedIds.includes(el.id),
      );

      if (selectedPt) {
        // Tìm đa giác mà điểm này nằm trên cạnh
        const poly = elements.find(
          (el): el is PolygonElement =>
            el.type === "polygon" &&
            (el.id === selectedPt.attachedTo?.elementId ||
              isPointNearPolygonEdge(selectedPt, el, 25)),
        );

        if (poly) {
          const insertRes = insertPointIntoPolygon(poly, selectedPt);
          if (insertRes) {
            const newElements = elements.map((el) => {
              if (el.id === poly.id) {
                return insertRes.newPoly;
              }
              if (el.id === selectedPt.id) {
                return {
                  ...el,
                  ...updated,
                  x: insertRes.projected.x,
                  y: insertRes.projected.y,
                  groupId: poly.groupId,
                  attachedTo: {
                    elementId: poly.id,
                    type: "polygon" as const,
                    edgeIndex: insertRes.insertedEdgeIndex,
                  },
                } as GeoElement;
              }
              // Các điểm khác trên hình TUYỆT ĐỐI KHÔNG BỊ THAY ĐỔI ĐẶC TÍNH
              return el;
            });
            updateElementsWithHistory(newElements);
            showToast(
              "Đã khóa điểm thành đỉnh mới của đa giác (tứ giác 4 đỉnh)",
            );
            return;
          }
        }
      }
    }

    const owners = selectedIds.map(ownerId);
    const newElements = elements.map((el) => {
      if (owners.includes(el.id)) {
        if (el.type === "latex" && updated.stroke) {
          // Keep text color aligned with stroke
          return { ...el, ...updated, color: updated.stroke } as GeoElement;
        }
        return { ...el, ...updated } as GeoElement;
      }
      return el;
    });
    // Bật lại công thức hoặc "đặt lại vị trí": xếp công thức vào chỗ trống
    const relayout =
      ("showFormula" in updated && updated.showFormula) ||
      ("formulaOffset" in updated && !updated.formulaOffset);
    updateElementsWithHistory(
      relayout
        ? keepFormulaVisible(
            newElements.map((el) =>
              el.type === "function" && owners.includes(el.id)
                ? { ...el, formulaOffset: undefined, formulaAuto: undefined }
                : el,
            ),
            owners,
            visibleRight(),
          )
        : newElements,
    );
  };

  // Delete selected elements
  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const newElements = elements
      .map((el) => {
        if (selectedIds.includes("label-" + el.id)) {
          return { ...el, label: "" };
        }
        return el;
      })
      .filter((el) => !selectedIds.includes(el.id));
    updateElementsWithHistory(pruneRelations(newElements));
    setSelectedIds([]);
    showToast(`Đã xóa ${selectedIds.length} đối tượng`);
  }, [elements, selectedIds, updateElementsWithHistory]);

  // Duplicate selected element
  const handleDuplicate = useCallback(() => {
    if (selectedIds.length === 0) return;
    const targets = elements.filter((el) => selectedIds.includes(el.id));
    const newItems = duplicateElements(targets, newId);

    const newElements = [...elements, ...newItems];
    updateElementsWithHistory(newElements);
    setSelectedIds(newItems.map((item) => item.id));
    showToast(`Đã nhân bản ${newItems.length} đối tượng`);
  }, [elements, selectedIds, updateElementsWithHistory]);

  // Bring to front / Send to back
  const handleBringToFront = () => {
    if (selectedIds.length === 0) return;
    const nonSelected = elements.filter((el) => !selectedIds.includes(el.id));
    const selected = elements.filter((el) => selectedIds.includes(el.id));
    updateElementsWithHistory([...nonSelected, ...selected]);
  };

  const handleSendToBack = () => {
    if (selectedIds.length === 0) return;
    const nonSelected = elements.filter((el) => !selectedIds.includes(el.id));
    const selected = elements.filter((el) => selectedIds.includes(el.id));
    updateElementsWithHistory([...selected, ...nonSelected]);
  };

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is currently typing inside an input/textarea
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "MATH-FIELD"
      ) {
        return;
      }

      // Delete / Backspace
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }

      // Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }

      // Arrow keys movement for selected objects (Up, Down, Left, Right)
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        let dx = 0;
        let dy = 0;
        if (e.key === "ArrowUp") dy = -step;
        if (e.key === "ArrowDown") dy = step;
        if (e.key === "ArrowLeft") dx = -step;
        if (e.key === "ArrowRight") dx = step;

        const updated = moveSelection(elementsRef.current, selectedIds, dx, dy, moveWholeGroup);
        if (!e.repeat) {
          updateElementsWithHistory(updated);
        } else {
          isArrowRepeatingRef.current = true;
          setElements(updated);
        }
        return;
      }

      // Tool shortcuts
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        switch (e.key.toLowerCase()) {
          case "v":
            setCurrentTool("select");
            break;
          case "p":
            setCurrentTool("point");
            break;
          case "s":
            setCurrentTool("segment");
            break;
          case "l":
            setCurrentTool("line");
            break;
          case "r":
            setCurrentTool("ray");
            break;
          case "c":
            setCurrentTool("circle");
            break;
          case "g":
            setCurrentTool("polygon");
            break;
          case "a":
            setCurrentTool("angle");
            break;
          case "t":
            setCurrentTool("latex");
            break;
          case "d":
            setCurrentTool("dashed");
            break;
          case "m":
            setCurrentTool("midpoint");
            break;
          case "h":
            setCurrentTool("perpendicular");
            break;
          case "o":
            setCurrentTool("circumcircle");
            break;
          case "i":
            setCurrentTool("intersect");
            break;
          case "f":
            e.preventDefault();
            setFunctionDialog({ element: null });
            break;
          case "escape":
            setSelectedIds([]);
            setCurrentTool("select");
            break;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) &&
        isArrowRepeatingRef.current
      ) {
        isArrowRepeatingRef.current = false;
        updateElementsWithHistory(elementsRef.current);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [selectedIds, moveWholeGroup, handleDeleteSelected, handleUndo, handleRedo, updateElementsWithHistory]);

  // Open LaTeX Dialog
  const handleOpenLatex = (pos: { x: number; y: number }) => {
    setEditingLatexElement(null);
    setLatexPos(pos);
    setLatexDialogOpen(true);
  };

  const handleEditLatex = () => {
    if (selectedElement && selectedElement.type === "latex") {
      setEditingLatexElement(selectedElement);
      setLatexDialogOpen(true);
    }
  };

  const handleEditLatexElement = (el: LatexElement) => {
    setSelectedIds([el.id]);
    setEditingLatexElement(el);
    setLatexDialogOpen(true);
  };

  const handleSaveLatex = (latex: string, fontSize: number, color: string) => {
    if (editingLatexElement) {
      // Update existing
      handleUpdateElement({ latex, fontSize, color, stroke: color });
      showToast("Đã cập nhật công thức LaTeX");
    } else {
      // Insert new
      const newLatexEl: LatexElement = {
        id: `latex-${Date.now()}`,
        type: "latex",
        x: latexPos.x,
        y: latexPos.y,
        latex,
        fontSize,
        color,
        stroke: color,
        strokeWidth: 1,
        strokeStyle: "solid",
      };
      updateElementsWithHistory([...elements, newLatexEl]);
      setSelectedIds([newLatexEl.id]);
      showToast("Đã thêm công thức LaTeX vào bản vẽ");
    }
    setLatexDialogOpen(false);
    setCurrentTool("select");
  };

  // Coordinate Command Execution
  const handleExecuteCommand = (cmd: string) => {
    const stage = stageRef.current;
    const width = stage ? stage.width() : window.innerWidth;
    const height = stage ? stage.height() : window.innerHeight;

    const result = parseAndExecuteCommand(cmd, elements, width, height);
    if (result.success && result.newElements) {
      applyGeneratedElements(result.newElements);
      if (result.selectedId) {
        setSelectedIds([result.selectedId]);
        setCurrentTool("select");
      }
      setLastCommandMessage({ text: result.message, isError: false });
      showToast(result.message, "success");
      if (!showAxes) {
        setShowAxes(true);
      }
    } else {
      setLastCommandMessage({ text: result.message, isError: true });
      showToast(result.message, "error");
    }
  };

  // Natural Language & Gemini AI Chat Prompt Execution
  const handleExecuteChatPrompt = async (
    prompt: string,
    mode: "offline" | "gemini",
    apiKey?: string,
    model?: string,
    _agentLevel: AgentInteractionLevel = "analytical",
    signal?: AbortSignal,
  ): Promise<{
    success: boolean;
    message: string;
    commands?: string[];
    rawJson?: any;
    rawText?: string;
    elementCount?: number;
  }> => {
    try {
      if (signal?.aborted) {
        return { success: false, message: "Yêu cầu đã bị hủy.", elementCount: 0 };
      }
      const stage = stageRef.current;
      const width = stage ? stage.width() : window.innerWidth;
      const height = stage ? stage.height() : window.innerHeight;

      // 0. LỆNH VẼ ĐƠN GIẢN (vd: "vẽ tam giác ABC", "vẽ đường tròn tâm O"):
      // Luôn vẽ ngay bằng bộ phân tích tiếng Việt có sẵn ở CẢ HAI chế độ —
      // nhanh, chính xác, không cần API Key và không tốn lượt gọi Gemini.
      if (isSimpleSingleObjectCommand(prompt)) {
        const regexRes = parseVietnameseGeometry(prompt, elements, width, height);
        if (regexRes.success) {
          const newCount = regexRes.updatedElements?.length || regexRes.newElements?.length || 0;
          if (regexRes.updatedElements) {
            applyGeneratedElements(regexRes.updatedElements);
          } else if (regexRes.newElements) {
            applyGeneratedElements(regexRes.newElements);
          }
          showToast(regexRes.message, "success");
          return { success: true, message: regexRes.message, elementCount: newCount };
        }
        if (regexRes.final) {
          showToast(regexRes.message, "error");
          return { success: false, message: regexRes.message, elementCount: 0 };
        }

        // Lệnh ngắn về hình đặc biệt (hình thang, hình thoi...) → thử Bộ giải Sư phạm trước khi gọi AI
        const quickClassic = solveClassicGeometry(prompt, elements, width, height);
        if (quickClassic && quickClassic.success) {
          const newCount = quickClassic.newElements?.length || quickClassic.updatedElements?.length || 0;
          if (quickClassic.newElements) {
            applyGeneratedElements(quickClassic.newElements);
          } else if (quickClassic.updatedElements) {
            applyGeneratedElements(quickClassic.updatedElements);
          }
          showToast(quickClassic.message, "success");
          return { success: true, message: quickClassic.message, elementCount: newCount };
        }
      }

      // 1. NẾU CHỌN CHẾ ĐỘ THUẦN JS (OFFLINE):
      // Dùng Bộ giải hình học Sư phạm THCS/THPT chạy trực tiếp trên trình duyệt
      if (mode === "offline") {
        const classicRes = solveClassicGeometry(prompt, elements, width, height);
        if (classicRes && classicRes.success) {
          const newCount = classicRes.newElements?.length || classicRes.updatedElements?.length || 0;
          if (classicRes.newElements) {
            applyGeneratedElements(classicRes.newElements);
          } else if (classicRes.updatedElements) {
            applyGeneratedElements(classicRes.updatedElements);
          }
          showToast(classicRes.message, "success");
          return {
            success: true,
            message: `${classicRes.message}\n(Được vẽ tức thì bằng Bộ giải hình học Sư phạm THCS/THPT)`,
            elementCount: newCount,
          };
        }
      }

      // 2. CHẾ ĐỘ GEMINI AI:
      const activeApiKey =
        apiKey?.trim() ||
        localStorage.getItem("edukit_gemini_api_key")?.trim() ||
        (import.meta as any).env?.VITE_GEMINI_API_KEY?.trim() ||
        "";
      if (!activeApiKey) {
        // Fallback kiểm tra nếu bài toán giải được bằng bộ giải offline thì vẽ luôn
        const classicRes = solveClassicGeometry(prompt, elements, width, height);
        if (classicRes && classicRes.success) {
          const newCount = classicRes.newElements?.length || classicRes.updatedElements?.length || 0;
          if (classicRes.newElements) {
            applyGeneratedElements(classicRes.newElements);
          } else if (classicRes.updatedElements) {
            applyGeneratedElements(classicRes.updatedElements);
          }
          showToast(classicRes.message, "success");
          return {
            success: true,
            message: `${classicRes.message}\n(Được vẽ tức thì bằng Bộ giải hình học Sư phạm THCS/THPT)`,
            elementCount: newCount,
          };
        }

        return {
          success: false,
          message:
            "Đây là bài toán hình học tổng hợp nâng cao. Vui lòng dán Gemini API Key (miễn phí tại Google AI Studio) ở khung bên phải để AI tự động tính tọa độ và vẽ toàn bộ bài toán!",
          elementCount: 0,
        };
      }

      // Model AI ưu tiên (service sẽ tự chuyển sang model dự phòng nếu bị 404)
      const targetModel = model || getCachedModel();

      // Hình đang có trên bảng → gửi kèm để AI VẼ TIẾP thay vì vẽ lại từ đầu
      const canvasFigure = elements.length > 0 ? canvasToFigureSpec(elements, getCanvasOrigin(width, height)) : null;
      const context =
        canvasFigure && canvasFigure.spec.points.length > 0
          ? { figure: canvasFigure.spec, history: chatHistoryRef.current }
          : undefined;

      // Gọi Gemini API
      const aiRes = await callGeminiGeometryAi(
        prompt,
        activeApiKey,
        targetModel,
        width,
        height,
        signal,
        context
      );

      // Nếu đã abort trong lúc chờ phản hồi, DỪNG NGAY LẬP TỨC và KHÔNG VẼ lên canvas
      if (signal?.aborted) {
        return {
          success: false,
          message: "Yêu cầu đã quá thời gian chờ (25s) và bị hủy.",
          elementCount: 0,
        };
      }

      // ƯU TIÊN 1: Bộ dựng hình JavaScript đã tính toán giải tích và Auto-fit & Center chuẩn xác 100%
      if (aiRes.constructedElements && aiRes.constructedElements.length > 0) {
        if (!signal?.aborted) {
          // Vẽ tiếp: hình mới đã gồm cả hình cũ; giữ thêm các đối tượng không chuyển đổi được (chữ, LaTeX...)
          applyGeneratedElements(
            aiRes.continued && canvasFigure
              ? [...aiRes.constructedElements, ...canvasFigure.untouched]
              : aiRes.constructedElements,
          );
          chatHistoryRef.current = aiRes.continued ? [...chatHistoryRef.current, prompt] : [prompt];
          showToast(aiRes.explanation, "success");
        }
        const reasoningSummary = aiRes.reasoning
          ? `\n\n📐 Kế hoạch dựng hình (reasoning):\n${aiRes.reasoning}`
          : "";
        return {
          success: true,
          message: `${aiRes.continued ? "➕ Vẽ tiếp trên hình đang có.\n" : ""}${aiRes.explanation}${reasoningSummary}\n\n(${aiRes.model || targetModel} đã xuất ${aiRes.constructedElements.length} đối tượng hình học)`,
          commands: aiRes.commands,
          rawJson: aiRes.rawParsedJson,
          rawText: aiRes.rawText,
          elementCount: aiRes.constructedElements.length,
        };
      }

      if (!aiRes.success) {
        return {
          success: false,
          message: aiRes.error || "Không thể gọi Gemini API",
          rawJson: aiRes.rawParsedJson,
          rawText: aiRes.rawText,
          elementCount: 0,
        };
      }

      // ƯU TIÊN 2: Fallback parse các lệnh riêng lẻ nếu có
      let currentList = [...elements];
      const executed: string[] = [];
      for (const cmd of aiRes.commands) {
        const pRes = parseAndExecuteCommand(cmd, currentList, width, height);
        if (pRes.success && pRes.newElements) {
          currentList = pRes.newElements;
          executed.push(cmd);
        }
      }

      if (executed.length > 0) {
        applyGeneratedElements(currentList);
        showToast(aiRes.explanation, "success");
        const reasoningSummary = aiRes.reasoning ? `\n\n📐 Phân tích tọa độ (reasoning):\n${aiRes.reasoning}` : '';
        return {
          success: true,
          message: `${aiRes.explanation}${reasoningSummary}\n\n(${aiRes.model || targetModel} đã thực thi ${executed.length} lệnh tọa độ chuẩn xác)`,
          commands: executed,
          rawJson: aiRes.rawParsedJson,
          rawText: aiRes.rawText,
          elementCount: currentList.length,
        };
      } else {
        return {
          success: false,
          message: aiRes.error || "Không tìm thấy điểm, đoạn thẳng hoặc đường tròn hợp lệ để vẽ.",
          rawJson: aiRes.rawParsedJson,
          rawText: aiRes.rawText,
          elementCount: 0,
        };
      }
    } catch (err: any) {
      console.error("handleExecuteChatPrompt error:", err);
      return {
        success: false,
        message: `Lỗi khi vẽ: ${err?.message || String(err)}`,
      };
    }
  };

  // Preset Insertion
  const handleApplyPreset = (presetElements: GeoElement[]) => {
    // Chèn đè lên điểm đang có thì dời mẫu sang bên để hai hình không dính vào nhau
    const taken = elements.filter((el): el is PointElement => el.type === "point");
    const clashes = (offset: number) =>
      presetElements.some(
        (el) =>
          el.type === "point" &&
          taken.some((p) => Math.hypot(el.x + offset - p.x, el.y + offset - p.y) < 6),
      );
    let offset = 0;
    while (offset < 400 && clashes(offset)) offset += 40;
    const placed = offset
      ? presetElements.map((el) => translateElement(el, offset, offset))
      : presetElements;
    applyGeneratedElements(
      keepFormulaVisible([...elements, ...placed], placed.map((el) => el.id), visibleRight()),
    );
    // Không chọn sẵn cả mẫu: kéo ngay một đỉnh là hình biến đổi (nếu chọn hết thì kéo đỉnh sẽ dời cả hình)
    setSelectedIds([]);
    setCurrentTool("select");
    showToast("Đã chèn mẫu hình học vào bản vẽ");
  };

  // Đồ thị hàm số
  const handleSubmitFunction = (params: FunctionParams) => {
    const range =
      params.yFrom !== undefined && params.yTo !== undefined ? { from: params.yFrom, to: params.yTo } : null;
    const editing = functionDialog?.element;
    if (editing) {
      const { color, ...rest } = params;
      // Đổi hàm số hoặc mới bật công thức thì xếp lại chỗ cho công thức
      const moved = rest.expr !== editing.expr || (rest.showFormula && !editing.showFormula);
      const updated = elements.map((el) =>
        el.id === editing.id
          ? ({ ...el, ...rest, stroke: color, ...(moved && { formulaOffset: undefined, formulaAuto: undefined }) } as GeoElement)
          : el,
      );
      // Khoảng trục Oy là của cả hệ trục: đặt hoặc xóa cho mọi đồ thị chung gốc
      updateElementsWithHistory(
        keepFormulaVisible(setAxisRange(updated, editing.id, range), moved ? [editing.id] : [], visibleRight()),
      );
    } else {
      const stage = stageRef.current;
      const width = (stage ? stage.width() : window.innerWidth) / zoom;
      const height = (stage ? stage.height() : window.innerHeight) / zoom;
      // Bảng đang hiện trục Oxy thì đặt gốc đồ thị trùng gốc của bảng
      const center = visibleCenter();
      // Đồ thị kéo dài cả hai phía (đã cắt gọn) đặt gốc ở giữa; đồ thị thường hạ gốc xuống một chút
      const drop = diverges(params) ? 0 : 60;
      const built = buildFunction(
        elements,
        params,
        showAxes ? getCanvasOrigin(width, height) : { x: center.x, y: center.y + drop },
      );
      // Đồ thị mới để trống khoảng trục Oy thì theo khoảng đang đặt của hệ trục
      const ranged = range ? setAxisRange(built.elements, built.select[0], range) : built.elements;
      updateElementsWithHistory(keepFormulaVisible(ranged, built.select, visibleRight()));
      setSelectedIds(built.select);
    }
    setFunctionDialog(null);
    setCurrentTool("select");
  };

  // Hiển thị lại mọi đối tượng đã ẩn / đưa tên điểm về vị trí tự động
  const hiddenCount = elements.filter((el) => el.hidden).length;
  const handleShowAll = () => {
    updateElementsWithHistory(elements.map((el) => (el.hidden ? { ...el, hidden: false } : el)));
  };
  const handleResetLabels = () => {
    updateElementsWithHistory(
      elements.map((el) => (el.type === "point" ? { ...el, labelOffset: undefined } : el)),
    );
    showToast("Đã xếp lại tên các điểm", "info");
  };

  // Clipboard Export Actions
  const handleCopyAll = async () => {
    if (!stageRef.current) return;
    setIsExporting(true);
    const result = await copyStageToClipboard(
      stageRef.current,
      elements,
      [],
      "all",
    );
    setIsExporting(false);
    showToast(result.message, result.success ? "success" : "error");
  };

  const handleCopySelection = async () => {
    if (!stageRef.current) return;
    setIsExporting(true);
    const result = await copyStageToClipboard(
      stageRef.current,
      elements,
      selectedIds,
      "selection",
    );
    setIsExporting(false);
    showToast(result.message, result.success ? "success" : "error");
  };

  const handleDownloadPng = async () => {
    if (!stageRef.current) return;
    setIsExporting(true);
    const result = await copyStageToClipboard(
      stageRef.current,
      elements,
      selectedIds,
      "all",
      false,
    );
    setIsExporting(false);
    if (result.dataUrl) {
      downloadDataUrl(result.dataUrl, `hinh-hoc-toan-${Date.now()}.png`);
      showToast("Đã tải xuống ảnh PNG trong suốt — chèn vào Word bằng Insert → Pictures.");
    } else {
      showToast(result.message, "error");
    }
  };

  const handleDownloadSvg = async () => {
    try {
      const svg = await buildSvg(elements, globalLabelStyle);
      if (!svg) {
        showToast("Bản vẽ đang trống, không có gì để xuất!", "error");
        return;
      }
      downloadText(svg, `hinh-hoc-${Date.now()}.svg`, "image/svg+xml");
      showToast("Đã tải ảnh vector SVG");
    } catch (err) {
      console.error("SVG export error:", err);
      showToast("Không xuất được SVG", "error");
    }
  };

  const handleCopyTikz = async () => {
    const tikz = buildTikz(elements, globalLabelStyle);
    if (!tikz) {
      showToast("Bản vẽ đang trống, không có gì để xuất!", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(tikz);
      showToast("Đã sao chép mã TikZ — dán vào tệp LaTeX của bạn");
    } catch {
      downloadText(tikz, `hinh-hoc-${Date.now()}.tex`, "text/plain");
      showToast("Trình duyệt không cho sao chép — đã tải tệp .tex về máy", "info");
    }
  };

  // Mẫu hình đặt giữa khung vẽ đang nhìn thấy (đo lúc mở hộp mẫu)
  const openPresets = () => {
    setCanvasCenter(visibleCenter());
    setPresetsOpen(true);
  };

  // Initial empty canvas state (no default demo shapes)
  useEffect(() => {
    // Keep clean empty canvas on load
  }, []);

  // Dùng chung cho thanh công cụ dọc (máy tính) và thanh công cụ dưới đáy (điện thoại)
  const toolbarProps = {
    currentTool,
    onSelectTool: (tool: ToolType) => {
      // Đồ thị hàm số: nhập qua hộp thoại thay vì bấm lên bảng
      if (tool === "function") {
        setFunctionDialog({ element: null });
        return;
      }
      setCurrentTool(tool);
      if (tool !== "select") {
        setSelectedIds([]);
      }
    },
    canUndo: historyIndex > 0,
    canRedo: historyIndex < history.length - 1,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onClear: handleClear,
    onOpenPresets: openPresets,
  };

  return (
    <div
      className="flex flex-col w-full overflow-hidden font-sans"
      // Chiều cao đo bằng JS (xem main.tsx): một số trình duyệt điện thoại (Zalo, WebView cũ)
      // tính 100vh cao hơn phần nhìn thấy → thanh công cụ dưới đáy bị đẩy khuất
      style={{ height: "var(--app-h, 100%)" }}
    >
      {/* Top Header Bar */}
      <HeaderBar
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid(!showGrid)}
        showCrossings={showCrossings}
        onToggleCrossings={() => setShowCrossings((v) => !v)}
        showAxes={showAxes}
        onToggleAxes={() => setShowAxes(!showAxes)}
        snapToGrid={snapToGrid}
        onToggleSnap={() => setSnapToGrid(!snapToGrid)}
        selectedCount={selectedIds.length}
        onCopyAll={handleCopyAll}
        onCopySelection={handleCopySelection}
        onDownloadPng={handleDownloadPng}
        onSaveProject={handleSaveProject}
        onOpenProject={handleOpenProject}
        zoom={zoom}
        onZoomIn={() => setZoom((z) => Math.min(2.5, +(z + 0.1).toFixed(2)))}
        onZoomOut={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}
        onResetZoom={() => setZoom(1)}
        isExporting={isExporting}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen(!isChatOpen)}
        themePreference={themePreference}
        themeIsDark={themeIsDark}
        onCycleTheme={cycleTheme}
        onOpenLabelSettings={() => setLabelSettingsOpen(true)}
        onResetLabels={handleResetLabels}
        onDownloadSvg={handleDownloadSvg}
        onCopyTikz={handleCopyTikz}
        hiddenCount={hiddenCount}
        onShowAll={handleShowAll}
      />

      {/* Main Workspace: Left Toolbar + Center Canvas + Bottom Command Bar */}
      <div className="flex flex-1 min-h-0 relative overflow-hidden">
        {/* Left Toolbar */}
<Toolbar {...toolbarProps} />

        {/* Center Drawing Canvas (with bottom command input bar) */}
        <div className="flex-1 min-w-0 flex flex-col relative overflow-hidden">
          {/* Canvas Area */}
          <main className="flex-1 min-h-0 relative w-full">
            <CanvasArea
              currentTool={currentTool}
              elements={elements}
              onElementsChange={updateElementsWithHistory}
              selectedIds={selectedIds}
              onSelectIds={setSelectedIds}
              showGrid={showGrid}
              showAxes={showAxes}
              snapToGrid={snapToGrid}
              stageRef={stageRef}
              onOpenLatexDialog={handleOpenLatex}
              onEditLatexElement={handleEditLatexElement}
              onSelectionPositionChange={setSelectionPos}
              zoom={zoom}
              globalLabelStyle={globalLabelStyle}
              moveWholeGroup={moveWholeGroup}
              onNotice={(message) => showToast(message, "info")}
              showCrossings={showCrossings}
              onEditFunction={(id) => {
                const target = elements.find((el) => el.id === id);
                if (target?.type === "function") setFunctionDialog({ element: target });
              }}
            />

            {currentTool === "select" && elements.length > 0 && (
              <button
                onClick={() => setMoveWholeGroup((v) => !v)}
                aria-pressed={moveWholeGroup}
                title="Bật: kéo gì cũng dời cả cụm hình liên kết. Tắt: kéo điểm xanh để biến đổi hình (giữ Shift để dời cả cụm)."
                style={{ bottom: propertyBarBottom ? propertyBarBottom + 16 : 12 }}
                className={`absolute left-3 z-10 flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-sm transition-colors ${
                  moveWholeGroup
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Move className="h-3.5 w-3.5" />
                Kéo cả khối
              </button>
            )}

            {/* Bảng thuộc tính của đối tượng đang chọn */}
            <FloatingPropertyBar
              key={selectedIds.join(",")}
              selectedElement={currentTool === "select" ? selectedElement : null}
              selectedCount={currentTool === "select" ? selectedIds.length : 0}
              anchor={selectionPos}
              crossingCount={selectedCrossings.length}
              onTakeCrossings={handleTakeCrossings}
              onBottomHeight={setPropertyBarBottom}
              onUpdateElement={handleUpdateElement}
              onDeleteElement={handleDeleteSelected}
              onDuplicateElement={handleDuplicate}
              onBringToFront={handleBringToFront}
              onSendToBack={handleSendToBack}
              onEditLatex={handleEditLatex}
              rightInset={chatInset}
              onEditFunction={() => {
                if (selectedElement?.type === "function") setFunctionDialog({ element: selectedElement });
              }}
              onRelease={() => {
                if (!selectedElement) return;
                updateElementsWithHistory(releasePoint(elements, selectedElement.id));
              }}
              onHide={() => {
                if (!selectedElement) return;
                const labelOnly = selectedIds[0].startsWith("label-");
                updateElementsWithHistory(
                  elements.map((el) =>
                    el.id !== selectedElement.id
                      ? el
                      : labelOnly
                      ? ({ ...el, label: "" } as GeoElement)
                      : { ...el, hidden: true },
                  ),
                );
                setSelectedIds([]);
                showToast("Đã ẩn đối tượng — mở menu Thêm → Hiện đối tượng ẩn để xem lại", "info");
              }}
            />
          </main>

          {/* Bottom Coordinate Command Input Bar */}
          <CommandInputBar
            onExecute={handleExecuteCommand}
            lastMessage={lastCommandMessage}
          />

          {/* Thanh công cụ dưới đáy (chỉ điện thoại dựng đứng): công cụ chính + Hoàn tác / Làm lại */}
          <MobileToolbar {...toolbarProps} />
        </div>
      </div>

      {/* LaTeX formula modal dialog */}
      <LatexDialog
        isOpen={latexDialogOpen}
        initialLatex={editingLatexElement?.latex || "A"}
        initialFontSize={editingLatexElement?.fontSize || 22}
        initialColor={editingLatexElement?.color || "#0f172a"}
        onSave={handleSaveLatex}
        onClose={() => setLatexDialogOpen(false)}
      />

      {functionDialog && (
        <FunctionDialog
          initial={functionDialog.element}
          initialRange={functionDialog.element && axisRange(functionDialog.element, elements)}
          defaultShowAxes={!showAxes}
          onSubmit={handleSubmitFunction}
          onClose={() => setFunctionDialog(null)}
        />
      )}

      {/* Preset Geometry Figures modal */}
      <PresetsModal
        isOpen={presetsOpen}
        onClose={() => setPresetsOpen(false)}
        onApplyPreset={handleApplyPreset}
        canvasCenter={canvasCenter}
      />

      {/* Global & Point Label Settings modal */}
      <LabelSettingsModal
        isOpen={labelSettingsOpen}
        onClose={() => setLabelSettingsOpen(false)}
        currentStyle={globalLabelStyle}
        onSave={handleSaveGlobalLabelStyle}
      />

      {/* Right AI & Vietnamese Chat Sidebar */}
      <RightChatSidebar
        isOpen={isChatOpen}
        onToggleOpen={() => setIsChatOpen(!isChatOpen)}
        onExecutePrompt={handleExecuteChatPrompt}
        onClearChat={() => {
          chatHistoryRef.current = [];
        }}
        canUndo={toolbarProps.canUndo}
        canRedo={toolbarProps.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      {/* Hidden file input for opening saved project sessions */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".edukit,.json"
        style={{ display: "none" }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-16 short:bottom-4 left-3 right-3 md:left-auto md:right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border border-slate-200 bg-white text-slate-800 animate-in slide-in-from-bottom-5 duration-200">
          {toast.type === "success" && (
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          )}
          {toast.type === "error" && (
            <AlertCircle className="w-5 h-5 text-rose-500" />
          )}
          {toast.type === "info" && <Info className="w-5 h-5 text-blue-500" />}
          <span className="text-xs font-semibold">{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default App;
