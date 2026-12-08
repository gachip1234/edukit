/** Sinh câu hỏi bằng Gemini theo từng hàng của ma trận. Khóa API dùng chung với công cụ Hình phẳng. */
import { DEFAULT_FIGURE_WIDTH_CM, SCENE_WIDTH_CM, figureProblems } from './figure';
import { API_KEY_STORAGE, readApiKey, saveApiKey } from './apiKey';
import { VALID_TEXT_MODELS, extractCleanJson, getCachedModel, sanitizeModelName, setCachedModel } from '../../../utils/geminiAiService';
import {
  LEVELS,
  QTYPES,
  levelLabel,
  perQuestionPoints,
  newId,
  typeLabel,
  type ExamDoc,
  type Level,
  type MatrixRow,
  type QType,
  type Question,
} from './model';

export { API_KEY_STORAGE, readApiKey, saveApiKey };

export interface Want {
  type: QType;
  level: Level;
  count: number;
}

const LEVEL_HELP: Record<Level, string> = {
  biet: 'Biết: nhận biết, nhớ lại, nêu được khái niệm, công thức, sự kiện; không cần suy luận nhiều.',
  hieu: 'Hiểu: giải thích, so sánh, phân biệt, áp dụng trực tiếp một quy tắc vào tình huống quen thuộc.',
  vd: 'Vận dụng: giải quyết tình huống mới hoặc thực tiễn, cần nhiều bước suy luận hoặc kết hợp kiến thức.',
};

const FORMAT_HELP: Record<QType, string> = {
  tn: 'type "tn": "stem" là câu hỏi; "options" đúng 4 phương án (không ghi A., B. ở đầu); "answer" là một chữ cái A, B, C hoặc D. Chỉ MỘT phương án đúng, ba phương án nhiễu hợp lý (lỗi sai thường gặp). Đáp án đúng đặt ở các vị trí khác nhau giữa các câu.',
  ds: 'type "ds": "stem" là đoạn dẫn hoặc tình huống chung; "statements" đúng 4 ý (không ghi a), b) ở đầu), mỗi ý có "text" và "correct" (true/false). Trộn ý đúng và ý sai, không để cả 4 ý cùng đúng hoặc cùng sai; mức độ các ý tăng dần.',
  tln: 'type "tln": "stem" là câu hỏi có đáp số duy nhất; "answer" là đáp số ngắn (một số hoặc một từ/cụm rất ngắn), "solution" là lời giải ngắn.',
  tl: 'type "tl" (TỰ LUẬN, KHÔNG phải trắc nghiệm, thường gồm 2–3 ý): tuyệt đối KHÔNG có phương án A, B, C, D, "options" để mảng rỗng, "stem" là đề bài tự luận yêu cầu trình bày lời giải, nếu có nhiều ý thì mỗi ý a), b), c) xuống dòng riêng (dùng ký tự xuống dòng \\n); "solution" là hướng dẫn chấm đầy đủ lời giải từng ý và từng bước, mỗi bước ghi điểm trong ngoặc, ví dụ "(0,5 điểm)", tổng điểm các bước bằng điểm của câu.',
};

