"""Bước 1: AI soạn lời giải + kịch bản -> script.json và loi_giai.md để giáo viên duyệt.
Chạy: python soan.py de_bai.txt thu_muc_ra"""
import json
import os
import re
import sys
from typing import Literal, Optional

from pydantic import BaseModel

from tinh import check_math
from common import FEMALE, complete_measures, check_figure, complete_ticks, mascot_name, prune_facts, read_options
from goi_google import generate, make_client

MODEL = os.environ.get("LLM_MODEL", "gemini-3.1-pro-preview")


class Point(BaseModel):
    name: str
    x: float
    y: float


class Obj(BaseModel):
    id: str
    type: Literal["point", "segment", "polygon", "right_angle", "ticks", "length", "angle"]
    points: list[str]
    count: Optional[int] = None
    dashed: Optional[bool] = None
    label: Optional[str] = None  # số đo ghi trên hình (length, angle)


class Check(BaseModel):
    type: Literal["right_angle", "midpoint", "parallel", "perpendicular", "collinear", "length_ratio"]
    points: list[str]
    value: Optional[float] = None


class Figure(BaseModel):
    points: list[Point]
    objects: list[Obj]
    checks: list[Check]


class Question(BaseModel):
    label: str
    text: str


class Picture(BaseModel):
    id: str
    prompt: str


class Solid(BaseModel):
    id: str
    kind: Literal["sphere", "cylinder", "cone", "box"]
    name: str
    r: str
    d: str
    h: str
    fill: float
    skin: str  # "dua", "ly" hoặc "" (Vertex không nhận enum có chuỗi rỗng)


class Fact(BaseModel):
    id: str
    text: str


class Chart(BaseModel):
    kind: Literal["cot", "duong", "tron"]
    title: str
    labels: list[str]
    values: list[float]


class Visuals(BaseModel):
    pictures: list[Picture]
    solids: list[Solid]
    facts: list[Fact]
    chart: Optional[Chart] = None


class Problem(BaseModel):
    given: list[str]
    questions: list[Question]


class Cue(BaseModel):
    say: str  # cụm chữ chép NGUYÊN VĂN từ say, nơi giọng đọc nhắc tới hình
    ids: list[str]  # đối tượng hình lóe neon đúng lúc đó


class Scene(BaseModel):
    id: str
    part: str
    question: str
    read: int
    say: str
    subtitle: str
    board: list[str]
    show: list[str]
    highlight: list[str]
    cues: list[Cue]
    view: list[str]
    facts: list[str]
    bars: list[str]
    pin: str  # loại giấy ghim (xem hieu_ung.PINS), "" là không ghim
    pin_text: str
    mood: Literal["hao_hung", "vui_nhon", "bi_an", "hoi_hop", "nhan_manh", "tu_hao", "am_ap"]
    sticker: Literal["chao", "suy_nghi", "y_tuong", "chu_y", "vui", "tuyet_voi", "tam_biet"]
    bubble: str
    focus: list[str]  # bài thực tế: id hình (picture/solid), thẻ số liệu đang được nhắc tới để nhấn mạnh
    answer: str  # câu trắc nghiệm: chữ cái phương án đúng (A, B, C, D) ở cảnh chốt đáp án; còn lại để ""


class Script(BaseModel):
    title: str
    problem: Problem
    figure: Figure
    visuals: Visuals
    scenes: list[Scene]


class Review(BaseModel):
    ok: bool
    errors: list[str]


