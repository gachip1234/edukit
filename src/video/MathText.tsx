import katex from 'katex'
import { normalizeMath } from './mathNormalize'

// Chữ thường xen công thức $...$ hoặc $$...$$, \textbf{...} ngoài công thức thì in đậm.
export default function MathText({ text }: { text: string }) {
  const parts = normalizeMath(text).split(/(\$\$[^$]+\$\$|\$[^$]+\$|\\textbf\{[^{}]*\})/g)
  return (
    <span className="whitespace-pre-line">
      {parts.map((part, i) => {
        if (part.startsWith('\\textbf{')) return <b key={i}>{part.slice(8, -1)}</b>
        if (part.length < 3 || !part.startsWith('$') || !part.endsWith('$')) return part
        const formula = part.replace(/^\$\$?|\$\$?$/g, '')
        // trust mặc định là false nên công thức không chèn được liên kết hay HTML
        return <span key={i} dangerouslySetInnerHTML={{ __html: katex.renderToString(formula, { throwOnError: false }) }} />
      })}
    </span>
  )
}
