export type Problem = { label: string; text: string; on: boolean }

/** Tách một đề gõ hoặc dán vào thành từng bài theo "Bài 1", "Câu 2"... Ít hơn 2 bài thì trả về mảng rỗng. */
export function splitExam(source: string): Problem[] {
  for (const word of ['Bài', 'Câu']) {
    const marker = new RegExp(`^[ \\t]*${word}[ \\t]*\\d+[ \\t]*[.:)(]`, 'gimu')
    const starts = [...source.matchAll(marker)].map((match) => match.index)
    if (starts.length < 2) continue
    // dòng mở đầu kiểu "Toán lớp 9" đi kèm từng bài để AI biết chương trình
    const head = source.slice(0, starts[0]).trim()
    const grade = head.length < 200 && /lớp|toán/i.test(head) ? `${head}\n` : ''
    return starts.map((start, i) => {
      const text = source.slice(start, starts[i + 1]).trim()
      return { label: text.match(/^\D+\d+/)?.[0] ?? `${word} ${i + 1}`, text: grade + text, on: true }
    })
  }
  return []
}
