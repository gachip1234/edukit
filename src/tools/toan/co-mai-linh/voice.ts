/** Giọng nói và micro của cô Mai Linh. */
import { sentences } from './answer';
import { geminiTts } from './gemini';

export interface Mouth {
  talk(on: boolean): void;
  level(v: number): void;
}

export interface Speaker {
  speak(text: string): void;
  stop(): void;
  readonly speaking: boolean;
}

let audioCtx: AudioContext | null = null;
const ensureAudio = () => {
  if (!audioCtx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (C) audioCtx = new C();
  }
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
};

/** Mở khóa âm thanh trong một lần chạm (iPhone chỉ cho phát tiếng sau thao tác của người dùng). */
export function unlockAudio() {
  const ctx = ensureAudio();
  if (ctx) {
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, 22050);
    s.connect(ctx.destination);
    s.start(0);
  }
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis?.speak(u);
  } catch {
    /* máy không có giọng đọc */
  }
}

/** Miệng mấp máy theo nhịp khi không đo được âm lượng thật. */
function syllables(mouth: () => Mouth | null) {
  let iv = 0;
  return {
    start() {
      mouth()?.talk(true);
      clearInterval(iv);
      iv = window.setInterval(() => mouth()?.level(0.25 + Math.random() * 0.65), 95);
    },
    stop() {
      clearInterval(iv);
      mouth()?.talk(false);
    },
  };
}

/** Chọn giọng nữ tiếng Việt; chỉ có giọng nam (ví dụ Microsoft An, NamMinh) thì trả về null. */
export function pickFemaleVoice<T extends { name: string }>(voices: T[]): T | null {
  for (const p of [/hoai/i, /linh/i, /google/i, /female|nữ/i]) {
    const found = voices.find((v) => p.test(v.name));
    if (found) return found;
  }
  return voices.find((v) => !/namminh|\ban\b|\bmale\b/i.test(v.name)) ?? null;
}

/** Giọng nữ tiếng Việt có sẵn trong máy (dự phòng khi Gemini không đọc được). */
export function browserSpeaker(mouth: () => Mouth | null, onMaleOnly?: () => void): Speaker & { readonly can: boolean } {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  let voice: SpeechSynthesisVoice | null = null;
  let maleOnly = false;
  const pick = () => {
    const vs = synth?.getVoices().filter((v) => /^vi/i.test(v.lang)) ?? [];
    voice = pickFemaleVoice(vs);
    maleOnly = !voice && vs.length > 0;
  };
  pick();
  synth?.addEventListener?.('voiceschanged', pick);
  const m = syllables(mouth);
  let speaking = false;
  return {
    get can() {
      return !!voice;
    },
    get speaking() {
      return speaking;
    },
    speak(text) {
      if (!synth) return;
      if (!voice) pick();
      synth.cancel();
      // Không để cô đọc bằng giọng nam: chỉ hiện chữ
      if (maleOnly) {
        onMaleOnly?.();
        return;
      }
      const parts = sentences(text);
      parts.forEach((s, i) => {
        const u = new SpeechSynthesisUtterance(s);
        if (voice) u.voice = voice;
        u.lang = voice?.lang || 'vi-VN';
        u.rate = 0.98;
        u.pitch = 1.2;
        u.onstart = () => {
          speaking = true;
          m.start();
        };
        u.onend = u.onerror = () => {
          if (i === parts.length - 1) {
            speaking = false;
            m.stop();
          }
        };
        synth.speak(u);
      });
    },
    stop() {
      synth?.cancel();
      speaking = false;
      m.stop();
    },
  };
}

/**
 * Giọng Gemini: đọc từng câu, tải trước câu sau, miệng cô khớp theo âm lượng thật.
 * Lỗi giọng Gemini (hết lượt, khóa chưa hỗ trợ) thì chuyển sang giọng của máy.
 */
export function geminiSpeaker(mouth: () => Mouth | null, fallback: Speaker, onFallback: (reason: string) => void): Speaker {
  const cache = new Map<string, Promise<ArrayBuffer>>();
  let token = 0;
  let src: AudioBufferSourceNode | null = null;
  let speaking = false;
  let abort: AbortController | null = null;
  const fetchAudio = (s: string) => {
    let p = cache.get(s);
    if (!p) {
      p = geminiTts(s, abort?.signal).catch((e) => {
        cache.delete(s);
        throw e;
      });
      cache.set(s, p);
      if (cache.size > 60) cache.delete(cache.keys().next().value as string);
    }
    return p;
  };
  const stopAudio = () => {
    try {
      src?.stop();
    } catch {
      /* đã dừng */
    }
    src = null;
  };
  return {
    get speaking() {
      return speaking || fallback.speaking;
    },
    async speak(text) {
      const my = ++token;
      stopAudio();
      fallback.stop();
      abort = new AbortController();
      const parts = sentences(text);
      const ctx = ensureAudio();
      if (!ctx) {
        fallback.speak(text);
        return;
      }
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      an.connect(ctx.destination);
      const buf = new Uint8Array(an.fftSize);
      let raf = 0;
      const meter = () => {
        an.getByteTimeDomainData(buf);
        let s = 0;
        for (const v of buf) s += (v - 128) ** 2;
        mouth()?.level(Math.min(1, Math.sqrt(s / buf.length) / 28));
        raf = requestAnimationFrame(meter);
      };
      speaking = true;
      mouth()?.talk(true);
      meter();
      try {
        for (let i = 0; i < parts.length; i++) {
          const data = await fetchAudio(parts[i]);
          if (i + 1 < parts.length) fetchAudio(parts[i + 1]).catch(() => {});
          if (my !== token) return;
          const ab = await ctx.decodeAudioData(data.slice(0));
          if (my !== token) return;
          await new Promise<void>((res) => {
            src = ctx.createBufferSource();
            src.buffer = ab;
            src.connect(an);
            src.onended = () => res();
            src.start();
          });
        }
      } catch (e) {
        if (my === token && (e as Error)?.name !== 'AbortError') {
          onFallback((e as Error)?.message || '');
          fallback.speak(parts.join(' '));
        }
      } finally {
        cancelAnimationFrame(raf);
        if (my === token) {
          speaking = false;
          mouth()?.talk(false);
        }
      }
    },
    stop() {
      token++;
      abort?.abort();
      stopAudio();
      speaking = false;
      mouth()?.talk(false);
      fallback.stop();
    },
  };
}

/* ---------- Micro ---------- */

type SR = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

export const hasSpeechInput = () => {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
};

/** Nghe học sinh nói bằng tiếng Việt; trả về hàm dừng. */
export function listen(opts: { onText(t: string): void; onDone(t: string): void; onError(blocked: boolean): void }): () => void {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  const C = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!C) {
    opts.onError(false);
    return () => {};
  }
  const rec = new C();
  rec.lang = 'vi-VN';
  rec.interimResults = true;
  rec.continuous = false;
  let text = '';
  rec.onresult = (e) => {
    let s = '';
    for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
    text = s;
    opts.onText(s);
  };
  rec.onend = () => opts.onDone(text.trim());
  rec.onerror = (e) => opts.onError(e.error === 'not-allowed' || e.error === 'service-not-allowed');
  try {
    rec.start();
  } catch {
    opts.onError(false);
  }
  return () => {
    try {
      rec.stop();
    } catch {
      /* đã dừng */
    }
  };
}