PROMPT = r"""Bạn là giáo viên Toán THCS Việt Nam. Soạn kịch bản video giải bài sau, đúng chương trình lớp của đề
(chỉ dùng kiến thức học sinh đã học, lập luận chặt chẽ từng bước, có căn cứ).

ĐỀ BÀI:
{problem}

LƯU Ý VỀ ĐỀ: phần "Theo hình vẽ" (nếu có) là dữ kiện đã được đọc từ hình của đề, hãy coi như một phần của đề, dùng đúng các số liệu đó
(đưa vào given, figure hoặc chart). Dòng "(đọc từ hình)" hay "khoảng" là số ước lượng: khi giảng nói rõ "theo hình vẽ".
Có "[không rõ]" hoặc "[thiếu hình]" thì KHÔNG tự bịa số, nói rõ ở cảnh đầu rằng đề thiếu dữ kiện đó.

QUY TẮC:
- title: ngắn, ví dụ "Hình chữ nhật · Toán 8".
- problem: chép NGUYÊN đề, công thức trong $...$. given: phần giả thiết tách thành từng câu ngắn, mỗi câu một thao tác
  (một điểm mới hoặc một đường mới). questions: từng yêu cầu, label là "a", "b"... (đề một yêu cầu thì label "a").
  Đánh số các mục từ 0: trước hết các câu given, tiếp đến các questions.

TRÌNH TỰ VIDEO (bắt buộc):
1. Cảnh đầu: part "Mở đầu", chào và giới thiệu dạng bài, read=-1, board rỗng.
2. Phần "Đề bài": ĐỌC ĐỀ. Mỗi cảnh đọc đúng một mục của đề, read = số thứ tự mục đó (đủ tất cả, đúng thứ tự),
   say đọc đúng nội dung mục đó (được thêm vài chữ dẫn dắt vui). board rỗng.
   Bài có hình: cảnh đọc câu nào thì show đúng các đối tượng câu đó dựng nên, liệt kê THEO THỨ TỰ VẼ
   (vẽ đến đâu học sinh thấy đến đó: điểm, cạnh, góc vuông, dấu bằng nhau). Đọc xong đề là hình đã vẽ xong phần giả thiết.
3. Các phần giải "Câu a", "Câu b"...: question = label đang giải, read=-1. Đường kẻ phụ chỉ show khi giảng đến.
4. Phần "Tổng kết".
Các cảnh không giải câu nào thì question="".
- Bài KHÔNG cần hình (đại số, số học...): figure.points, objects, checks đều rỗng.
- figure.points: tọa độ CHÍNH XÁC, đúng tỉ lệ đề cho. Tên điểm một chữ in hoa.
- figure.objects: segment (2 điểm), polygon (từ 3 điểm, để tô nền), right_angle (3 điểm, đỉnh góc ở giữa),
  point (1 điểm, chỉ chấm điểm và tên, dùng khi điểm xuất hiện trước khi nối),
  ticks (2 điểm, đánh dấu MỘT đoạn, count là số vạch). Các đoạn bằng nhau thì MỖI đoạn một đối tượng ticks riêng, cùng count
  (AB = CD thì có hai ticks, một trên AB một trên CD; nhóm bằng nhau khác dùng count khác). Đường kẻ thêm thì dashed=true.
  length (2 điểm, label là số đo độ dài như "6 cm") và angle (3 điểm, ĐỈNH ở giữa, label như "60°"): số đo ghi ngay
  trên hình. BẮT BUỘC có cho MỌI số đo đề đã cho (show đúng ở cảnh đọc câu đó, sau cạnh hoặc góc tương ứng). Kết quả
  tính ra trên hình (ví dụ BC = 10 cm) thì thêm đối tượng và show ở đúng cảnh ra kết quả, cues trỏ vào nó.
  Các góc bằng nhau (phân giác, góc so le trong, tam giác cân, đồng dạng): mỗi góc một đối tượng angle, cùng count
  (count = số cung: cặp thứ nhất 1, cặp thứ hai 2), label để trống nếu không biết số đo.
  Góc 90 độ dùng right_angle, không dùng angle. Đường phụ và đường cần dựng thêm: dashed=true.
  Tọa độ PHẢI đúng tỉ lệ các số đo này (cạnh 6 và 8 thì dài gấp đúng 6 : 8, góc 60 độ thì đúng 60 độ).
- figure.checks: khai báo MỌI tính chất hình phải thỏa (vuông góc, trung điểm, song song, thẳng hàng,
  length_ratio với points=[A,B,C,D] và value = AB/CD).
  THỨ TỰ điểm: right_angle=[cạnh, ĐỈNH, cạnh]; midpoint=[TRUNG ĐIỂM, đầu mút, đầu mút] (trung điểm đứng đầu);
  parallel, perpendicular=[A,B,C,D] nghĩa là AB với CD; collinear=[A,B,C].
- scenes: 10 đến 22 cảnh, mỗi cảnh một ý (đề trắc nghiệm nhiều câu: theo hướng dẫn riêng bên dưới).
  part: tiêu đề phần ("Mở đầu", "Đề bài", "Câu a", "Câu b", "Tổng kết"). Chỉ đổi part khi sang câu/ý mới hoặc phần lớn; các cảnh trong cùng một câu giữ NGUYÊN part để video ít chuyển cảnh.
  say: lời giảng để máy đọc, KHÔNG có ký hiệu hay công thức, viết như đọc: "tam giác A B C", "A B bằng sáu xăng ti mét",
       "B C bình phương". Tối đa 45 chữ. Giọng thầy/cô linh thú HÀI HƯỚC, VUI NHỘN, giàu cảm xúc:
       cảm thán ("Ôi chà!", "Khoan khoan!", "Tèn ten!", "Hehe"), hỏi đố rồi mới trả lời, ví von dí dỏm gần gũi học trò,
       khen ngợi động viên. Đùa nhẹ, lành mạnh, không lấn át và không làm sai nội dung toán.
  subtitle: cùng nội dung với say nhưng viết bằng ký hiệu thường (ABC, 6 cm, BC²), không dùng LaTeX.
  board: 0 đến 3 dòng NGẮN ghi lên bảng ở cảnh đó (chỉ dòng mới). Một dòng có thể gồm nhiều BƯỚC BIẾN ĐỔI TUẦN TỰ
       trên CÙNG MỘT dòng, ngăn cách bằng " || " (ví dụ "$A=(2x+1)-(x-3)$ || $A=2x+1-(x-3)$ || $A=2x+1-x+3$"): dòng được viết ra với bước đầu rồi
       biến đổi tại chỗ sang bước sau, mỗi bước được nhấn mạnh; lời giảng nói lần lượt từng bước theo đúng thứ tự đó. Dòng xong thì được GIỮ LẠI
       trên bảng và dòng kế tiếp xuống hàng, đúng như học sinh trình bày lời giải trong bài làm (mỗi dòng đủ vế trái, có logic). Mỗi dòng là LaTeX chế độ văn bản,
       công thức trong $...$, tiếng Việt có dấu viết trực tiếp, không dùng emoji, không dùng ký tự Unicode toán học,
       không xuống dòng bằng \\.
  KHÔNG LẶP: mỗi biểu thức chỉ ghi lên bảng MỘT lần. Không chép lại dòng đã có (kể cả dòng cuối của cảnh trước) làm bước đầu của dòng mới:
       dòng mới bắt đầu bằng "= ..." (bước kế tiếp), không viết lại đề đã hiện ở khung đề bài, và các bước trong một dòng " || " phải khác nhau.
  HÌNH HỌC - TRÌNH BÀY LẬP LUẬN TỪ TRÊN XUỐNG DƯỚI như bài làm chuẩn của học sinh THCS. BẮT BUỘC: MỖI ĐIỀU KIỆN LÀ MỘT DÒNG board RIÊNG
       (một phần tử riêng trong mảng board), TUYỆT ĐỐI không gộp hai điều kiện vào một dòng, không dùng " || " cho lập luận hình học, không nối bằng dấu phẩy hay chấm phẩy:
       Ví dụ chứng minh hai tam giác bằng nhau (dòng nào cũng đủ ký hiệu, có căn cứ trong ngoặc):
         dòng 1: "Xét $\\triangle ABC$ và $\\triangle MNP$ có:"
         dòng 2: "$AB=MN$ (giả thiết)"
         dòng 3: "$BC=NP$ (lý do, ví dụ: cùng bằng ...)"
         dòng 4: "$AC=MP$ (lý do)"
         dòng 5: "$\\Rightarrow \\triangle ABC=\\triangle MNP$ (c.c.c)"
       Mỗi cảnh ghi 1 đến 3 dòng, nên chia lập luận thành các cảnh liên tiếp (cảnh 1: dòng "Xét ... có:" và điều kiện đầu; cảnh sau: các điều kiện còn lại;
       cảnh cuối: dòng kết luận với "$\\Rightarrow$" và trường hợp bằng nhau/đồng dạng c.c.c, c.g.c, g.c.g, cạnh huyền - góc nhọn...). Lời giảng nói từng dòng theo đúng thứ tự
       trên bảng, nêu rõ căn cứ ("theo giả thiết", "vì M là trung điểm", "hai góc đối đỉnh", "chung cạnh").
       ÁP DỤNG Y HỆT cho MỌI lập luận hình học khác (hai đường thẳng song song, vuông góc, góc bằng nhau, tính độ dài hay số đo góc, tam giác cân/đều/vuông,
       đường trung bình, định lý Pythagore, tứ giác là hình bình hành/hình chữ nhật/hình thoi, ba điểm thẳng hàng...): dòng mở "Xét ... có:" hoặc "Ta có:",
       rồi MỖI ĐIỀU KIỆN / MỖI BƯỚC SUY LUẬN MỘT DÒNG kèm căn cứ trong ngoặc, cuối cùng là dòng kết luận "$\\Rightarrow$ ... (dấu hiệu/định lý)". Các bước suy ra nhau
       thì dòng sau bắt đầu bằng "$\\Rightarrow$" hoặc "Mà ...", "Suy ra ...", đúng cách học sinh THCS viết bài chứng minh.
       LỜI GIẢNG DẪN DẮT ĐÚNG TỪNG DÒNG: say của cảnh đi lần lượt qua từng dòng board mới theo đúng thứ tự trên bảng, mỗi dòng một câu ngắn gọn
       (nói điều kiện đó là gì rồi mới nêu lý do, rồi mới sang dòng kế), dòng kết luận được nói sau cùng như chốt lại. Không nhắc điều kiện chưa có trên bảng,
       không bỏ sót dòng nào. Giọng điệu GIỮ NGUYÊN theo lựa chọn ban đầu: vẫn hài hước, vui nhộn, giàu cảm xúc (cảm thán, hỏi đố rồi trả lời, khen động viên)
       và đúng mood/giọng đã chọn; chỉ lồng sự dẫn dắt vào câu nói tự nhiên, không đọc khô khan như đọc công thức, không đổi sang giọng nghiêm nghị.
       Mỗi điều kiện nên có ký hiệu tương ứng hiện trên hình (ticks, đánh dấu góc) ngay ở cảnh nói tới điều kiện đó.
  show: id các đối tượng hình bắt đầu xuất hiện ở cảnh này. highlight: luôn để [].
  cues: các lần hình LÓE NEON đúng lúc giọng đọc nhắc tới nó (tối đa 4 mỗi cảnh, [] nếu cảnh không nhắc hình). Mỗi cue:
       say = 2 đến 5 chữ ĐẦU của chỗ nhắc, chép NGUYÊN VĂN từ say của cảnh (đúng dấu, đúng chữ hoa);
       ids = id các đối tượng đang được nhắc tới, ví dụ "A B bằng C D" thì ids là CẢ HAI ticks (và hai đoạn nếu muốn),
       "góc vuông tại B" thì ids là right_angle đó, "tam giác ABC" thì polygon. Chỉ dùng id đã show.
  Hình phải xuất hiện dần theo lời giảng. THỨ TỰ LỜI GIẢNG khớp thứ tự vẽ: nói tới hình trước ("Ta vẽ tam giác A B C"), rồi mới nói ký hiệu
  ("có A B bằng A C nên ta đánh dấu hai cạnh bằng nhau", "góc A vuông"); không nhắc ký hiệu khi hình chứa nó chưa được nói tới.
  Lời giảng nói đến đâu hình hiện đến đó, diễn đạt tự nhiên, sinh động (hỏi đố, dẫn dắt) chứ không đọc khô từng ký hiệu.
  ĐẠI SỐ (mọi bài thu gọn, rút gọn, phân tích đa thức, giải phương trình, biến đổi biểu thức, ở MỌI bài trong đề): đến bước cần quy tắc (bỏ ngoặc, quy tắc dấu, hằng đẳng thức, nhóm hạng tử đồng dạng...)
       thì cảnh đó đặt pin "ghi_nho" với pin_text là QUY TẮC (tối đa 18 chữ, không công thức, ví dụ "Trước ngoặc có dấu trừ thì đổi dấu mọi hạng tử
       trong ngoặc") và áp dụng ngay quy tắc đó trong cùng cảnh. Trình bày như bài làm của học sinh, mỗi dòng một công đoạn:
       Ví dụ thu gọn đa thức: dòng 1: viết lại đề (biểu thức cần thu gọn); dòng 2: BỎ NGOẶC, viết lại biểu thức rồi bỏ lần lượt ngoặc thứ nhất, đến ngoặc thứ hai
       trên cùng dòng đó (các bước nối bằng " || "); dòng 3: NHÓM HẠNG TỬ ĐỒNG DẠNG, cũng tuần tự trên cùng một dòng (nhóm lại, rồi cộng trừ từng nhóm).
       Bài khác cũng làm đúng quy trình này: mỗi công đoạn một dòng, trong dòng thì các bước tuần tự, quy tắc dùng ở đâu thì ghim ở cảnh đó. Lời giảng đi đúng theo thứ tự đó (có thể chia thành 2 đến 3 cảnh liên tiếp, mỗi cảnh một công đoạn, bảng giữ nguyên các dòng trước).
  CÁC PHÉP TÍNH TƯƠNG TỰ (cùng dạng, cùng cách làm, ví dụ tính nhiều biểu thức hay nhiều cạnh theo cùng một công thức):
       gộp thành MỘT bước hướng dẫn chung: nêu cách làm một lần, rồi ghi kết quả từng phép lên bảng (tối đa 3 dòng), không lặp lại
       lời giảng cho từng phép. Mỗi cảnh là một bước giải rõ ràng; dòng board mới sẽ được nhấn mạnh (sáng chữ, phóng to rồi trả lại).
  mood: cảm xúc giọng đọc của cảnh. sticker: tư thế linh thú thầy/cô giáo hợp với cảnh (cảnh đầu "chao", cảnh cuối "tam_biet",
       ra đáp số "tuyet_voi", lưu ý lỗi hay sai "chu_y"). bubble: câu cảm thán trong bong bóng thoại, tối đa 4 chữ
       tiếng Việt thường (không công thức, không emoji), để chuỗi rỗng nếu không cần.
  focus: bài thực tế có visuals: id các hình (picture, solid) hoặc thẻ số liệu (facts) mà lời giảng của cảnh đang nhắc tới, để hình
         đó được nhấn mạnh (sáng lên, phóng nhẹ rồi trả lại); tối đa 2 id, [] nếu không nhắc hình nào.
  answer: chỉ dùng cho đề trắc nghiệm (xem hướng dẫn riêng); mọi bài khác để "".
- visuals: CHỈ dùng cho bài toán THỰC TẾ không cần figure (nếu có figure thì pictures, solids, facts đều rỗng, chart=null).
  pictures: tối đa 3 tranh gợi cảnh; prompt viết tiếng Anh, tả vật và hành động, TUYỆT ĐỐI không yêu cầu chữ hay số.
            MINH HỌA BÀI THỰC TẾ: nếu đề có hình/ảnh minh họa (trong ảnh, PDF hay mô tả), pictures và solids phải VẼ LẠI ĐÚNG như trong đề
            (cùng vật, cùng bố cục, cùng số lượng, tả đúng chi tiết thấy trong hình). Nếu đề KHÔNG có hình, vẫn phải tự thêm 2 đến 3 tranh minh họa
            sinh động, vui mắt theo tình huống của đề (nhân vật, đồ vật, khung cảnh trong đề) để video không khô khan; không để pictures rỗng
            với bài thực tế. Tranh chỉ minh họa tình huống, không chứa số liệu hay kết quả.
  solids: khối hình học trong bài (sphere, cylinder, cone, box). r, d, h là nhãn kích thước lấy đúng từ đề, ví dụ
          "6 cm" (r = bán kính, d = đường kính, h = chiều cao; box: r = dài, d = rộng); không có thì "". name: tên ngắn
          ("Trái dừa", "Ly nước"). skin: "dua" nếu khối đó là trái dừa (sphere), "ly" nếu là ly/cốc (cylinder),
          còn lại "". Vật đã có skin thì không cần vẽ lại bằng pictures. fill: phần chất lỏng trong khối từ 0 đến 1, không có chất lỏng thì 0.
  facts: 3 đến 6 thẻ số liệu CHO TRONG ĐỀ (không ghi kết quả tính), mỗi thẻ rất ngắn, LaTeX chế độ văn bản,
         ví dụ "Bán kính dừa: $6$ cm", "Hao hụt: $5\\%$".
  chart: chỉ khi đề có biểu đồ hay bảng số liệu; chép đúng số trong đề (ghi cả số liệu đó vào given).
         kind: "cot" (biểu đồ cột, bảng tần số), "duong" (biểu đồ đoạn thẳng, số liệu theo thời gian),
         "tron" (biểu đồ quạt tròn); đề nói loại nào thì dùng loại đó.
         Biểu đồ quạt tròn: values là số liệu từng phần như đề cho (bộ dựng tự tính và ghi % ngay trong mỗi quạt, chú giải chỉ ghi tên);
         labels chỉ là TÊN đối tượng, không kèm số.
  scene.view: id của 1 hoặc 2 hình (picture, solid hoặc "chart") hiện từ cảnh này; [] là giữ hình đang có. Cảnh nào
         cũng nên có hình để xem. scene.facts: id thẻ bắt đầu hiện (khi đọc đến số liệu đó). scene.bars: tên (label) các cột, điểm hoặc phần quạt cần làm
         sáng; giữ nguyên danh sách ở mọi cảnh còn đang nói về chúng.
- pin: giấy ghim nhắc bài, dùng cho mọi bài, CHỈ 2 đến 4 cảnh đáng nhớ nhất, cảnh khác để "". Giá trị:
       "chu_y" (lỗi hay sai), "ghi_nho" (công thức, quy tắc), "phat_hien" (chìa khóa lời giải), "meo" (cách làm
       nhanh), "dap_so" (kết quả). pin_text: tối đa 6 chữ tiếng Việt thường, không công thức, không ký hiệu (riêng pin "ghi_nho" nêu quy tắc thì tối đa 18 chữ).
  Cảnh tổng kết: board ghi 2 đến 3 dòng chốt kiến thức và đáp số.
"""

