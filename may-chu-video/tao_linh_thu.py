"""Tạo bộ linh thú (7 tư thế mỗi con) từ bộ cú mẫu bằng Gemini ảnh. Chạy một lần, kết quả nằm trong assets/stickers/<id>/.
Chạy: python tao_linh_thu.py [id ...]"""
import io
import sys
import time
from pathlib import Path

import numpy as np
from google import genai
from google.genai import types
from PIL import Image

from common import credentials, project_id

ROOT = Path(__file__).parent / "assets" / "stickers"
POSES = ["chao", "suy_nghi", "y_tuong", "chu_y", "vui", "tuyet_voi", "tam_biet"]
ANIMALS = {
    "meo": "a chubby orange tabby cat with cream belly and a long striped tail",
    "cao": "a chubby red fox with a white belly and a big fluffy white-tipped tail",
    "gau": "a chubby giant panda with black ears, black eye patches and black arms",
    "tho": "a chubby white rabbit with long upright ears with pink inside and a small fluffy tail",
}
STYLE = ("Keep EXACTLY the same flat cartoon sticker style as the reference: thick dark outlines, warm colors, same round "
         "blue glasses and same black graduation cap with a yellow tassel. Full body, centered. Background: one flat pure "
         "magenta (#FF00FF) color, perfectly uniform, no shadow, no ground, no text.")


def cut(data):
    """Bỏ nền: lấy màu nền ở viền ảnh, vùng cùng màu nối với viền là nền."""
    from scipy import ndimage

    im = Image.open(io.BytesIO(data)).convert("RGB")
    a = np.asarray(im).astype(float)
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg = np.median(edge, axis=0)
    dist = np.sqrt(((a - bg) ** 2).sum(axis=2))
    labels, _ = ndimage.label(dist < 95)
    touching = set(np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))) - {0}
    background = np.isin(labels, list(touching))
    background = ndimage.binary_dilation(background, iterations=1)  # ăn nhẹ viền để hết răng cưa nền
    alpha = ndimage.gaussian_filter((~background).astype(float), 0.8)
    out = np.dstack([a, alpha * 255]).astype(np.uint8)
    img = Image.fromarray(out, "RGBA")
    box = img.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
    img = img.crop(box)
    img.thumbnail((480, 480))
    return img


def part_bytes(image):
    buf = io.BytesIO()
    image.save(buf, "PNG")
    return types.Part.from_bytes(data=buf.getvalue(), mime_type="image/png")


def ask(client, contents):
    for k in range(5):
        try:
            r = client.models.generate_content(model="gemini-2.5-flash-image", contents=contents,
                                               config=types.GenerateContentConfig(response_modalities=["IMAGE"]))
            return next(x.inline_data.data for x in r.candidates[0].content.parts if x.inline_data)
        except Exception as e:
            print("  thử lại:", str(e)[:100], flush=True)
            time.sleep(15 * (k + 1))
    raise SystemExit("không vẽ được")


def main():
    cred = credentials()
    client = genai.Client(vertexai=True, project=project_id(cred), location="global", credentials=cred)
    names = sys.argv[1:] or list(ANIMALS)
    for name in names:
        folder = ROOT / name
        folder.mkdir(exist_ok=True)
        anchor_file = folder / "chao.png"
        if not anchor_file.exists():
            owl = Image.open(ROOT / "chao.png").convert("RGBA")
            data = ask(client, [part_bytes(owl), f"Redraw this teacher mascot as {ANIMALS[name]} instead of an owl: same waving "
                                f"pose, same glasses and graduation cap. " + STYLE])
            (ROOT / "_raw").mkdir(exist_ok=True)
            (ROOT / "_raw" / f"{name}_chao.png").write_bytes(data)
            cut(data).save(anchor_file)
            print("neo", name, flush=True)
        anchor = Image.open(anchor_file).convert("RGBA")
        for pose in POSES:
            target = folder / f"{pose}.png"
            if target.exists():
                continue
            ref = Image.open(ROOT / f"{pose}.png").convert("RGBA")
            data = ask(client, [part_bytes(anchor), part_bytes(ref),
                                "Image 1 is the character to keep (design, colors, face). Image 2 shows the pose and expression "
                                "to copy. Draw the character of image 1 in exactly the pose, expression and gesture of the owl in "
                                "image 2. It must be the NEW animal, never an owl. " + STYLE])
            (ROOT / "_raw" / f"{name}_{pose}.png").write_bytes(data)
            cut(data).save(target)
            print(name, pose, flush=True)


main()
