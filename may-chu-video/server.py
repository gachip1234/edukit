"""Máy chủ công cụ tạo video cho giáo viên được cấp quyền.

Chạy thử trên máy:  DEV_LOGIN=email@... uvicorn server:app --port 8000
Trên mây cần:       GOOGLE_CLIENT_ID, ADMIN_EMAIL, APP_SECRET, DATA_DIR (ổ lưu bền), ALLOWED_ORIGIN
Lưu lên Drive (tùy chọn): DRIVE_REFRESH_TOKEN, DRIVE_CLIENT_ID, DRIVE_CLIENT_SECRET, DRIVE_FOLDER_ID
"""
import hashlib
import hmac
import json
import os
import queue
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import BaseModel, Field

import han_muc
from tinh import check_math
from server_voices import MASCOTS, VOICES

HERE = Path(__file__).parent
DATA = Path(os.environ.get("DATA_DIR", HERE / "data")).resolve()
JOBS = DATA / "jobs"
JOBS.mkdir(parents=True, exist_ok=True)
CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
ADMIN = os.environ.get("ADMIN_EMAIL", "").lower()
DEV_LOGIN = os.environ.get("DEV_LOGIN", "").lower()  # chỉ có tác dụng với yêu cầu từ chính máy này
SECRET = os.environ.get("APP_SECRET") or secrets.token_hex(32)
QUALITY = os.environ.get("VIDEO_QUALITY", "qh")
SELF_URL = os.environ.get("SELF_URL", "")  # địa chỉ của chính máy chủ trên Cloud Run
USAGE = DATA / "luot.json"  # số lượt còn lại của từng người
REQUESTS = DATA / "yeu_cau_luot.json"  # tin xin cấp lượt gửi cho quản trị viên
BUY_ENABLED = os.environ.get("BUY_ENABLED", "") == "1"  # nút mua thêm lượt: tắt, sau này mới mở
# nơi dựng tạm: ổ cục bộ. Không dùng %TEMP% của Windows vì dvisvgm (MiKTeX) không đổi được công thức ở đó
WORK = Path(os.environ.get("WORK_DIR", HERE / "tmp")).resolve()
WORK.mkdir(parents=True, exist_ok=True)


MAX_PARTS = 8  # tối đa 7 bài tự luận + 1 phần trắc nghiệm trong một video ghép
lock = threading.RLock()
work: "queue.Queue[tuple[str, str]]" = queue.Queue()
pending: list[tuple[str, str]] = []  # (mã việc, bước) đang chờ hoặc đang chạy, để ước lượng thời gian


