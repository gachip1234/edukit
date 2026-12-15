"""Lượt dùng mỗi ngày của từng người (tính theo giờ Việt Nam), để key AI chung không bị dùng quá.
Mỗi lần tạo video là một lượt. Soạn lời giải có trần riêng. Việc nào lỗi thì được trả lại lượt."""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

VN = timezone(timedelta(hours=7))
LIMITS = {"video": int(os.environ.get("DAILY_VIDEOS", "5")), "soan": int(os.environ.get("DAILY_DRAFTS", "15"))}
NAMES = {"video": "tạo video", "soan": "soạn lời giải"}


def now():
    return datetime.now(VN)


def load(path, day):
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        data = {}
    return data if data.get("day") == day else {"day": day, "used": {}}


def change(path, email, kind, step, day=None):
    day = day or now().strftime("%Y-%m-%d")
    data = load(path, day)
    mine = data["used"].setdefault(email, {})
    mine[kind] = max(mine.get(kind, 0) + step, 0)
    Path(path).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def left(path, email):
    used = load(path, now().strftime("%Y-%m-%d"))["used"].get(email, {})
    return {kind: max(limit - used.get(kind, 0), 0) for kind, limit in LIMITS.items()}


def take(path, email, kind, unlimited=False):
    """Trừ một lượt. Trả về ngày đã trừ (để hoàn lại đúng ngày), None nếu đã hết. Gọi trong khóa của máy chủ."""
    if not unlimited and left(path, email)[kind] <= 0:
        return None
    day = now().strftime("%Y-%m-%d")
    change(path, email, kind, 1, day)
    return day
