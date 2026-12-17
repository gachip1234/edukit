"""Lượt dùng của từng người: kim cương = lượt tạo video, bút lông chim = lượt soạn lời giải.
Mỗi người có số dư riêng (mặc định 8 video, 16 soạn), dùng hết thì xin quản trị viên cấp thêm. Việc nào lỗi thì được trả lại lượt."""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

VN = timezone(timedelta(hours=7))
LIMITS = {"video": int(os.environ.get("DEFAULT_VIDEOS", "8")), "soan": int(os.environ.get("DEFAULT_DRAFTS", "16"))}  # lượt cấp ban đầu
NAMES = {"video": "tạo video", "soan": "soạn lời giải"}


def now():
    return datetime.now(VN)


def load(path):
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) and "used" not in data else {}  # tệp cũ (đếm theo ngày) thì bỏ, mọi người nhận lượt mới


def left(path, email):
    mine = load(path).get(email, {})
    return {kind: max(int(mine.get(kind, start)), 0) for kind, start in LIMITS.items()}


def change(path, email, kind, step):
    """Cộng (step > 0) hoặc trừ (step < 0) lượt, không xuống dưới 0."""
    data = load(path)
    mine = left(path, email)
    mine[kind] = max(mine[kind] + step, 0)
    data[email] = mine
    Path(path).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def take(path, email, kind, unlimited=False):
    """Trừ một lượt. Trả về ngày đã trừ, None nếu đã hết. Gọi trong khóa của máy chủ."""
    if not unlimited:
        if left(path, email)[kind] <= 0:
            return None
        change(path, email, kind, -1)
    return now().strftime("%Y-%m-%d")
