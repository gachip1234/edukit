"""Bước 2+3 sau khi giáo viên đã duyệt: tạo giọng, dựng video, xuất phụ đề.
Chạy: python tao_video.py thu_muc_ra [ql|qm|qh]"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from common import match_voice, read_options, complete_measures, check_figure


def ts(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def plain(text):
    for a, b in (("^\\circ", "°"), ("^2", "²"), ("\\Delta ", "Δ"), ("$", "")):
        text = text.replace(a, b)
    return text


def main():
    job = Path(sys.argv[1]).resolve()
    quality = sys.argv[2] if len(sys.argv) > 2 else "qm"
    script = json.load(open(job / "script.json", encoding="utf-8"))
    complete_measures(script)  # bài soạn trước đây cũng được ghi số đo
    match_voice(script, read_options(job).get("voice"))
    (job / "script.json").write_text(json.dumps(script, ensure_ascii=False, indent=1), encoding="utf-8")
    errors = check_figure(script)
    if errors:
        raise SystemExit("script.json còn lỗi:\n" + "\n".join(errors))
    here = Path(__file__).parent
    env = {**os.environ, "JOB": str(job)}
    def step(name, script):
        print(f"@@{name}", flush=True)
        subprocess.run([sys.executable, here / script, job], check=True, env=env)

    step("ve", "ve_hinh.py")
    step("giong", "giong.py")
    step("soat", "soat_tieng.py")
    bad = json.load(open(job / "soat.json", encoding="utf-8"))["bad"]
    if bad:
        audio = json.load(open(job / "audio.json"))
        for i in bad:
            os.remove(audio[i]["file"])
        step("giong", "giong.py")
        step("soat", "soat_tieng.py")
    print("@@dung", flush=True)
    subprocess.run([sys.executable, "-m", "manim", f"-{quality}", "--media_dir", job / "media",
                    here / "dung.py", "Video"], check=True, env=env)
    video = max((job / "media" / "videos").rglob("Video.mp4"), key=os.path.getmtime)  # bản vừa dựng
    shutil.copy(video, job / "video.mp4")

    lines = []
    for n, (start, end, text) in enumerate(json.load(open(job / "timeline.json", encoding="utf-8")), 1):
        lines.append(f"{n}\n{ts(start)} --> {ts(end)}\n{plain(text)}\n")
    (job / "video.srt").write_text("\n".join(lines), encoding="utf-8")
    print("Xong:", job / "video.mp4")


main()
