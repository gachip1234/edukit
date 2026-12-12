/** Hàm thuần xử lý câu trả lời: tách lời nói, chia câu, đọc công thức thành chữ. */

export interface Split {
  spoken: string | null;
  closed: boolean;
  written: string;
}

/** Tách phần <noi>…</noi> (cô đọc thành tiếng) khỏi lời giải viết. */
export function splitAnswer(full: string): Split {
  const m = full.match(/<noi>([\s\S]*?)(<\/noi>|$)/i);
  if (!m || m.index === undefined) return { spoken: null, closed: false, written: full.trim() };
  const closed = !!m[2];
  const written = closed ? (full.slice(0, m.index) + full.slice(m.index + m[0].length)).trim() : full.slice(0, m.index).trim();
  return { spoken: m[1].trim(), closed, written };
}

/** Khi AI quên phần lời nói: đổi công thức sang chữ để đọc được. */
export function speakable(t: string): string {
  return t
    .replace(/\$+([^$]*)\$+/g, (_, x: string) => ' ' + x + ' ')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1 phần $2')
    .replace(/\\sqrt\{([^}]*)\}/g, 'căn bậc hai của $1')
    .replace(/\^2|²/g, ' bình phương')
    .replace(/\^3|³/g, ' lập phương')
    .replace(/\\cdot|\\times|×/g, ' nhân ')
    .replace(/:|\\div|÷/g, ' chia ')
    .replace(/=/g, ' bằng ')
    .replace(/\+/g, ' cộng ')
    .replace(/[−-]/g, ' trừ ')
    .replace(/\\[a-z]+/gi, ' ')
    .replace(/[{}\\*#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chia lời nói thành từng câu ngắn (gộp câu quá ngắn) để đọc nối tiếp. */
export function sentences(text: string): string[] {
  const parts = text.replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*\s*/g) || [text];
  const out: string[] = [];
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length && out[out.length - 1].length + s.length < 90) out[out.length - 1] += ' ' + s;
    else out.push(s);
  }
  return out;
}

export type Segment = { kind: 'text' | 'bold' | 'math'; value: string };

/** Chia một dòng lời giải thành chữ thường, chữ đậm (**…**) và công thức ($…$). */
export function lineSegments(line: string): Segment[] {
  const out: Segment[] = [];
  const re = /(\$\$[^$]+\$\$|\$[^$\n]+\$|\\\([^)]*\\\)|\*\*[^*]+\*\*)/g;
  let last = 0;
  for (const m of line.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ kind: 'text', value: line.slice(last, i) });
    const v = m[0];
    if (v.startsWith('**')) out.push({ kind: 'bold', value: v.slice(2, -2) });
    else if (v.startsWith('$$')) out.push({ kind: 'math', value: v.slice(2, -2) });
    else if (v.startsWith('\\(')) out.push({ kind: 'math', value: v.slice(2, -2) });
    else out.push({ kind: 'math', value: v.slice(1, -1) });
    last = i + v.length;
  }
  if (last < line.length) out.push({ kind: 'text', value: line.slice(last) });
  return out;
}