def read_json(path, default=None):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def write_json(path, value):
    tmp = Path(f"{path}.tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


# ------------------------------------------------------------------ đăng nhập và phân quyền
def teachers():
    return read_json(DATA / "teachers.json", [])


def current_user(request: Request, authorization: str = Header("")):
    local = request.client and request.client.host in ("127.0.0.1", "::1")
    if DEV_LOGIN and local and not CLIENT_ID:
        return {"email": DEV_LOGIN, "admin": True}
    token = authorization.removeprefix("Bearer ").strip()
    if not token or not CLIENT_ID:
        raise HTTPException(401, "Bạn chưa đăng nhập.")
    try:
        info = id_token.verify_oauth2_token(token, google_requests.Request(), CLIENT_ID)
    except ValueError:
        raise HTTPException(401, "Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.")
    email = info.get("email", "").lower()
    if not info.get("email_verified") or (email != ADMIN and email not in teachers()):
        raise HTTPException(403, "Tài khoản này chưa được cấp quyền. Liên hệ quản trị viên.")
    return {"email": email, "admin": email == ADMIN}


def admin_only(user=Depends(current_user)):
    if not user["admin"]:
        raise HTTPException(403, "Chỉ quản trị viên.")
    return user


# ------------------------------------------------------------------ ước lượng thời gian
def stats():
    return read_json(DATA / "stats.json", {"soan": 100.0, "video": 900.0})


def record(stage, seconds):
    with lock:
        s = stats()
        s[stage] = round(0.6 * s.get(stage, seconds) + 0.4 * seconds, 1)
        write_json(DATA / "stats.json", s)


def eta(job_id):
    """Số giây còn lại, gồm cả các việc xếp trước."""
    s, total = stats(), 0.0
    for jid, stage in list(pending):
        cost = s.get(stage, 180.0)
        meta = read_json(JOBS / jid / "job.json", {})
        if meta.get("started"):
            cost = max(cost - (time.time() - meta["started"]), 30)
        total += cost
        if jid == job_id:
            return int(total)
    return None


# ------------------------------------------------------------------ xử lý nền (mỗi lúc một việc)
def update(job_id, **changes):
    with lock:
        path = JOBS / job_id / "job.json"
        meta = read_json(path)
        meta.update(changes)
        write_json(path, meta)


def reason(log):
    """Câu báo lỗi cho giáo viên, theo nhật ký."""
    if re.search(r"RESOURCE_EXHAUSTED|\b429\b|UNAVAILABLE|\b503\b", log):
        return "Google đang quá tải hoặc hết hạn mức. Hãy thử lại sau vài phút."
    if re.search(r"PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b|NOT_FOUND", log):
        return "Máy chủ chưa được Google cho phép. Hãy báo quản trị viên."
    if re.search(r"SAFETY|PROHIBITED_CONTENT|blocked", log):
        return "Google từ chối nội dung này. Hãy kiểm tra lại đề bài và phong cách giọng đọc."
    return "Tạo không thành công. Hãy thử lại hoặc sửa đề bài cho rõ hơn."


def run_step(job_id, stage):
    job = JOBS / job_id
    started = time.time()
    update(job_id, status="dang_soan" if stage == "soan" else "dang_dung", started=started, step="")
    if stage == "ghep":  # ghép các video đã dựng, không gọi AI
        import ghep

        meta = read_json(job / "job.json")
        # ghép trên ổ cục bộ rồi mới chép về: ổ mây gắn ngoài không đọc lại được tệp đang ghi dở
        with tempfile.TemporaryDirectory(dir=WORK) as tmp:
            parts = []
            for n, (src, name) in enumerate(meta["sources"]):
                local = Path(tmp) / f"bai{n}"
                local.mkdir()
                for item in ("video.mp4", "video.srt"):
                    if (JOBS / src / item).exists():
                        shutil.copy(JOBS / src / item, local / item)
                parts.append((name, local))
            out = Path(tmp) / "ghep"
            try:
                ghep.merge(out, parts)
            except subprocess.CalledProcessError as e:
                print("Lỗi ghép:", e, e.stderr, flush=True)
                raise RuntimeError("Ghép không thành công. Hãy thử lại, nếu vẫn lỗi thì báo quản trị viên.")
            for item in ("video.mp4", "video.srt"):
                shutil.copy(out / item, job / item)
        record(stage, time.time() - started)
        return
    env = {**os.environ, "PYTHONUTF8": "1"}
    # dựng trong thư mục tạm (ổ mây gắn ngoài ghi chậm), xong mới chép kết quả về
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        tmp = Path(tmp) / "job"
        shutil.copytree(job, tmp, ignore=shutil.ignore_patterns("media", "*.mp4"))
        cmd = ([sys.executable, HERE / "soan.py", tmp / "de_bai.txt", tmp] if stage == "soan"
               else [sys.executable, HERE / "tao_video.py", tmp, QUALITY])
        with open(job / f"{stage}.log", "w", encoding="utf-8") as log:
            proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env,
                                    text=True, encoding="utf-8", errors="replace")
            killer = threading.Timer(3600, proc.kill)
            killer.start()
            for line in proc.stdout:
                log.write(line)
                if line.startswith("@@"):
                    update(job_id, step=line[2:].strip())
            code = proc.wait()
            killer.cancel()
        if code:
            raise RuntimeError(reason((job / f"{stage}.log").read_text(encoding="utf-8", errors="replace")))
        keep = ["script.json", "loi_giai.md"] if stage == "soan" else ["video.mp4", "video.srt", "soat.json"]
        for name in keep:
            shutil.copy(tmp / name, job / name)
        for folder in ("audio", "pictures"):  # giữ lại để tạo lại không phải trả phí lần nữa
            if stage == "video" and (tmp / folder).exists():
                shutil.copytree(tmp / folder, job / folder, dirs_exist_ok=True)
    record(stage, time.time() - started)