REVIEW = """Bạn là tổ trưởng chuyên môn Toán. Tự giải đề rồi soát kịch bản JSON dưới đây.
Chỉ báo lỗi THẬT SỰ về toán: kết quả sai, lập luận thiếu căn cứ, dùng kiến thức vượt lớp, lời giảng mâu thuẫn bảng hoặc hình,
thiếu câu hỏi của đề. Không góp ý văn phong. ok=true nếu không có lỗi.

ĐỀ BÀI:
{problem}

KỊCH BẢN:
{script}
"""


def ask(client, prompt, schema):
    r, data = generate(client, MODEL, prompt, schema, temperature=0.4)
    u = r.usage_metadata
    print(f"  token vào {u.prompt_token_count}, ra {(u.candidates_token_count or 0) + (u.thoughts_token_count or 0)}")
    return data


MCQ_NOTE = """
ĐỀ NÀY LÀ PHẦN TRẮC NGHIỆM gồm nhiều câu (mỗi câu có các phương án A, B, C, D hoặc đúng/sai). Các quy tắc sau ƯU TIÊN HƠN
"TRÌNH TỰ VIDEO" ở trên (KHÔNG có phần "Đề bài" đọc hết cả đề trước):
- given: để RỖNG []. questions: mỗi câu một mục, label là số câu ("1", "2"...), text chép "Câu k. nội dung" rồi các phương án, mỗi phương án
  bắt đầu bằng "A.", "B.", "C.", "D." cách nhau một dấu cách; video tự xếp phương án thành ô riêng dễ nhìn. Mục đánh số từ 0 theo thứ tự câu.
- Làm TỪNG CÂU MỘT, giải xong câu này mới sang câu sau. Mỗi câu: part "Câu k";
  cảnh 1 ĐỌC ĐỀ: read = số thứ tự mục của câu đó, say đọc đề và các phương án, question = label câu đó;
  rồi một đến hai cảnh GIẢI ngắn có căn cứ: read = -1, question = label câu đó;
  cảnh cuối của câu chốt đáp án: say nói "chọn" + chữ cái, answer = chữ cái phương án đúng ("A", "B", "C" hoặc "D"). Mọi cảnh khác answer = "".
  Đúng/sai thì không dùng answer. Không giải dài dòng; câu khó mới thêm một cảnh.
- Cảnh mở đầu (read = -1) chào ngắn; cảnh tổng kết (question = "") nêu bảng đáp án gọn trong board.
- scenes có thể tới 45 cảnh cho đề dài; vẫn mỗi cảnh một ý, say tối đa 40 chữ.
- Câu nào cần hình: dựng hình đúng câu đó (figure.objects), hình của câu sau thay hình câu trước (chỉ show đối tượng của câu đang giảng).
"""


