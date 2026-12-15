"""Cho Gemini nghe lại từng đoạn giọng đọc, báo chỗ lệch so với lời giảng. Chạy: python soat_tieng.py thu_muc_ra"""
import json
import re
import sys

from google.genai import types

from common import spell
from goi_google import generate, make_client

job = sys.argv[1]
scenes = json.load(open(f"{job}/script.json", encoding="utf-8"))["scenes"]
audio = json.load(open(f"{job}/audio.json"))
client = make_client()
parts = ["Nghe từng đoạn và so với lời cần đọc. Chỉ liệt kê đoạn bị thiếu chữ, thừa chữ, đọc sai số hoặc tên điểm, "
         "cắt cụt (tên điểm đọc kiểu a, bê, xê, mờ là đúng; tiếng cười, cảm thán thêm vào thì bỏ qua; nhé/nha/nè/hông/không là giọng địa phương, không phải lỗi). Mỗi lỗi một dòng: mã đoạn - lỗi. Nếu tất cả đúng, trả lời: ĐẠT."]
for s, a in zip(scenes, audio):
    parts += [f"{s['id']}: {spell(s['say'])}", types.Part.from_bytes(data=open(a["file"], "rb").read(), mime_type="audio/wav")]
try:
    result = generate(client, "gemini-3.1-pro-preview", parts, check=lambda r: r.text)[0].text
except Exception as e:  # chỉ là bước soát: không để nó chặn việc tạo video
    result = "KHÔNG SOÁT ĐƯỢC giọng đọc, thầy/cô nghe lại video trước khi dùng."
    print(str(e)[:200])
print(result)
bad = sorted({s["id"] for s in scenes if re.search(rf"\b{re.escape(s['id'])}\b", result)})
json.dump({"bad": [i for i, s in enumerate(scenes) if s["id"] in bad], "text": result},
          open(f"{job}/soat.json", "w", encoding="utf-8"), ensure_ascii=False)