def worker():
    while True:
        job_id, stage = work.get()
        try:
            run_step(job_id, stage)
            if stage == "soan":
                update(job_id, status="cho_duyet", started=None)
            else:
                changes = {"status": "xong", "started": None, "warning": ""}
                check = read_json(JOBS / job_id / "soat.json", {})
                if check.get("bad"):
                    changes["warning"] = "Máy soát giọng còn nghi ngờ một số đoạn, hãy nghe lại: " + check["text"]
                if os.environ.get("DRIVE_REFRESH_TOKEN"):
                    try:
                        from drive import upload

                        meta = read_json(JOBS / job_id / "job.json")
                        changes["drive_url"] = upload(JOBS / job_id / "video.mp4", f"{meta['title'][:60]}.mp4", meta["owner"])
                    except Exception as e:  # video vẫn tải trực tiếp được
                        print("Lỗi Drive:", e, flush=True)
                update(job_id, **changes)
        except Exception as e:
            print(f"Việc {job_id} lỗi: {e}", flush=True)
            refund(job_id)
            update(job_id, status="loi", started=None, error=str(e)[:300])
        finally:
            pending.remove((job_id, stage))


def charge(user, kind):
    """Trừ một lượt trước khi xếp việc. Gọi trong khóa."""
    day = han_muc.take(USAGE, user["email"], kind, unlimited=user["admin"])
    if day is None:
        raise HTTPException(429, f"Thầy/cô đã hết lượt {han_muc.NAMES[kind]}. Hãy gửi yêu cầu cấp thêm lượt cho quản trị viên.")
    return {"email": user["email"], "kind": kind, "day": day}


def refund(job_id):
    """Việc lỗi thì trả lại lượt."""
    with lock:
        used = (read_json(JOBS / job_id / "job.json") or {}).get("charged")
        if used:
            if used["email"] != ADMIN:  # quản trị viên không bị trừ lượt nên không cộng lại
                han_muc.change(USAGE, used["email"], used["kind"], 1)
            update(job_id, charged=None)


def enqueue(job_id, stage):
    update(job_id, status="cho_soan" if stage == "soan" else "cho_dung", error="")
    pending.append((job_id, stage))
    work.put((job_id, stage))


def keep_awake():
    """Cloud Run được phép tắt máy khi không có yêu cầu, dù video đang dựng dở. Còn việc thì tự gọi mình."""
    while True:
        time.sleep(60)
        if pending and SELF_URL:
            try:
                urllib.request.urlopen(f"{SELF_URL}/config", timeout=20).close()
            except OSError as e:
                print("Không tự gọi được:", e, flush=True)


threading.Thread(target=worker, daemon=True).start()
threading.Thread(target=keep_awake, daemon=True).start()
# việc đang dở khi máy chủ khởi động lại: báo lỗi để giáo viên bấm làm lại
for path in JOBS.glob("*/job.json"):
    if read_json(path)["status"] in ("cho_soan", "dang_soan", "cho_dung", "dang_dung"):
        refund(path.parent.name)
        update(path.parent.name, status="loi", started=None, error="Máy chủ khởi động lại, hãy tạo lại.")

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"],
                   allow_origins=os.environ.get("ALLOWED_ORIGIN", "http://localhost:5173").split(","))


def sign(job_id, expires):
    return hmac.new(SECRET.encode(), f"{job_id}:{expires}".encode(), hashlib.sha256).hexdigest()


def load(job_id, user):
    if not re.fullmatch(r"[0-9a-f]{16}", job_id):
        raise HTTPException(404)
    meta = read_json(JOBS / job_id / "job.json")
    if not meta or (meta["owner"] != user["email"] and not user["admin"]):
        raise HTTPException(404, "Không tìm thấy.")
    return meta