function buildPrompt(doc: ExamDoc, row: MatrixRow, wants: Want[], avoid: string[]): string {
  const { meta, config } = doc;
  const list = wants
    .map((w) => `- ${w.count} câu ${typeLabel(w.type).toLowerCase()}, mức ${levelLabel(w.level)} (mỗi câu ${String(perQuestionPoints(row, w.type, w.level, config)).replace('.', ',')} điểm)`)
    .join('\n');
  const types = [...new Set(wants.map((w) => w.type))];
  const levels = [...new Set(wants.map((w) => w.level))];
  return `Bạn là giáo viên giàu kinh nghiệm, đang ra đề kiểm tra bằng tiếng Việt theo ma trận và bản đặc tả.

THÔNG TIN ĐỀ
- Môn: ${meta.subject}, lớp ${meta.grade}. Kỳ kiểm tra: ${meta.examName}. Thời gian: ${meta.minutes} phút.
${doc.orientation.trim() ? `- Định hướng của bài kiểm tra:\n"""\n${doc.orientation.trim().slice(0, 3000)}\n"""` : ''}

NỘI DUNG CẦN RA CÂU
- Chủ đề: ${row.topic || '(không ghi)'}
- Đơn vị kiến thức: ${row.unit || '(không ghi)'}
- Yêu cầu cần đạt (đặc tả): ${row.spec || '(không ghi, bám theo chương trình môn học hiện hành)'}

CẦN TẠO CHÍNH XÁC
${list}

MỨC ĐỘ
${levels.map((l) => `- ${LEVEL_HELP[l]}`).join('\n')}

ĐỊNH DẠNG TỪNG LOẠI
${types.map((t) => `- ${FORMAT_HELP[t]}`).join('\n')}

QUY TẮC
- Câu hỏi phải bám sát đặc tả, đúng kiến thức và đúng mức độ, rõ ràng, một cách hiểu duy nhất, văn phong phù hợp học sinh lớp ${meta.grade}.
- Mọi trường hợp đều ghi "solution": lời giải hoặc giải thích ngắn gọn cho giáo viên.
- Mọi công thức, ký hiệu toán học, vật lí, hóa học viết bằng LaTeX đặt trong dấu $...$ (công thức dài hoặc quan trọng đứng riêng một dòng thì dùng $$...$$). Chữ thường không phải công thức để ngoài dấu $. Viết theo chuẩn sách giáo khoa Việt Nam:
  + Phân số dùng \\dfrac{a}{b}; căn \\sqrt{x}, \\sqrt[3]{x}; lũy thừa x^{2}, chỉ số dưới x_{1}; số thập phân dùng dấu phẩy trong ngoặc nhọn: 2{,}5 (không viết 2.5 hay 2,5 trong công thức).
  + Quan hệ: \\leqslant, \\geqslant, \\neq, \\approx, \\in, \\notin, \\subset, \\cup, \\cap, \\Rightarrow, \\Leftrightarrow; tập số \\mathbb{R}, \\mathbb{N}, \\mathbb{Z}, \\mathbb{Q}; phép nhân \\cdot hoặc \\times, phép chia \\colon hoặc :.
  + Hình học: tam giác $\\triangle ABC$; góc $\\widehat{ABC}$ (hoặc $\\widehat{A}$); số đo độ 60^\\circ; vectơ $\\overrightarrow{AB}$; vuông góc \\perp, song song \\parallel; đồng dạng \\backsim, bằng nhau \\equiv chỉ khi cần; đoạn thẳng AB, độ dài $AB = 5\\ \\text{cm}$; cung $\\overset{\\frown}{AB}$.
  + Đơn vị và chữ trong công thức bọc bằng \\text{...}, có khoảng cách trước đơn vị: $v = 5\\ \\text{m/s}$, $S = 12\\ \\text{cm}^{2}$, $20\\%$ viết 20\\%. Hóa học: \\mathrm{H_2SO_4}, \\mathrm{Fe^{3+}}.
  + Hệ phương trình dùng \\begin{cases} ... \\end{cases}, ngoặc co giãn dùng \\left( ... \\right), hàm số dùng \\sin, \\cos, \\tan, \\log, \\ln. Không dùng \\( \\), \\[ \\], không chèn ký tự Unicode như ≤ ≥ √ ² trong công thức, không để dấu $ lẻ.
  + Mỗi biểu thức đặt trọn trong một cặp $...$ (đừng cắt nhỏ "x" và "= 3" thành hai công thức). Trong chuỗi JSON nhớ nhân đôi dấu gạch chéo ngược (\\\\dfrac).
- "stem" chỉ chứa nội dung câu hỏi: KHÔNG ghi "Bài 5", "Câu 2" hay số điểm "(1,0 điểm)" ở đầu (đề tự đánh số và ghi điểm).
- Hình trong đề: chỉ thêm khi thật sự cần; "figure" để chuỗi rỗng và "scene" để chuỗi rỗng nếu không cần.
  + Hình hình học hoặc đồ thị hàm số cần để làm được bài: "figure" là CHUỖI JSON mô tả hình (mẫu bên dưới), không mô tả lại hình bằng lời quá dài trong đề. QUY TRÌNH VẼ ĐÚNG: (1) KHÔNG tự tính lượng giác: điểm có góc hoặc độ dài cho trước thì khai báo bằng cách dựng, ví dụ {"from":"A","angle":60,"dist":4} (cách A một đoạn 4, tia hợp với Ox góc 60° ngược chiều kim đồng hồ), {"along":["A","B"],"dist":3}, {"mid":["A","B"]}, {"on":["A","B"],"t":0.5}, {"foot":"A","line":["B","C"]} (chân đường vuông góc); (2) chọn đơn vị tọa độ bằng đơn vị trong đề (đề ghi 10 m thì hai điểm cách nhau 10); hai đường song song thì cùng hướng angle; hình thang cân đáy lớn 10, đáy nhỏ 6, cao 5 thì A(-3,5), B(3,5), D(-5,0), C(5,0); (3) vẽ đủ các nét đề nhắc tới (đường cao, đường chéo, tia, đường phụ); điểm phụ dùng để dựng nhưng đề không nêu tên thì thêm vào "hide_labels" (không chấm, không ghi nhãn); đường thẳng/tia gọi bằng chữ thường (a, b, x, y) thì ghi nhãn bằng "texts", không đặt trùng với nhãn điểm; (4) ghi số đo bằng "labels" như {"seg":["A","B"],"text":"6 m"} và "angles" với "label":"60°" (hình sẽ bị kiểm tra: số ghi phải khớp tọa độ). Nếu không chắc đúng thì chọn hình đơn giản hơn nhưng chính xác.
  + Bài toán thực tế (đo chiều cao, khoảng cách, thang dựa tường, bóng nắng, bể nước, hộp quà, sân vườn, mảnh đất, tiền lãi, giảm giá...): thêm trường "scene" là mô tả cảnh bằng tiếng Việt để vẽ tranh hoạt hình minh họa tình huống. Mô tả nêu rõ nhân vật, vật thể và vị trí (ví dụ "Hai bạn học sinh đứng hai bên bờ một hồ nước, có hai cọc tiêu cắm ở hai bờ"), tuyệt đối KHÔNG đưa số liệu, chữ hay ký hiệu vào mô tả. Câu thực tế cần thêm sơ đồ hình học (tam giác, tứ giác, độ dài...) thì ghi thêm "figure" hình học; hai trường độc lập, tranh đứng trước sơ đồ. Câu thuần túy tính toán không có bối cảnh vật thể thì không cần "scene".
${FIGURE_HELP}
- Không lặp ý giữa các câu${avoid.length ? ', và không trùng với các câu đã có sau đây:\n' + avoid.map((s) => `  + ${s.slice(0, 140)}`).join('\n') : '.'}
- Trả về JSON đúng dạng {"questions":[{"type","level","stem","options","answer","statements","solution","figure","scene"}]}. "level" là một trong "biet", "hieu", "vd". Trường không dùng thì để mảng rỗng hoặc chuỗi rỗng.`;
}