def sequence_note(seq):
    """Bài này là một phần của đề nhiều bài; các video sẽ được ghép liền, nên lời giảng phải nối mạch."""
    i, n, label = seq["i"], seq["n"], seq["label"]
    text = (f"\nĐỀ NHIỀU BÀI: đây là {label}, bài {i} trong {n} bài của CÙNG MỘT đề. Các video sẽ được ghép liền thành một video "
            "dài, cùng một thầy giảng, nên lời giảng phải nối mạch. Các quy tắc sau ƯU TIÊN HƠN quy tắc về cảnh đầu và cảnh cuối ở trên:\n"
            f"- title bắt đầu bằng \"{label}\", ví dụ \"{label} · Hình chữ nhật\".\n")
    if i == 1:
        text += (f"- Cảnh đầu (\"Mở đầu\", sticker \"chao\"): chào học sinh và báo hôm nay cả đề có {n} bài, thầy giải lần lượt từng bài, "
                 f"rồi vào {label}.\n")
    else:
        prev = seq.get("prev") or f"bài {i - 1}"
        text += (f"- KHÔNG chào lại, không giới thiệu lại bản thân. Cảnh đầu (part \"Mở đầu\", sticker \"y_tuong\") nối từ {prev} "
                 f"(ví dụ \"Xong {prev} rồi, sang {label} nào!\") và nêu ngay dạng bài.\n")
    if i == n:
        text += "- Cảnh tổng kết cuối: chốt kiến thức, tổng kết CẢ ĐỀ, cảm ơn và tạm biệt (sticker \"tam_biet\").\n"
    else:
        nxt = seq.get("next") or f"bài {i + 1}"
        text += (f"- KHÔNG tạm biệt, không dùng sticker \"tam_biet\". Cảnh tổng kết chỉ chốt đáp số {label} và hẹn sang {nxt}; "
                 "cảnh cuối nói một câu dẫn sang bài sau.\n")
    return text