def view(job_id, meta, full=False):
    out = {k: meta.get(k) for k in ("status", "step", "title", "created", "error", "warning", "drive_url", "group", "label", "part", "merged")}
    out["id"] = job_id
    opts = read_json(JOBS / job_id / "options.json", {})
    out["voice"], out["style"], out["mascot"] = opts.get("voice", ""), opts.get("style", ""), opts.get("mascot", "cu")
    out["eta"] = eta(job_id)
    if meta["status"] in ("cho_soan", "dang_soan", "cho_dung", "dang_dung"):  # để thanh tiến độ chạy theo thời gian thật
        out["elapsed"] = int(time.time() - meta["started"]) if meta.get("started") else None
        out["cost"] = int(stats().get("soan" if meta["status"] in ("cho_soan", "dang_soan") else "video", 180))
    if meta["status"] == "xong" and (JOBS / job_id / "video.mp4").exists():  # tệp có thể đã được dọn
        expires = int(time.time()) + 3600
        out["download"] = f"/jobs/{job_id}/video?expires={expires}&sig={sign(job_id, expires)}"
    if full and (JOBS / job_id / "script.json").exists():
        out["script"] = read_json(JOBS / job_id / "script.json")
        out["math_notes"] = check_math(out["script"])  # tính lại sau cả khi giáo viên sửa
        out["review_notes"] = (JOBS / job_id / "loi_giai.md").read_text(encoding="utf-8").partition("## ")[0]
    return out


@app.get("/config")
def config():
    return {"client_id": CLIENT_ID, "voices": VOICES, "mascots": MASCOTS, "estimate": stats(), "quota": han_muc.LIMITS, "buy": BUY_ENABLED}


@app.get("/me")
def me(user=Depends(current_user)):
    asked = any(r["email"] == user["email"] and not r["done"] for r in read_json(REQUESTS, []))
    return {**user, "left": None if user["admin"] else han_muc.left(USAGE, user["email"]), "pending": asked}


class CreditRequest(BaseModel):
    note: str = Field("", max_length=300)


@app.post("/credits/request")
def ask_credits(body: CreditRequest, user=Depends(current_user)):
    """Giáo viên hết lượt nhắn quản trị viên xin cấp thêm. Mỗi người chỉ có một yêu cầu đang chờ (gửi lại thì cập nhật)."""
    with lock:
        rows = read_json(REQUESTS, [])
        now = han_muc.now().strftime("%Y-%m-%d %H:%M")
        mine = next((r for r in rows if r["email"] == user["email"] and not r["done"]), None)
        if mine:
            mine.update(note=body.note.strip(), created=now)
        else:
            rows.append({"id": secrets.token_hex(6), "email": user["email"], "note": body.note.strip(), "created": now, "done": False})
        write_json(REQUESTS, rows[-300:])
    return {"ok": True}


class Seq(BaseModel):
    """Vị trí của bài trong một đề nhiều bài, để lời giảng nối liền khi ghép các video."""
    group: str = Field(pattern=r"^[0-9a-f]{16}$")
    i: int = Field(ge=1, le=MAX_PARTS)
    n: int = Field(ge=2, le=MAX_PARTS)
    label: str = Field(max_length=40)
    prev: str = Field("", max_length=40)
    next: str = Field("", max_length=40)


class NewJob(BaseModel):
    problem: str = Field(min_length=15, max_length=9000)
    voice: str
    style: str = Field("", max_length=300)
    mascot: str = "cu"
    seq: Seq | None = None


@app.post("/extract")
def extract(file: UploadFile = File(...), user=Depends(current_user)):
    """Đọc đề từ tệp. Tệp chỉ nằm trong bộ nhớ, không lưu lại."""
    from doc_de import MAX_BYTES, read_problems

    today = time.strftime("%Y-%m-%d")
    with lock:  # mỗi lần đọc đều tính phí
        usage = read_json(DATA / "extract.json", {})
        if usage.get("day") != today:
            usage = {"day": today}
        if usage.get(user["email"], 0) >= 30 and not user["admin"]:
            raise HTTPException(429, "Hôm nay thầy/cô đã tải tệp quá 30 lần.")
        usage[user["email"]] = usage.get(user["email"], 0) + 1
        write_json(DATA / "extract.json", usage)
    try:
        return read_problems(file.file.read(MAX_BYTES + 1))
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception as e:
        print("Lỗi đọc tệp:", e, flush=True)
        raise HTTPException(502, "Chưa đọc được tệp, hãy thử lại sau ít phút.")