function missingFigurePrompt(q: Question): string {
  return `Câu hỏi dưới đây nhắc tới hình hoặc biểu đồ nhưng chưa có hình. Hãy viết chuỗi JSON mô tả hình phù hợp, đúng với mọi số liệu trong đề (biểu đồ thống kê dùng "chart", hình hình học dùng điểm/đoạn như mẫu; các góc và độ dài dựng bằng {"from":...,"angle":...,"dist":...}).

ĐỀ: ${q.stem}

${FIGURE_HELP}

Trả về JSON {"figure": "<chuỗi JSON mô tả hình>"}.`;
}

function repairPrompt(q: Question, problems: string[]): string {
  return `Hình vẽ cho câu hỏi dưới đây có số liệu mâu thuẫn với tọa độ. Hãy viết lại CHÍNH XÁC chuỗi JSON mô tả hình sao cho mọi góc, độ dài, góc vuông đúng như đề. Dựng điểm bằng cách khai báo {"from":"A","angle":độ,"dist":độ dài} thay vì tự tính tọa độ.

ĐỀ: ${q.stem}

HÌNH HIỆN TẠI: ${q.figure?.spec}

LỖI: ${problems.join('; ')}

${FIGURE_HELP}

Trả về JSON {"figure": "<chuỗi JSON mô tả hình>"}.`;
}

