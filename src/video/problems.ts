export type Problem = { label: string; text: string; on: boolean }

export const MCQ_LABEL = 'Phần trắc nghiệm'

/** Có từ 3 dòng phương án A. B. C. D. trở lên thì coi là câu trắc nghiệm. */
const hasOptions = (text: string) => (text.match(/^[ \t]*\(?[A-D][.)][ \t]/gm) ?? []).length >= 3 || (text.match(/\b[A-D]\.\s/g) ?? []).length >= 3

/** Bỏ dòng tiêu đề phần ("PHẦN II. TỰ LUẬN") dính ở cuối một khối. */
const trimSection = (text: string) => text.replace(/\n[ \t]*(?:phần|PHẦN)\b[^\n]*$/u, '').trim()

/**
 * Tách một đề gõ hoặc dán vào thành từng bài theo "Bài 1", "Câu 2"...
 * Các câu trắc nghiệm (có phương án A, B, C, D) được gộp thành MỘT bài "Phần trắc nghiệm" đứng đầu.
 * Ít hơn 2 bài thì trả về mảng rỗng.
 */
export function splitExam(source: string): Problem[] {
  let essays: Problem[] = []
  let quiz: string[] = []
  for (const word of ['Bài', 'Câu']) {
    const marker = new RegExp(`^[ \\t]*${word}[ \\t]*\\d+[ \\t]*[.:)(]`, 'gimu')
    const starts = [...source.matchAll(marker)].map((match) => match.index)
    if (starts.length < 2) continue
    // dòng mở đầu kiểu "Toán lớp 9" đi kèm từng bài để AI biết chương trình
    const head = source.slice(0, starts[0]).trim()
    const first = head.split('\n')[0].trim()
    const grade = first.length < 60 && /lớp|toán/i.test(first) ? `${first}\n` : ''
    // phần trước bài đầu tiên mà có phương án A-D là phần trắc nghiệm
    if (hasOptions(head)) quiz = [trimSection(head.replace(first, grade ? '' : first)).trim()]
    essays = starts.map((start, i) => {
      const text = trimSection(source.slice(start, starts[i + 1]))
      return { label: text.match(/^\D+\d+/)?.[0] ?? `${word} ${i + 1}`, text: grade + text, on: true }
    })
    // trong số các bài vừa tách, bài có phương án A-D cũng thuộc phần trắc nghiệm
    quiz = [...quiz, ...essays.filter((item) => hasOptions(item.text)).map((item) => item.text.replace(grade, ''))]
    essays = essays.filter((item) => !hasOptions(item.text))
    if (quiz.length) {
      essays.unshift({ label: MCQ_LABEL, text: grade + quiz.join('\n\n'), on: true })
    }
    return essays.length > 1 ? essays : []
  }
  return []
}