@app.post("/jobs")
def create(body: NewJob, user=Depends(current_user)):
    if body.voice not in {v["id"] for v in VOICES}:
        raise HTTPException(422, "Giọng đọc không hợp lệ.")
    if body.mascot not in {m["id"] for m in MASCOTS}:
        raise HTTPException(422, "Linh thú không hợp lệ.")
    if body.seq:  # đề nhiều bài: bài nào gửi sau cũng giữ đúng giọng, phong cách và linh thú của bài đầu
        for path in JOBS.glob("*/job.json"):
            meta = read_json(path)
            if meta.get("group") == body.seq.group and meta.get("owner") == user["email"]:
                first = read_json(path.parent / "options.json", {})
                if first.get("voice") in {v["id"] for v in VOICES}:
                    body.voice, body.style, body.mascot = first["voice"], first.get("style", ""), first.get("mascot", "cu")
                break
    with lock:
        charged = charge(user, "soan")
        job_id = secrets.token_hex(8)
        job = JOBS / job_id
        job.mkdir()
        (job / "de_bai.txt").write_text(body.problem, encoding="utf-8")
        write_json(job / "options.json", {"voice": body.voice, "style": body.style, "mascot": body.mascot,
                                          **({"seq": body.seq.model_dump()} if body.seq else {})})
        write_json(job / "job.json", {"owner": user["email"], "title": body.problem[:200], "status": "",
                                      "group": body.seq.group if body.seq else "", "label": body.seq.label if body.seq else "",
                                      "part": body.seq.i if body.seq else 0,
                                      "created": han_muc.now().strftime("%Y-%m-%d %H:%M"), "charged": charged})
        enqueue(job_id, "soan")
    return view(job_id, read_json(job / "job.json"))


@app.get("/jobs")
def list_jobs(user=Depends(current_user)):
    mine = [(p.parent.name, m) for p in JOBS.glob("*/job.json") if (m := read_json(p))["owner"] == user["email"]]
    return [view(i, m) for i, m in sorted(mine, key=lambda x: x[1]["created"], reverse=True)[:80]]


@app.get("/jobs/{job_id}")
def get_job(job_id: str, user=Depends(current_user)):
    return view(job_id, load(job_id, user), full=True)


@app.delete("/jobs/{job_id}")
def delete_job(job_id: str, user=Depends(current_user)):
    """Xóa một bài (chờ duyệt, đã xong hoặc lỗi) cùng tệp của nó. Bản đã lưu trên Drive không bị xóa."""
    meta = load(job_id, user)
    if meta["status"] in ("cho_soan", "dang_soan", "cho_dung", "dang_dung"):
        raise HTTPException(409, "Bài đang được xử lý, chưa xóa được. Hãy đợi xong.")
    with lock:
        shutil.rmtree(JOBS / job_id, ignore_errors=True)
    return {"ok": True}


@app.post("/jobs/{job_id}/resoan")
def resoan(job_id: str, user=Depends(current_user)):
    """Soạn lại lời giải của MỘT bài từ chính đề đã lưu (không cần tải lại đề). Giọng, phong cách, linh thú giữ nguyên."""
    meta = load(job_id, user)
    if meta["status"] not in ("cho_duyet", "xong", "loi") or meta.get("merged"):
        raise HTTPException(409, "Bài này chưa soạn lại được lúc này.")
    if not (JOBS / job_id / "de_bai.txt").exists():
        raise HTTPException(409, "Không còn đề gốc của bài này, hãy tạo lại bài.")
    with lock:
        update(job_id, charged=charge(user, "soan"), drive_url="", warning="")
        for name in ("video.mp4", "video.srt", "soat.json"):  # video cũ ứng với lời giải cũ
            (JOBS / job_id / name).unlink(missing_ok=True)
        for folder in ("audio", "media"):
            shutil.rmtree(JOBS / job_id / folder, ignore_errors=True)
        enqueue(job_id, "soan")
    return view(job_id, read_json(JOBS / job_id / "job.json"))


