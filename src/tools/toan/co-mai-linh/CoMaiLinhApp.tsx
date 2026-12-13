import React, { useCallback, useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { House, KeyRound, Mic, Play, SendHorizontal, Volume2, VolumeX } from 'lucide-react';
import { subjectHref, toolHref } from '../../../app/router';
import { toolsOf, type ToolId } from '../../registry';
import { readApiKey, saveApiKey } from '../../dung-chung/tao-de-kiem-tra/apiKey';
import { GRADES, MAX_Q, SUGGEST, type Grade } from './prompt';
import { lineSegments, speakable, splitAnswer } from './answer';
import { MaiLinhError, streamAnswer, type Turn } from './gemini';
import { browserSpeaker, geminiSpeaker, hasSpeechInput, listen, unlockAudio, type Speaker } from './voice';
import type { Avatar } from './avatar';

interface Msg {
  id: number;
  who: 'student' | 'teacher';
  text: string;
  pending?: boolean;
  error?: boolean;
  say?: string;
}

const store = {
  get<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem('edukit_mailinh_' + k);
      return v == null ? d : (JSON.parse(v) as T);
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem('edukit_mailinh_' + k, JSON.stringify(v));
    } catch {
      /* bỏ qua */
    }
  },
};

const iconBtn = 'w-11 h-11 short:w-9 short:h-9 shrink-0 rounded-xl border border-slate-300 bg-white text-slate-800 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40';
let nextId = 1;

/** Một dòng lời giải: "Bước n:" và "Đáp số:" in đậm, công thức hiện bằng KaTeX. */
const AnswerLine: React.FC<{ line: string }> = ({ line }) => {
  const m = line.match(/^(Bước\s*\d+\s*:|Đáp số\s*:)\s*(.*)$/i);
  const rest = m ? m[2] : line.replace(/^[-*]\s+/, '• ');
  const isAns = !!m && /^Đáp/i.test(m[1]);
  return (
    <p className={isAns ? 'mt-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-900' : ''}>
      {m && <b>{m[1]} </b>}
      {lineSegments(rest).map((s, i) =>
        s.kind === 'math' ? (
          <span key={i} dangerouslySetInnerHTML={{ __html: katex.renderToString(s.value, { throwOnError: false, output: 'html' }) }} />
        ) : s.kind === 'bold' ? (
          <strong key={i}>{s.value}</strong>
        ) : (
          <React.Fragment key={i}>{s.value}</React.Fragment>
        ),
      )}
    </p>
  );
};

