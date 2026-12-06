/** Bản xem trước của đề: vẽ lại đúng danh sách khối dùng để xuất Word/PDF. */
import React, { createContext, useContext } from 'react';
import { parseRuns, type Block, type Cell, type Run } from './examDoc';
import type { ExamTemplate } from './model';
import type { MathEngine } from './math';
import { toPlainMath } from './plainMath';

/** Công thức LaTeX → SVG vector của MathJax (giống hệt bản PDF) */
const EngineCtx = createContext<MathEngine | null>(null);

export const MathSpan: React.FC<{ run: Run }> = ({ run }) => {
  const engine = useContext(EngineCtx);
  const m = engine?.svg(run.t, !!run.display);
  if (!m) return <span style={{ fontStyle: 'italic' }}>{engine ? toPlainMath(run.t) : '…'}</span>;
  return <span style={{ display: 'inline-block', lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: m.svg }} />;
};

const runs = (rs: Run[]) =>
  rs.map((r, i) =>
    r.math ? (
      <MathSpan key={i} run={r} />
    ) : (
      <span key={i} style={{ fontWeight: r.b ? 700 : 400, fontStyle: r.i ? 'italic' : 'normal', textDecoration: r.u ? 'underline' : undefined, whiteSpace: 'pre-wrap' }}>
        {r.t}
      </span>
    ),
  );

const Para: React.FC<{ b: Extract<Block, { k: 'p' }>; t: ExamTemplate }> = ({ b, t }) => (
  <p style={{ margin: `${(b.before ?? 0) * 0.8}px 0 ${(b.after ?? 2) * 0.8}px`, textAlign: b.align ?? 'left', paddingLeft: (b.indent ?? 0) * 37.8, fontSize: `${(b.size ?? 1) * 100}%`, lineHeight: 1.15 * t.lineSpacing, minHeight: '1em' }}>{runs(b.runs)}</p>
);

const Tbl: React.FC<{ b: Extract<Block, { k: 'table' }> }> = ({ b }) => {
  const sum = b.widths.reduce((a, c) => a + c, 0);
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: b.size * 1.333, margin: '2px 0 8px' }}>
      <colgroup>{b.widths.map((w, i) => <col key={i} style={{ width: `${(w / sum) * 100}%` }} />)}</colgroup>
      <tbody>
        {b.rows.map((row: Cell[], ri) => (
          <tr key={ri} style={{ background: ri < b.headRows ? '#e7ecf3' : undefined }}>
            {row.map((c, ci) => (
              <td key={ci} colSpan={c.span} style={{ border: '1px solid #333', padding: '2px 4px', textAlign: c.align ?? 'left', fontWeight: c.b ? 700 : 400, whiteSpace: 'pre-line', verticalAlign: 'middle' }}>
                {c.t}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export const Preview: React.FC<{ blocks: Block[]; template: ExamTemplate; engine: MathEngine | null }> = ({ blocks, template: t, engine }) => {
  return (
    <EngineCtx.Provider value={engine}>
  <div
    className="canvas-paper mx-auto shadow-lg"
    style={{ width: '210mm', minHeight: '297mm', padding: `${t.marginCm}cm`, boxSizing: 'border-box', fontFamily: "'Times New Roman', Tinos, Times, serif", fontSize: t.fontSize * 1.333, color: '#000', background: '#fff' }}
  >
    {blocks.map((b, i) => {
      switch (b.k) {
        case 'p':
          return <Para key={i} b={b} t={t} />;
        case 'rule':
          return <hr key={i} style={{ border: 0, borderTop: '1px solid #000', margin: '4px 0 8px' }} />;
        case 'break':
          return <div key={i} style={{ margin: '24px -2cm', borderTop: '2px dashed #94a3b8', textAlign: 'center', fontSize: 11, color: '#64748b', padding: 4 }}>sang trang mới</div>;
        case 'cols':
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: `${b.widths[0]}fr ${b.widths[1]}fr` }}>
              <div>{b.left.map((x, j) => x.k === 'p' && <Para key={j} b={x} t={t} />)}</div>
              <div>{b.right.map((x, j) => x.k === 'p' && <Para key={j} b={x} t={t} />)}</div>
            </div>
          );
        case 'options':
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: `repeat(${b.cols}, 1fr)`, paddingLeft: '0.7cm', lineHeight: 1.15 * t.lineSpacing }}>
              {b.items.map((it, j) => <div key={j}>{runs(it)}</div>)}
            </div>
          );
        case 'img':
          return <img key={i} src={b.src} alt="Hình vẽ của câu hỏi" style={{ display: 'block', margin: '4px auto 6px', width: `${b.widthCm}cm`, maxWidth: '100%' }} />;
        case 'table':
          return <Tbl key={i} b={b} />;
      }
    })}
  </div>
    </EngineCtx.Provider>
  );
};

/** Văn bản có công thức $…$ hiển thị tại chỗ (dùng khi soạn câu hỏi) */
export const RichText: React.FC<{ text: string; engine: MathEngine | null }> = ({ text, engine }) => (
  <EngineCtx.Provider value={engine}>
    <div style={{ fontFamily: "'Times New Roman', Tinos, serif", fontSize: 17, lineHeight: 1.5 }} className="text-slate-900">
      {text.split('\n').map((line, i) => (
        <div key={i}>{runs(parseRuns(line))}</div>
      ))}
    </div>
  </EngineCtx.Provider>
);
