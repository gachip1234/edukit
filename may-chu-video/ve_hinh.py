"""Vẽ tranh minh họa cho bài toán thực tế (chỉ tranh, không chữ số). Chạy: python ve_hinh.py thu_muc_ra"""
import io
import json
import os
import sys
import time

from google import genai
from google.genai import types
from PIL import Image, ImageDraw, ImageOps

from common import credentials, picture_path, project_id

STYLE = (" Flat vector cartoon illustration for Vietnamese middle school students, bright warm colors, clean thick "
         "outlines, simple soft background, 4:3 landscape. Absolutely NO text, letters, numbers, labels, arrows or "
         "dimension lines anywhere. No real brands, no real people.")


def rounded(data):
    im = Image.open(io.BytesIO(data)).convert("RGBA")
    box = ImageOps.invert(im.convert("L")).point(lambda v: 255 if v > 18 else 0).getbbox()
    if box:
        im = im.crop(box)
    im.thumbnail((900, 700))
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=36, fill=255)
    im.putalpha(mask)
    return im


def main():
    job = sys.argv[1]
    script = json.load(open(f"{job}/script.json", encoding="utf-8"))
    pictures = (script.get("visuals") or {}).get("pictures") or []
    todo = [p for p in pictures[:3] if not os.path.exists(picture_path(job, p["prompt"]))]
    if not todo:
        return
    os.makedirs(f"{job}/pictures", exist_ok=True)
    cred = credentials()
    client = genai.Client(vertexai=True, project=project_id(cred), location="global", credentials=cred)
    for p in todo:
        for k in range(5):
            try:
                r = client.models.generate_content(
                    model="gemini-2.5-flash-image", contents=p["prompt"] + STYLE,
                    config=types.GenerateContentConfig(response_modalities=["IMAGE"]))
                data = next(x.inline_data.data for x in r.candidates[0].content.parts if x.inline_data)
                rounded(data).save(picture_path(job, p["prompt"]))
                print("đã vẽ", p["id"], flush=True)
                break
            except Exception as e:  # thường là 429; không vẽ được thì video vẫn dựng, chỉ thiếu tranh
                print("  chờ rồi thử lại:", str(e)[:100], flush=True)
                time.sleep(20 * (k + 1))


main()
