// Chuẩn hóa chữ có công thức để HIỂN THỊ: mọi công thức về dạng $...$, kể cả khi người dùng dán thiếu dấu $.
// Chỉ dùng để hiện lên màn hình, không đổi đề bài gửi đi.

const DELIMITED = /(\$\$[^$]+\$\$|\$[^$]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\\begin\{(\w+\*?)\}[\s\S]+?\\end\{\2\}|\\textbf\{[^{}]*\})/

function isMathWord(word: string): boolean {
  const w = word.replace(/[.,;:?]+$/, '')
  if (!w || /^[a-hA-H1-9][).]$/.test(w)) return false // a) b) 1. là số thứ tự
  if (!/^[\x21-\x7e°±×÷≤≥≠≈√∠△⊥∥πΔ²³]+$/.test(w)) return false // có dấu tiếng Việt thì là chữ
  if (/[\\^_{}]/.test(w)) return true
  if (/[a-z]{4,}/i.test(w)) return false
  return /[0-9+\-*/=<>()|°±×÷≤≥≠≈√∠△⊥∥πΔ²³]/.test(w) || /^([a-z]|[A-Z]{1,4}|[abmnxyz]{2,3})$/.test(w)
}

// một cụm chỉ được coi là công thức khi có lệnh, mũ, chỉ số hoặc phép toán
const STRONG = /[\\^_=<>+*/≤≥≠≈√∠⊥∥]|\d-|-\d|[a-z]\s-\s/

function wrapBare(text: string): string {
  const tokens = text.split(/(\s+)/)
  let out = ''
  let run = ''
  let depth = 0 // đang ở trong { } thì gom tiếp, ví dụ \text{ cm}

  const flush = () => {
    let [, body, tail] = run.match(/^([\s\S]*?)([\s.,;:?]*)$/)!
    const name = body.match(/^([A-Z]\s+)(?=\()/) // "tại A (AB < AC)": A là chữ, phần trong ngoặc mới là công thức
    if (name) {
      out += name[1]
      body = body.slice(name[1].length)
    }
    out += STRONG.test(body) ? `$${body}$${tail}` : run
    run = ''
  }

  for (const token of tokens) {
    const space = /^\s*$/.test(token)
    if (depth > 0 || (!space && isMathWord(token)) || (space && run && !token.includes('\n'))) {
      run += token
      depth += (token.match(/\{/g)?.length ?? 0) - (token.match(/\}/g)?.length ?? 0)
      if (depth === 0 && /[.;:?]$/.test(token)) flush() // hết câu
    } else {
      flush()
      out += token
    }
  }
  flush()
  return out
}

export function normalizeMath(text: string): string {
  // split với 2 nhóm: [chữ, công thức, tên môi trường, chữ, ...]
  const parts = text.split(DELIMITED)
  let out = ''
  for (let i = 0; i < parts.length; i += 3) {
    out += wrapBare(parts[i])
    const math = parts[i + 1]
    if (math === undefined) continue
    if (math.startsWith('\\(')) out += `$${math.slice(2, -2).trim()}$`
    else if (math.startsWith('\\[')) out += `$$${math.slice(2, -2).trim()}$$`
    else if (math.startsWith('\\begin')) out += `$$${math}$$`
    else out += math
  }
  return out
}
