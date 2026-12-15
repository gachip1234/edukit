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


def video_length(path):
    """Độ dài riêng của luồng hình (khác độ dài âm thanh: âm do Manim xuất ra thường ngắn hơn hình vài giây)."""
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def align(source, target):
    """Chép video, giữ nguyên hình, kéo dài hoặc cắt âm thanh cho đúng bằng độ dài hình.
    Nếu không làm thế, âm của bài sau sẽ chạy sớm hơn hình đúng bằng phần âm bị hụt của bài trước."""
    length = video_length(source)
    has_audio = bool(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index",
                                     "-of", "csv=p=0", str(source)], capture_output=True, text=True).stdout.strip())
    if has_audio:
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(source), "-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy",
               "-af", "apad", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", f"{length:.6f}", str(target)]
    else:  # hình không có tiếng: thêm âm im lặng để các đoạn cùng cấu trúc
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(source), "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
               "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", f"{length:.6f}", str(target)]
    subprocess.run(cmd, check=True)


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
    # mỗi bài: âm thanh khớp đúng độ dài hình rồi mới nối, để âm bài sau không lệch
    fixed = []
    for n, (_, folder) in enumerate(parts):
        target = out / f"doan_{n}.mp4"
        align(Path(folder) / "video.mp4", target)
        fixed.append(target)
    times = [duration(path) for path in fixed]
    listing = out / "danh_sach.txt"
    listing.write_text("".join(f"file '{path.resolve().as_posix()}'\n" for path in fixed), encoding="utf-8")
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
    for path in fixed:  # đoạn tạm đã nối xong
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    args = sys.argv[2:]
    merge(sys.argv[1], list(zip(args[0::2], args[1::2])))