class SceneEdit(BaseModel):
    say: str = Field(min_length=1, max_length=1500)
    subtitle: str = Field(max_length=1500)
    board: list[str] = Field(max_length=8)  # phần trắc nghiệm có bảng đáp án dài; bảng tự lật trang khi đầy


class Approve(BaseModel):
    scenes: list[SceneEdit]
    voice: str
    style: str = Field("", max_length=300)


@app.put("/jobs/{job_id}/approve")
def approve(job_id: str, body: Approve, user=Depends(current_user)):
    meta = load(job_id, user)
    if meta["status"] not in ("cho_duyet", "xong", "loi") or not (JOBS / job_id / "script.json").exists():
        raise HTTPException(409, "Chưa thể tạo video lúc này.")
    script = read_json(JOBS / job_id / "script.json")
    if len(body.scenes) != len(script["scenes"]) or body.voice not in {v["id"] for v in VOICES}:
        raise HTTPException(422, "Dữ liệu không khớp kịch bản.")
    for scene, edit in zip(script["scenes"], body.scenes):
        scene.update(edit.model_dump())
    with lock:
        write_json(JOBS / job_id / "script.json", script)
        old = read_json(JOBS / job_id / "options.json", {})
        voice, style = body.voice, body.style
        if meta.get("group") and old.get("voice"):  # đề nhiều bài: mọi bài giữ đúng giọng và phong cách đã chọn lúc soạn
            voice, style = old["voice"], old.get("style", "")
        write_json(JOBS / job_id / "options.json", {**old, "voice": voice, "style": style})
        update(job_id, charged=charge(user, "video"))
        enqueue(job_id, "video")
    return view(job_id, read_json(JOBS / job_id / "job.json"))


# Cloud Run chặn phản hồi gửi nguyên khối lớn hơn 32 MB (video ghép vượt mức này): gửi theo từng phần
PART = 8 * 1024 * 1024


def read_part(path, start, length):
    with open(path, "rb") as f:
        f.seek(start)
        while length > 0 and (data := f.read(min(length, 1024 * 1024))):
            length -= len(data)
            yield data


@app.get("/jobs/{job_id}/video")
def download(job_id: str, expires: int, sig: str, request: Request):
    if not re.fullmatch(r"[0-9a-f]{16}", job_id) or expires < time.time() or not hmac.compare_digest(sig, sign(job_id, expires)):
        raise HTTPException(403, "Liên kết tải đã hết hạn, hãy tải lại trang.")
    path = JOBS / job_id / "video.mp4"
    if not path.exists():
        raise HTTPException(404, "Video không còn trên máy chủ.")
    size = path.stat().st_size
    headers = {"Accept-Ranges": "bytes", "Content-Disposition": f'attachment; filename="video-toan-{job_id}.mp4"'}
    wanted = re.fullmatch(r"bytes=(\d*)-(\d*)", request.headers.get("range", ""))
    if wanted and (wanted[1] or wanted[2]):  # trình phát xin một đoạn (xem, tua)
        start = int(wanted[1]) if wanted[1] else max(size - int(wanted[2]), 0)
        end = int(wanted[2]) if wanted[1] and wanted[2] else size - 1
        if start >= size or end < start:
            raise HTTPException(416, headers={"Content-Range": f"bytes */{size}"})
        end = min(end, size - 1, start + PART - 1)
        headers |= {"Content-Range": f"bytes {start}-{end}/{size}", "Content-Length": str(end - start + 1)}
        return StreamingResponse(read_part(path, start, end - start + 1), 206, headers, "video/mp4")
    # tải cả tệp: không ghi Content-Length để máy chủ gửi kiểu từng khúc (chunked)
    return StreamingResponse(read_part(path, 0, size), 200, headers, "video/mp4")