const FIGURE_HELP = `MẪU "figure" (chuỗi JSON, mọi trường tùy chọn; điểm có thể là [x,y] hoặc cách dựng như trên):
  {"points":{"A":[0,3],"B":[-2,0],"C":[4,0],"H":[0,0]},"polygons":[["A","B","C"]],"segments":[["A","H","dashed"]],"labels":[{"seg":["B","C"],"text":"6 cm"}],"circles":[{"center":"O","radius":2}],"right_angles":[["A","H","B"]],"angles":[{"points":["B","A","C"],"label":"60°"}],"ticks":[["A","B"],["A","C"]],"texts":[{"at":[1,1],"text":"a"}],"hide_labels":["H"]}
  - "points": tên điểm → [x,y]; "polygons": danh sách đa giác theo tên đỉnh; "segments": [điểm1, điểm2] hoặc thêm "dashed" cho nét đứt; "circles": tâm + "radius" hoặc "through" (đi qua điểm); "right_angles": [điểm1, đỉnh góc vuông, điểm2]; "angles": cung góc với nhãn; "ticks": gạch đánh dấu hai đoạn bằng nhau.
  - Biểu đồ thống kê (câu có "biểu đồ", "bảng số liệu" thì PHẢI kèm hình): {"chart":{"type":"pie","title":"Thể loại sách yêu thích","data":[["Truyện tranh",40],["Văn học",25]],"unit":"%"}} (type "pie" quạt tròn hoặc "bar" cột; unit "%" khi giá trị là phần trăm). Biểu đồ cột kép / nhiều dãy: {"chart":{"type":"bar","title":"...","unit":"học sinh","categories":["8A","8B","8C"],"series":[{"name":"Toán","values":[12,15,10]},{"name":"Ngữ văn","values":[10,8,14]}]}} (tên cột ngắn gọn, mỗi dãy có đủ số giá trị như số categories). Dữ liệu trên biểu đồ phải đúng với số liệu trong đề; đề đã cho hết số liệu bằng chữ thì vẫn vẽ biểu đồ để học sinh đọc.
  - Đồ thị hàm số: {"graph":{"expr":"x^2-2*x","x":[-2,4],"y":[-2,8],"points":[[1,-1,"I"]]}} (dùng x, ^, sin, cos, sqrt, abs, ln).
  - Giá trị số trong JSON viết dạng số thập phân có dấu chấm.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING', enum: ['tn', 'ds', 'tln', 'tl'] },
          level: { type: 'STRING', enum: ['biet', 'hieu', 'vd'] },
          stem: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' } },
          answer: { type: 'STRING' },
          statements: {
            type: 'ARRAY',
            items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, correct: { type: 'BOOLEAN' } }, required: ['text', 'correct'] },
          },
          solution: { type: 'STRING' },
          figure: { type: 'STRING' },
          scene: { type: 'STRING' },
        },
        required: ['type', 'level', 'stem', 'solution'],
      },
    },
  },
  required: ['questions'],
};

export class AiError extends Error {}

async function callGemini(prompt: string, signal?: AbortSignal, schema: object = SCHEMA): Promise<string> {
  const key = readApiKey().trim();
  if (!key) throw new AiError('Chưa có Gemini API Key. Bấm nút 🔑 để nhập khóa (dùng chung với công cụ Hình học phẳng).');
  const preferred = sanitizeModelName(getCachedModel());
  const queue = [preferred, ...VALID_TEXT_MODELS.filter((m) => m !== preferred)];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    for (let i = 0; i < queue.length; i++) {
      const model = queue[i];
      const generationConfig: Record<string, unknown> = {
        maxOutputTokens: 16384,
        responseMimeType: 'application/json',
        responseSchema: schema,
        thinkingConfig: { thinkingLevel: 'low' },
      };
      const send = () =>
        fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig }),
          signal: controller.signal,
        });
      let res = await send();
      if (res.status === 400) {
        const t = await res.clone().text().catch(() => '');
        if (/thinking/i.test(t)) {
          delete generationConfig.thinkingConfig;
          res = await send();
        }
      }
      if (res.status === 404 && i < queue.length - 1) continue;
      if (res.status === 429) throw new AiError('API Key đang chạm giới hạn lượt gọi. Đợi khoảng một phút rồi bấm tạo tiếp (các câu đã tạo vẫn được giữ).');
      if (res.status === 503) throw new AiError('Máy chủ Google đang quá tải. Đợi vài giây rồi thử lại.');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg: string = err?.error?.message || `HTTP ${res.status}`;
        if (/api key|permission|unauth/i.test(msg) || res.status === 401 || res.status === 403) throw new AiError('API Key không hợp lệ hoặc chưa được cấp quyền. Kiểm tra lại khóa.');
        throw new AiError(`Lỗi từ Google (${model}): ${msg}`);
      }
      const data = await res.json();
      const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
      if (!text) throw new AiError('AI không trả về nội dung. Thử lại.');
      setCachedModel(model);
      return text;
    }
    throw new AiError('Không có mô hình Gemini nào dùng được với khóa này.');
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (signal?.aborted) throw new AiError('Đã dừng.');
    if ((e as Error)?.name === 'AbortError') throw new AiError('Quá thời gian chờ AI. Thử lại hoặc giảm số câu mỗi lần.');
    throw new AiError(`Không kết nối được tới Gemini: ${(e as Error)?.message ?? e}`);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Giữ công thức LaTeX; đưa \( \) và \[ \] về $ và $$, bỏ dấu $ lẻ */
export function tidyMath(input: string): string {
  let s = input.replace(/\r/g, '').replace(/\\\(([\s\S]+?)\\\)/g, '$$$1$').replace(/\\\[([\s\S]+?)\\\]/g, '$$$$$1$$$$');
  const stripped = s.replace(/\$\$|\\\$/g, '');
  if (((stripped.match(/\$/g) ?? []).length % 2) === 1) s = s.replace(/(?<!\\)\$/g, '');
  return s;
}
const str = (v: unknown) => (typeof v === 'string' ? tidyMath(v).trim() : '');

/** Chuẩn hóa một câu AI trả về; null nếu thiếu phần bắt buộc */
export function normalizeQuestion(raw: unknown, rowId: string, points: Record<QType, number>): Question | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const type = QTYPES.find((t) => t.id === r.type)?.id;
  const level = LEVELS.find((l) => l.id === r.level)?.id;
  if (!type || !level) return null;
  const stem = str(r.stem);
  if (!stem) return null;
  const q: Question = { id: newId('q'), rowId, type, level, stem, options: [], answer: '', statements: [], solution: str(r.solution), points: points[type] };
  if (type === 'tn') {
    const opts = Array.isArray(r.options) ? r.options.map((o) => str(o).replace(/^[A-Da-d][.):]\s+/, '')) : [];
    const answer = str(r.answer).toUpperCase().match(/[A-D]/)?.[0] ?? '';
    if (opts.length !== 4 || opts.some((o) => !o) || !answer) return null;
    q.options = opts;
    q.answer = answer;
  } else if (type === 'ds') {
    const st = Array.isArray(r.statements) ? r.statements : [];
    const items = st
      .map((s) => ({ text: str((s as { text?: unknown })?.text).replace(/^[a-d][.)]\s+/i, ''), correct: (s as { correct?: unknown })?.correct === true }))
      .filter((s) => s.text);
    if (items.length !== 4) return null;
    q.statements = items;
  } else if (type === 'tln') {
    q.answer = str(r.answer);
    if (!q.answer) return null;
  } else {
    if (!q.solution) return null;
    // Tự luận không có phương án: bỏ các dòng A. B. C. D. nếu AI lỡ chép vào đề
    const lines = q.stem.split('\n');
    const opt = lines.filter((x) => /^\s*[A-D][.)]\s+\S/.test(x));
    if (opt.length >= 3) q.stem = lines.filter((x) => !opt.includes(x)).join('\n').trim();
    if (!q.stem) return null;
  }
  const sc = typeof r.scene === 'string' ? r.scene.trim() : '';
  if (sc) q.scene = { spec: JSON.stringify({ scene: sc }, null, 2), widthCm: SCENE_WIDTH_CM };
  const fig = str(r.figure);
  if (fig) {
    try {
      const v = JSON.parse(fig);
      if (typeof v === 'object' && v !== null && !Array.isArray(v)) q.figure = { spec: JSON.stringify(v, null, 2), widthCm: typeof v.scene === 'string' ? SCENE_WIDTH_CM : DEFAULT_FIGURE_WIDTH_CM };
    } catch {
      /* bỏ hình nếu AI trả JSON hỏng; câu hỏi vẫn dùng được */
    }
  }
  return q;
}

/** Tạo câu cho một hàng ma trận. Trả về các câu hợp lệ và số câu còn thiếu. */
export async function generateForRow(
  doc: ExamDoc,
  row: MatrixRow,
  wants: Want[],
  signal?: AbortSignal,
): Promise<{ questions: Question[]; missing: number }> {
  const asked = wants.filter((w) => w.count > 0);
  if (asked.length === 0) return { questions: [], missing: 0 };
  const avoid = doc.questions.filter((q) => q.rowId === row.id).map((q) => q.stem);
  // Mỗi loại câu một lượt gọi riêng: gọi chung nhiều loại thì AI hay chỉ trả về trắc nghiệm
  const quota = new Map(asked.map((w) => [`${w.type}:${w.level}`, w.count]));
  const questions: Question[] = [];
  const types = [...new Set(asked.map((w) => w.type))];
  for (const type of types) {
    const part = asked.filter((w) => w.type === type);
    const prompt = buildPrompt(doc, row, part, [...avoid, ...questions.map((q) => q.stem)]);
    let parsed: { questions?: unknown[] } | null = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
      const text = await callGemini(prompt, signal);
      try {
        parsed = extractCleanJson(text);
      } catch {
        parsed = null;
      }
    }
    if (!parsed || !Array.isArray(parsed.questions)) throw new AiError('AI trả về dữ liệu không đọc được. Bấm tạo lại.');
    // Nhận đúng số câu theo từng ô, bỏ phần dư
    for (const raw of parsed.questions) {
      const q = normalizeQuestion(raw, row.id, doc.config.points);
      if (q) q.points = perQuestionPoints(row, q.type, q.level, doc.config);
      if (!q) continue;
      const key = `${q.type}:${q.level}`;
      const left = quota.get(key) ?? 0;
      if (left <= 0) continue;
      quota.set(key, left - 1);
      questions.push(q);
    }
  }
  // Hình có số liệu mâu thuẫn (góc, góc vuông, độ dài): nhờ AI sửa lại một lần
  for (const q of questions) {
    if (!q.figure || signal?.aborted) continue;
    const problems = figureProblems(q.figure.spec);
    if (!problems.length) continue;
    try {
      const text = await callGemini(repairPrompt(q, problems), signal, { type: 'OBJECT', properties: { figure: { type: 'STRING' } }, required: ['figure'] });
      const fixed = (extractCleanJson(text) as { figure?: unknown })?.figure;
      if (typeof fixed === 'string') {
        const v = JSON.parse(fixed);
        if (typeof v === 'object' && v !== null && !Array.isArray(v)) q.figure = { ...q.figure, spec: JSON.stringify(v, null, 2) };
      }
    } catch {
      /* giữ mô tả cũ: lúc vẽ sẽ báo lỗi để giáo viên sửa tay */
    }
  }
  // Đề nhắc tới hình/biểu đồ mà AI quên kèm: nhờ AI vẽ bổ sung một lần
  for (const q of questions) {
    if (q.figure || signal?.aborted || !/biểu đồ|hình vẽ|hình bên|hình dưới|như hình|trong hình|cho hình/i.test(q.stem)) continue;
    try {
      const text = await callGemini(missingFigurePrompt(q), signal, { type: 'OBJECT', properties: { figure: { type: 'STRING' } }, required: ['figure'] });
      const fixed = (extractCleanJson(text) as { figure?: unknown })?.figure;
      if (typeof fixed === 'string' && fixed.trim()) {
        const v = JSON.parse(fixed);
        if (typeof v === 'object' && v !== null && !Array.isArray(v)) q.figure = { spec: JSON.stringify(v, null, 2), widthCm: typeof v.scene === 'string' ? SCENE_WIDTH_CM : DEFAULT_FIGURE_WIDTH_CM };
      }
    } catch {
      /* không có hình thì giáo viên thêm tay */
    }
  }
  const missing = [...quota.values()].reduce((a, b) => a + b, 0);
  return { questions, missing };
}

/** Tạo lại một câu, giữ nguyên hàng, loại và mức */
export async function regenerateQuestion(doc: ExamDoc, old: Question, signal?: AbortSignal): Promise<Question> {
  const row = doc.rows.find((r) => r.id === old.rowId);
  if (!row) throw new AiError('Câu này không còn thuộc hàng nào của ma trận.');
  const others = { ...doc, questions: doc.questions.filter((q) => q.rowId !== old.rowId || q.id !== old.id) };
  const { questions } = await generateForRow(others, row, [{ type: old.type, level: old.level, count: 1 }], signal);
  if (questions.length === 0) throw new AiError('AI chưa tạo được câu hợp lệ. Bấm thử lại.');
  return { ...questions[0], id: old.id };
}
