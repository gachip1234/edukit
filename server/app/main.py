"""Máy chủ phụ trợ của EduKit: vẽ hình hình học bằng Manim.

POST /ve-hinh  {"spec": {...}}  ->  image/png
GET  /healthz
Biến môi trường:
  ALLOWED_ORIGINS  danh sách origin, cách nhau bởi dấu phẩy (mặc định https://edukit.io.vn)
  RATE_PER_MIN     số lượt vẽ tối đa mỗi IP mỗi phút (mặc định 10)
"""
import json
import os
import subprocess
import sys
import tempfile
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "https://edukit.io.vn").split(",") if o.strip()]
RATE = int(os.getenv("RATE_PER_MIN", "10"))
TIMEOUT = 50  # giây
MAX_SPEC_BYTES = 20_000

app = FastAPI(title="EduKit server", docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_origin_regex=r"http://localhost:\d+",
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

_hits: dict[str, deque] = defaultdict(deque)


def _limit(ip: str) -> None:
    now = time.time()
    q = _hits[ip]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= RATE:
        raise HTTPException(429, "Gửi quá nhiều yêu cầu, thử lại sau ít phút")
    q.append(now)


class DrawReq(BaseModel):
    spec: dict


@app.get("/ping")
def healthz():
    return {"ok": True}


@app.post("/ve-hinh")
def ve_hinh(req: DrawReq, request: Request):
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[0].strip()
    _limit(ip)
    raw = json.dumps(req.spec)
    if len(raw.encode()) > MAX_SPEC_BYTES:
        raise HTTPException(413, "Mô tả hình quá lớn")
    with tempfile.TemporaryDirectory() as tmp:
        spec_path = Path(tmp) / "spec.json"
        out_path = Path(tmp) / "out.png"
        spec_path.write_text(raw, encoding="utf8")
        try:
            r = subprocess.run(
                [sys.executable, "-m", "app.render", str(spec_path), str(out_path), tmp],
                capture_output=True, text=True, timeout=TIMEOUT,
                cwd=Path(__file__).resolve().parent.parent,
            )
        except subprocess.TimeoutExpired:
            raise HTTPException(504, "Vẽ hình quá lâu")
        if r.returncode != 0 or not out_path.exists():
            msg = (r.stderr or r.stdout or "").strip().splitlines()
            raise HTTPException(422, msg[-1][:300] if msg else "Không vẽ được hình")
        return Response(out_path.read_bytes(), media_type="image/png",
                        headers={"Cache-Control": "no-store"})