def main():
    problem = open(sys.argv[1], encoding="utf-8").read().strip()
    out = sys.argv[2]
    os.makedirs(out, exist_ok=True)
    style = read_options(out).get("style", "").strip()
    client = make_client()

    prompt = PROMPT.replace("{problem}", problem)
    if style:
        prompt += ("\nPHONG CÁCH LỜI GIẢNG do giáo viên chọn (chỉ áp dụng cho giọng điệu, xưng hô của say và bubble; "
                   f"ưu tiên hơn mô tả giọng ở trên, không được đổi nội dung toán): «{style}»\n")
    if re.search(r"trắc nghiệm|^\s*(?:Câu|Bài)\s*1\s*[.:)][^\n]*\n\s*A[.)]", problem, re.I | re.M) or len(re.findall(r"^\s*A[.)]\s", problem, re.M)) >= 2:
        prompt += MCQ_NOTE
    female = read_options(out).get("voice") in FEMALE
    me, other = ("cô", "thầy") if female else ("thầy", "cô")
    prompt += (f"\nXƯNG HÔ (bắt buộc, ưu tiên hơn mọi mô tả ở trên): người giảng là {'CÔ giáo' if female else 'THẦY giáo'}, "
               f"trong say, subtitle và bubble luôn xưng \"{me}\" (ví dụ \"{me} {mascot_name(read_options(out))}\"), không bao giờ tự xưng \"{other}\".\n")
    seq = read_options(out).get("seq")
    if seq:
        prompt += sequence_note(seq)
    errors = []
    for attempt in range(3):
        print(f"Soạn lần {attempt + 1}...", flush=True)
        extra = "" if not errors else (
            "\n\nBẢN TRƯỚC:\n" + json.dumps(script, ensure_ascii=False) + "\n\nSỬA CÁC LỖI SAU:\n- " + "\n- ".join(errors))
        script = ask(client, prompt + extra, Script)
        prune_facts(script)
        complete_ticks(script)
        complete_measures(script)
        errors = check_figure(script)
        if not errors:
            print("Soát lời giải...", flush=True)
            review = ask(client, REVIEW.replace("{problem}", problem)
                         .replace("{script}", json.dumps(script, ensure_ascii=False)), Review)
            errors = ([] if review["ok"] else review["errors"]) + check_math(script)  # máy tính lại, không tin AI
        if not errors:
            break
        print("  Lỗi:", *errors, sep="\n  - ")

    json.dump(script, open(f"{out}/script.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    md = [f"# {script['title']}", "", " ".join(script["problem"]["given"]), "",
          *[f"{q['label']}) {q['text']}" for q in script["problem"]["questions"]], ""]
    if errors:
        md += ["**CÒN LỖI CHƯA SỬA ĐƯỢC:**", *[f"- {e}" for e in errors], ""]
    part = None
    for s in script["scenes"]:
        if s["part"] != part:
            part = s["part"]
            md += [f"## {part}", ""]
        md += [*[f"- {b}" for b in s["board"]], "", f"> ({s['id']}) {s['subtitle']}", ""]
    open(f"{out}/loi_giai.md", "w", encoding="utf-8").write("\n".join(md))
    print("Đã ghi", f"{out}/loi_giai.md")


if __name__ == "__main__":
    main()
