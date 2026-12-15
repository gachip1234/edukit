"""Ghép nhiều video đã dựng (cùng một đề) thành một video dài, kèm phụ đề và mục lục chương.
Dùng: python ghep.py thu_muc_ra 'Tên chương 1' thu_muc_bai_1 'Tên chương 2' thu_muc_bai_2 ..."""
import json
import re
import subprocess
import sys
from pathlib import Path


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return float(json.loads(out)["format"]["duration"])


def stamp(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def seconds(text):
    h, m, rest = text.split(":")
    s, ms = rest.split(",")
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000


def shift_srt(text, offset, first):
    """Dời mọi mốc thời gian của một tệp phụ đề, đánh số tiếp."""
    out, n = [], first
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = block.strip().splitlines()
        if len(lines) < 3 or "-->" not in lines[1]:
            continue
        a, b = (seconds(x.strip()) for x in lines[1].split("-->"))
        out.append(f"{n}\n{stamp(a + offset)} --> {stamp(b + offset)}\n" + "\n".join(lines[2:]) + "\n")
        n += 1
    return out


def merge(out, parts):
    """parts: danh sách (tên chương, thư mục bài đã có video.mp4 và video.srt)."""
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    times = [duration(Path(folder) / "video.mp4") for _, folder in parts]
    listing = out / "danh_sach.txt"
    listing.write_text("".join(f"file '{(Path(folder) / 'video.mp4').resolve().as_posix()}'\n" for _, folder in parts),
                       encoding="utf-8")
    meta, start = [";FFMETADATA1"], 0.0
    for (name, _), length in zip(parts, times):
        meta += ["[CHAPTER]", "TIMEBASE=1/1000", f"START={int(start * 1000)}", f"END={int((start + length) * 1000)}",
                 f"title={name}"]
        start += length
    (out / "chuong.txt").write_text("\n".join(meta), encoding="utf-8")

    base = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
            "-i", str(out / "chuong.txt"), "-map", "0", "-map_metadata", "1", "-map_chapters", "1"]
    target = str(out / "video.mp4")
    # các video cùng một cấu hình dựng nên nối thẳng, không mã hóa lại (nhanh, không giảm chất lượng)
    if subprocess.run([*base, "-c", "copy", "-movflags", "+faststart", target]).returncode:
        subprocess.run([*base, "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", target], check=True)

    srt, offset, n = [], 0.0, 1
    for (_, folder), length in zip(parts, times):
        path = Path(folder) / "video.srt"
        if path.exists():
            blocks = shift_srt(path.read_text(encoding="utf-8"), offset, n)
            srt += blocks
            n += len(blocks)
        offset += length
    (out / "video.srt").write_text("\n".join(srt), encoding="utf-8")


if __name__ == "__main__":
    args = sys.argv[2:]
    merge(sys.argv[1], list(zip(args[0::2], args[1::2])))