@app.get("/admin/jobs")
def admin_jobs(user=Depends(admin_only)):
    """Video của các giáo viên khác, kèm liên kết Drive (thư mục của quản trị viên) để xem lại."""
    rows = [(p.parent.name, m) for p in JOBS.glob("*/job.json") if (m := read_json(p)) and m["owner"] != user["email"]]
    return [{**view(i, m), "owner": m["owner"]} for i, m in sorted(rows, key=lambda x: x[1]["created"], reverse=True)[:100]]


class Merge(BaseModel):
    jobs: list[str] = Field(min_length=2, max_length=MAX_PARTS)  # theo thứ tự muốn ghép
    title: str = Field("", max_length=120)


@app.post("/merge")
def merge(body: Merge, user=Depends(current_user)):
    """Ghép các video đã xong của chính người dùng thành một video dài. Không tốn lượt tạo video."""
    if len(set(body.jobs)) != len(body.jobs):
        raise HTTPException(422, "Mỗi video chỉ chọn một lần.")
    sources = []
    for jid in body.jobs:
        meta = load(jid, user)
        if meta["status"] != "xong" or meta.get("merged") or not (JOBS / jid / "video.mp4").exists():
            raise HTTPException(409, "Chỉ ghép được các video đã tạo xong (không ghép video đã ghép).")
        sources.append((jid, meta.get("label") or meta["title"][:30]))
    with lock:
        job_id = secrets.token_hex(8)
        job = JOBS / job_id
        job.mkdir()
        title = body.title.strip() or "Cả đề: " + ", ".join(name for _, name in sources)[:100]
        write_json(job / "job.json", {"owner": user["email"], "title": title, "status": "", "merged": True,
                                      "sources": sources, "created": han_muc.now().strftime("%Y-%m-%d %H:%M")})
        enqueue(job_id, "ghep")
    return view(job_id, read_json(job / "job.json"))


@app.get("/admin/credits")
def admin_credits(user=Depends(admin_only)):
    """Số lượt của từng giáo viên và các yêu cầu xin cấp đang chờ."""
    emails = sorted(set(teachers()) | {r["email"] for r in read_json(REQUESTS, [])})
    return {"people": [{"email": e, "left": han_muc.left(USAGE, e)} for e in emails],
            "requests": [r for r in reversed(read_json(REQUESTS, [])) if not r["done"]]}


class Grant(BaseModel):
    email: str
    video: int = Field(0, ge=-1000, le=1000)
    soan: int = Field(0, ge=-1000, le=1000)


@app.put("/admin/credits")
def grant(body: Grant, user=Depends(admin_only)):
    """Cấp (số dương) hoặc thu hồi (số âm) lượt cho một giáo viên; yêu cầu của người đó được đóng lại."""
    email = body.email.strip().lower()
    if email not in teachers():
        raise HTTPException(404, "Không có giáo viên này trong danh sách.")
    with lock:
        for kind, step in (("video", body.video), ("soan", body.soan)):
            if step:
                han_muc.change(USAGE, email, kind, step)
        rows = read_json(REQUESTS, [])
        for r in rows:
            if r["email"] == email:
                r["done"] = True
        write_json(REQUESTS, rows)
    return {"email": email, "left": han_muc.left(USAGE, email)}


@app.delete("/admin/credits/requests/{request_id}")
def dismiss_request(request_id: str, user=Depends(admin_only)):
    with lock:
        rows = read_json(REQUESTS, [])
        for r in rows:
            if r["id"] == request_id:
                r["done"] = True
        write_json(REQUESTS, rows)
    return {"ok": True}


class Teachers(BaseModel):
    emails: list[str] = Field(max_length=500)


@app.get("/admin/teachers")
def get_teachers(user=Depends(admin_only)):
    return teachers()


@app.put("/admin/teachers")
def put_teachers(body: Teachers, user=Depends(admin_only)):
    emails = sorted({e.strip().lower() for e in body.emails if re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", e.strip())})
    write_json(DATA / "teachers.json", emails)
    return emails