const CoMaiLinhApp: React.FC = () => {
  const [grade, setGrade] = useState<Grade>(() => {
    const g = store.get<number>('grade', 7);
    return (GRADES as readonly number[]).includes(g) ? (g as Grade) : 7;
  });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [voiceOn, setVoiceOn] = useState(() => store.get('voice', true));
  const [started, setStarted] = useState(false);
  const [listening, setListening] = useState(false);
  const [tip, setTip] = useState(false);
  const [bubble, setBubble] = useState('');
  const [prog, setProg] = useState<string | null>('Đang mời cô vào lớp…');
  const [keyOpen, setKeyOpen] = useState(() => !readApiKey());
  const [key, setKey] = useState(readApiKey);
  const [toast, setToast] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const avatarRef = useRef<Avatar | null>(null);
  const speakerRef = useRef<Speaker | null>(null);
  const historyRef = useRef<Turn[]>([]);
  const stopMicRef = useRef<(() => void) | null>(null);
  const voiceRef = useRef(voiceOn);
  useEffect(() => {
    voiceRef.current = voiceOn;
  }, [voiceOn]);
  const warnedRef = useRef(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // Cô Mai Linh 3D: tải lười three.js + three-vrm; khi công cụ bị ẩn thì tạm dừng cho đỡ tốn pin.
  useEffect(() => {
    const mouth = () => avatarRef.current;
    if (!speakerRef.current) {
      const fb = browserSpeaker(mouth, () => {
        setToast('Máy này chỉ có giọng Việt nam nên cô không đọc. Nhập khóa Gemini hoặc mở bằng Microsoft Edge để nghe giọng nữ.');
      });
      speakerRef.current = geminiSpeaker(mouth, fb, () => {
        if (warnedRef.current || !readApiKey()) return;
        warnedRef.current = true;
        setToast('Giọng Gemini chưa đọc được (khóa chưa hỗ trợ hoặc hết lượt), cô tạm dùng giọng của máy.');
      });
    }
    let cancelled = false;
    if (avatarRef.current) avatarRef.current.pause(false);
    else if (canvasRef.current) {
      const cv = canvasRef.current;
      import('./avatar')
        .then(({ createAvatar }) => {
          if (cancelled || avatarRef.current) return;
          const a = createAvatar(cv, (l, t) => setProg(t ? `Đang mời cô vào lớp… ${Math.round((l / t) * 100)}%` : `Đang mời cô vào lớp… ${(l / 1048576).toFixed(1)} MB`));
          avatarRef.current = a;
          a.ready.then(() => setProg(null)).catch(() => setProg('Máy chưa hiện được hình 3D, cô vẫn trả lời bằng chữ nhé.'));
        })
        .catch(() => setProg('Máy chưa hiện được hình 3D, cô vẫn trả lời bằng chữ nhé.'));
    }
    return () => {
      cancelled = true;
      avatarRef.current?.pause(true);
      speakerRef.current?.stop();
      stopMicRef.current?.();
      setListening(false);
    };
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => {
      if (!speakerRef.current?.speaking) setBubble('');
    }, 12000);
    return () => clearTimeout(t);
  }, [bubble]);

  const say = useCallback((text: string, force = false) => {
    if (!text) return;
    setBubble(text);
    if (voiceRef.current || force) speakerRef.current?.speak(text);
  }, []);

  const patch = (id: number, p: Partial<Msg>) => setMsgs((ms) => ms.map((m) => (m.id === id ? { ...m, ...p } : m)));

  const ask = async (raw: string) => {
    const question = raw.trim().slice(0, MAX_Q);
    if (!question || busy) return;
    unlockAudio();
    if (!started) setStarted(true);
    speakerRef.current?.stop();
    if (!readApiKey()) {
      setKeyOpen(true);
      setToast('Thầy cô nhập khóa Gemini trước để cô trả lời nhé.');
      return;
    }
    const sid = nextId++;
    const tid = nextId++;
    setMsgs((ms) => [...ms, { id: sid, who: 'student', text: question }, { id: tid, who: 'teacher', text: '', pending: true }]);
    setBusy(true);
    avatarRef.current?.nod();
    let spokenStarted = false;
    let full = '';
    try {
      full = await streamAnswer(grade, question, historyRef.current.slice(-6), (text) => {
        full = text;
        const { spoken, closed } = splitAnswer(text);
        if (spoken) setBubble(spoken);
        if (closed && spoken && !spokenStarted) {
          spokenStarted = true;
          say(spoken);
        }
        patch(tid, { text, pending: !splitAnswer(text).written });
      });
      const { spoken, written } = splitAnswer(full);
      const toSay = spoken || speakable(written).split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
      if (!spokenStarted) say(toSay);
      patch(tid, { text: full, pending: false, say: toSay });
      historyRef.current = [...historyRef.current, { role: 'user' as const, text: question }, { role: 'model' as const, text: full }].slice(-12);
    } catch (e) {
      const text = e instanceof MaiLinhError ? e.message : 'Cô chưa trả lời được, có lẽ mạng đang chập chờn. Em gửi lại câu hỏi nhé.';
      patch(tid, { text, pending: false, error: true });
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    unlockAudio();
    setStarted(true);
    avatarRef.current?.wave();
    const hi = `Chào em! Cô là cô Mai Linh. Em đang học lớp ${grade} phải không? Em hỏi cô bài Toán nào cũng được nhé.`;
    setMsgs((ms) => [...ms, { id: nextId++, who: 'teacher', text: `<noi>${hi}</noi>`, say: hi }]);
    say(hi);
  };

  const showTip = () => {
    inputRef.current?.focus();
    setTip(true);
    setTimeout(() => setTip(false), 7000);
  };

  const toggleMic = () => {
    unlockAudio();
    if (listening) {
      stopMicRef.current?.();
      return;
    }
    if (!hasSpeechInput()) {
      showTip();
      return;
    }
    speakerRef.current?.stop();
    setListening(true);
    stopMicRef.current = listen({
      onText: (t) => setQ(t),
      onDone: (t) => {
        setListening(false);
        stopMicRef.current = null;
        if (t) {
          setQ('');
          void ask(t);
        }
      },
      onError: () => {
        setListening(false);
        stopMicRef.current = null;
        showTip();
      },
    });
  };

  const pickGrade = (g: Grade) => {
    setGrade(g);
    store.set('grade', g);
    historyRef.current = [];
    avatarRef.current?.nod();
  };

  const toggleVoice = () => {
    const v = !voiceOn;
    setVoiceOn(v);
    store.set('voice', v);
    if (!v) speakerRef.current?.stop();
  };

  const saveKey = () => {
    saveApiKey(key);
    setKeyOpen(false);
    warnedRef.current = false;
    setToast(key.trim() ? 'Đã lưu khóa trong trình duyệt này.' : 'Đã xóa khóa khỏi trình duyệt này.');
  };

  return (
    <div className="flex flex-col w-full overflow-hidden bg-white" style={{ height: 'var(--app-h, 100%)' }}>
      <header className="shrink-0 h-14 short:h-12 px-2 md:px-4 flex items-center gap-1.5 md:gap-2 border-b border-slate-200 bg-white">
        <a href={subjectHref('toan')} title="Về danh sách công cụ môn Toán" aria-label="Về danh sách công cụ môn Toán" className="w-10 h-10 short:w-8 short:h-8 shrink-0 rounded-xl bg-blue-600 text-white flex items-center justify-center">
          <House className="w-5 h-5" />
        </a>
        <a href={subjectHref('toan')} className="hidden md:inline text-sm text-blue-700 px-1">
          Toán /
        </a>
        <select value="co-mai-linh" onChange={(e) => (window.location.hash = toolHref(e.target.value as ToolId))} aria-label="Chuyển công cụ" className="min-w-0 h-11 short:h-9 px-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900">
          {toolsOf('toan').map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <div className="flex-1" />
        <button type="button" onClick={toggleVoice} aria-pressed={voiceOn} title={voiceOn ? 'Tắt giọng cô' : 'Bật giọng cô'} aria-label={voiceOn ? 'Tắt giọng cô' : 'Bật giọng cô'} className={iconBtn}>
          {voiceOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>
        <button type="button" onClick={() => setKeyOpen((o) => !o)} aria-pressed={keyOpen} title="Khóa Gemini" aria-label="Khóa Gemini" className={`${iconBtn} relative`}>
          <KeyRound className="w-5 h-5" />
          <span className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${readApiKey() ? 'bg-emerald-500' : 'bg-amber-500'}`} />
        </button>
      </header>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        {/* Sân khấu: cô Mai Linh 3D, nền trong suốt */}
        <section
          aria-label="Cô Mai Linh"
          onClick={() => avatarRef.current?.wave(1.4)}
          className={`relative shrink-0 bg-gradient-to-b from-sky-100 to-blue-50 md:w-[42%] md:h-auto ${started ? 'h-[30%] short:h-[40%]' : 'h-[42%]'} transition-[height] duration-300`}
        >
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
          {prog && <p className="absolute inset-x-0 top-3 text-center text-xs font-semibold text-slate-600">{prog}</p>}
          {bubble && (
            <p className="absolute left-2 bottom-2 max-w-[70%] md:max-w-[80%] px-3 py-2 rounded-2xl rounded-bl-sm bg-white/95 text-slate-900 text-sm shadow-md line-clamp-4">{bubble}</p>
          )}
        </section>

        <div className="flex-1 min-h-0 flex flex-col">
          <div role="group" aria-label="Chọn lớp" className="shrink-0 px-2 pt-2 flex gap-1.5 overflow-x-auto">
            {GRADES.map((g) => (
              <button key={g} type="button" onClick={() => pickGrade(g)} aria-pressed={g === grade} className={`h-9 px-3 rounded-lg border text-sm font-semibold shrink-0 ${g === grade ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                Lớp {g}
              </button>
            ))}
          </div>

          {keyOpen && (
            <section className="shrink-0 m-2 p-3 rounded-xl border border-amber-300 bg-amber-50 flex flex-col gap-2 text-sm text-slate-800">
              <label className="font-semibold">
                Khóa Gemini (chỉ lưu trong trình duyệt này, dùng chung với các công cụ AI khác của EduKit)
                <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" placeholder="Dán khóa lấy tại aistudio.google.com" className="mt-1 h-10 w-full px-2 rounded-lg border border-slate-300 bg-white font-normal text-slate-900" />
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                <button type="button" onClick={saveKey} className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold">
                  Lưu khóa
                </button>
                <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-blue-700 underline">
                  Lấy khóa miễn phí
                </a>
              </div>
              <p className="text-xs text-slate-600">Cô dùng Gemini 3.8 Flash để giải bài và Gemini 3.8 Flash TTS (giọng Vindemiatrix) để nói. Nếu khóa chưa dùng được giọng Gemini, cô đọc bằng giọng tiếng Việt của máy.</p>
            </section>
          )}

          <div ref={logRef} role="log" aria-live="polite" className="flex-1 min-h-0 overflow-y-auto px-3 py-2 flex flex-col gap-2">
            {!started && msgs.length === 0 && (
              <div className="m-auto text-center flex flex-col items-center gap-3 py-4">
                <p className="text-sm text-slate-600 max-w-xs">Cô Mai Linh giải Toán lớp 6 đến 9 theo sách Kết nối tri thức, nói cho em nghe và viết lời giải từng bước.</p>
                <button type="button" onClick={start} className="h-12 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow">
                  Vào học cùng cô
                </button>
              </div>
            )}
            {msgs.map((m) => {
              if (m.who === 'student')
                return (
                  <div key={m.id} className="self-end max-w-[85%] px-3 py-2 rounded-2xl rounded-br-sm bg-blue-600 text-white text-sm whitespace-pre-wrap break-words">
                    {m.text}
                  </div>
                );
              const { spoken, written } = splitAnswer(m.text);
              const lines = (written || spoken || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
              return (
                <div key={m.id} className={`self-start max-w-[92%] px-3 py-2 rounded-2xl rounded-bl-sm text-sm leading-relaxed border ${m.error ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-slate-200 bg-slate-50 text-slate-900'}`}>
                  {m.pending && !lines.length ? <p className="text-slate-500">Cô đang suy nghĩ…</p> : m.error ? <p>{m.text}</p> : lines.map((l, i) => <AnswerLine key={i} line={l} />)}
                  {m.say && !m.pending && (
                    <button type="button" onClick={() => { unlockAudio(); say(m.say!, true); }} className="mt-1.5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
                      <Play className="w-3.5 h-3.5" /> Nghe cô nói
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {msgs.length < 4 && (
            <div className="shrink-0 px-2 pb-1 flex gap-1.5 overflow-x-auto">
              {SUGGEST[grade].map((s) => (
                <button key={s} type="button" onClick={() => void ask(s)} disabled={busy} className="h-9 px-3 shrink-0 rounded-full border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-800 disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          )}

          {tip && (
            <p role="status" className="shrink-0 mx-2 mb-1 px-3 py-2 rounded-xl bg-blue-50 text-blue-900 text-xs">
              Em chạm biểu tượng micro trên bàn phím điện thoại rồi nói câu hỏi, cô sẽ nghe nhé.
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = q;
              setQ('');
              void ask(v);
            }}
            className="shrink-0 p-2 flex items-center gap-1.5 border-t border-slate-200"
          >
            <button type="button" onClick={toggleMic} aria-pressed={listening} title={listening ? 'Dừng nghe' : 'Nói câu hỏi'} aria-label={listening ? 'Dừng nghe' : 'Nói câu hỏi'} className={`${iconBtn} ${listening ? 'bg-rose-600 border-rose-600 text-white animate-pulse' : ''}`}>
              <Mic className="w-5 h-5" />
            </button>
            <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} maxLength={MAX_Q} enterKeyHint="send" placeholder={listening ? 'Cô đang nghe em nói…' : 'Em hỏi cô bài Toán nào?'} aria-label="Câu hỏi" className="flex-1 min-w-0 h-11 short:h-9 px-3 rounded-xl border border-slate-300 bg-white text-base text-slate-900" />
            <button type="submit" disabled={busy || !q.trim()} aria-label="Gửi câu hỏi" title="Gửi câu hỏi" className="w-11 h-11 short:w-9 short:h-9 shrink-0 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center disabled:opacity-40">
              <SendHorizontal className="w-5 h-5" />
            </button>
          </form>
          <p className="shrink-0 px-3 pb-2 text-[11px] text-slate-500">Cô Mai Linh là trợ lí AI, có thể nhầm. Em kiểm tra lại với sách và thầy cô nhé.</p>
        </div>
      </div>

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg bg-slate-900 text-white">
          {toast}
        </div>
      )}
    </div>
  );
};

export default CoMaiLinhApp;
