/** Xuất đề thành tệp Word (.docx) từ danh sách khối. Phông Times New Roman, khổ A4. */
import type { Block, Cell, Run } from './examDoc';
import { buildBlocks, hasMath } from './examDoc';
import { loadMath } from './math';
import { toPlainMath } from './plainMath';
import type { ExamDoc } from './model';

const TWIP_PER_CM = 567;

export async function buildDocx(doc: ExamDoc): Promise<Blob> {
  const D = await import('docx');
  const blocks = buildBlocks(doc);
  const engine = hasMath(blocks) ? await loadMath() : null;
  const t = doc.template;
  const FONT = 'Times New Roman';
  const base = Math.round(t.fontSize * 2);
  const pageW = 11906;
  const margin = Math.round(t.marginCm * TWIP_PER_CM);
  const contentW = pageW - 2 * margin;
  const line = Math.round(t.lineSpacing * 240);

  const align = (a?: string) =>
    a === 'center' ? D.AlignmentType.CENTER : a === 'right' ? D.AlignmentType.RIGHT : a === 'justify' ? D.AlignmentType.JUSTIFIED : D.AlignmentType.LEFT;

  type Child = InstanceType<typeof D.TextRun>;
  const runs = (rs: Run[], scale = 1, force?: { bold?: boolean }): Child[] =>
    rs.flatMap((x): Child[] => {
      if (x.math) {
        // Công thức LaTeX → phương trình gốc của Word (sửa được trong Word)
        const omml = engine?.omml(x.t, !!x.display);
        if (omml) return [D.ImportedXmlComponent.fromXmlString(omml) as unknown as Child];
        return [new D.TextRun({ text: toPlainMath(x.t), italics: true, font: FONT, size: Math.round(base * scale) })];
      }
      // Xuống dòng trong một đoạn
      return x.t.split('\n').flatMap((part, i) => [
        new D.TextRun({ text: part, bold: x.b || force?.bold, italics: x.i, underline: x.u ? {} : undefined, font: FONT, size: Math.round(base * scale), break: i > 0 ? 1 : undefined }),
      ]);
    });

  const noBorder = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder };
  const cellNoBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };

  const paragraph = (b: Extract<Block, { k: 'p' }>) =>
    new D.Paragraph({
      children: runs(b.runs, b.size ?? 1),
      alignment: align(b.align),
      indent: b.indent ? { left: Math.round(b.indent * TWIP_PER_CM) } : undefined,
      spacing: { line, before: Math.round((b.before ?? 0) * 20), after: Math.round((b.after ?? 2) * 20) },
      keepNext: b.keepNext,
      keepLines: true,
    });

  const cellParagraphs = (text: string, o: { bold?: boolean; align?: string; size: number }) =>
    text.split('\n').map(
      (l) =>
        new D.Paragraph({
          children: [new D.TextRun({ text: l, bold: o.bold, font: FONT, size: Math.round(o.size * 2) })],
          alignment: align(o.align),
          spacing: { before: 20, after: 20, line: 250 },
        }),
    );

  const widthsTo = (ws: number[], total: number) => {
    const sum = ws.reduce((a, b) => a + b, 0);
    const out = ws.map((w) => Math.floor((w / sum) * total));
    out[out.length - 1] += total - out.reduce((a, b) => a + b, 0);
    return out;
  };

  const children: (InstanceType<typeof D.Paragraph> | InstanceType<typeof D.Table>)[] = [];

  const render = (b: Block) => {
    switch (b.k) {
      case 'p':
        children.push(paragraph(b));
        break;
      case 'rule':
        children.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: '000000', space: 1 } }, spacing: { after: 120 } }));
        break;
      case 'break':
        children.push(new D.Paragraph({ children: [new D.PageBreak()] }));
        break;
      case 'cols': {
        const [wl, wr] = widthsTo(b.widths, contentW);
        const side = (blocks: Block[]) => blocks.filter((x): x is Extract<Block, { k: 'p' }> => x.k === 'p').map(paragraph);
        children.push(
          new D.Table({
            width: { size: contentW, type: D.WidthType.DXA },
            columnWidths: [wl, wr],
            borders: noBorders,
            rows: [new D.TableRow({ children: [wl, wr].map((w, i) => new D.TableCell({ width: { size: w, type: D.WidthType.DXA }, borders: cellNoBorders, children: side(i === 0 ? b.left : b.right) })) })],
          }),
        );
        break;
      }
      case 'img': {
        const bin = atob(b.src.split(',')[1] ?? '');
        const data = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        const wpx = Math.round((b.widthCm / 2.54) * 96);
        children.push(
          new D.Paragraph({
            alignment: D.AlignmentType.CENTER,
            keepNext: false,
            spacing: { before: 40, after: 80 },
            children: [new D.ImageRun({ type: 'png', data, transformation: { width: wpx, height: Math.round(wpx * b.ratio) }, altText: { title: 'Hình vẽ', description: 'Hình vẽ của câu hỏi', name: 'hinh' } })],
          }),
        );
        break;
      }
      case 'options': {
        const n = b.cols;
        const w = Math.floor((contentW - 400) / n);
        const rows: InstanceType<typeof D.TableRow>[] = [];
        for (let i = 0; i < b.items.length; i += n) {
          const group = b.items.slice(i, i + n);
          while (group.length < n) group.push([]);
          rows.push(
            new D.TableRow({
              cantSplit: true,
              children: group.map((it) => new D.TableCell({ width: { size: w, type: D.WidthType.DXA }, borders: cellNoBorders, children: [new D.Paragraph({ children: runs(it), spacing: { line, after: 20 } })] })),
            }),
          );
        }
        children.push(
          new D.Table({
            width: { size: w * n, type: D.WidthType.DXA },
            columnWidths: Array(n).fill(w),
            indent: { size: 400, type: D.WidthType.DXA },
            borders: noBorders,
            rows,
          }),
        );
        break;
      }
      case 'table': {
        const cols = b.widths.length;
        const ws = widthsTo(b.widths, contentW);
        const rows = b.rows.map((row: Cell[], ri) => {
          let col = 0;
          return new D.TableRow({
            cantSplit: true,
            tableHeader: ri < b.headRows,
            children: row.map((c) => {
              const span = Math.min(c.span ?? 1, cols - col);
              const width = ws.slice(col, col + span).reduce((a, x) => a + x, 0);
              col += span;
              return new D.TableCell({
                width: { size: width, type: D.WidthType.DXA },
                columnSpan: span > 1 ? span : undefined,
                verticalAlign: D.VerticalAlign.CENTER,
                shading: ri < b.headRows ? { type: D.ShadingType.CLEAR, fill: 'E7ECF3', color: 'auto' } : undefined,
                margins: { top: 30, bottom: 30, left: 70, right: 70 },
                children: cellParagraphs(c.t, { bold: c.b, align: c.align, size: b.size }),
              });
            }),
          });
        });
        children.push(new D.Table({ width: { size: contentW, type: D.WidthType.DXA }, columnWidths: ws, rows }));
        children.push(new D.Paragraph({ spacing: { after: 0 }, children: [] }));
        break;
      }
    }
  };
  blocks.forEach(render);

  const footerChildren = [
    ...(t.footerText ? [new D.TextRun({ text: t.footerText + (t.showPageNumber ? '   –   ' : ''), font: FONT, size: 20 })] : []),
    ...(t.showPageNumber
      ? [
          new D.TextRun({ text: 'Trang ', font: FONT, size: 20 }),
          new D.TextRun({ children: [D.PageNumber.CURRENT], font: FONT, size: 20 }),
          new D.TextRun({ text: ' / ', font: FONT, size: 20 }),
          new D.TextRun({ children: [D.PageNumber.TOTAL_PAGES], font: FONT, size: 20 }),
        ]
      : []),
  ];

  const file = new D.Document({
    creator: 'EduKit',
    title: `${doc.meta.examName} – ${doc.meta.subject}`,
    styles: { default: { document: { run: { font: FONT, size: base }, paragraph: { spacing: { line } } } } },
    sections: [
      {
        properties: { page: { size: { width: pageW, height: 16838 }, margin: { top: margin, bottom: margin, left: margin, right: margin } } },
        footers: footerChildren.length ? { default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: footerChildren })] }) } : undefined,
        children,
      },
    ],
  });
  return D.Packer.toBlob(file);
}
