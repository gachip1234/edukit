"""Mọi lệnh gọi Gemini đi qua đây để một lần Google từ chối không làm hỏng cả video:
quá tải thì chờ rồi gọi lại; không nhận khuôn dữ liệu thì gửi khuôn trong lời nhắc; trả lời hỏng thì xin lại."""
import json
import random
import time

import requests
from google import genai
from google.genai import errors, types

from common import credentials, project_id

BUSY = {408, 429, 500, 502, 503, 504}
NETWORK = [requests.RequestException, ConnectionError, TimeoutError]
for name in ("httpx", "httpx2"):  # tùy phiên bản google-genai dùng thư viện nào
    try:
        NETWORK.append(__import__(name).HTTPError)
    except ImportError:
        pass


def make_client():
    cred = credentials()
    return genai.Client(vertexai=True, project=project_id(cred), location="global", credentials=cred)


def pause(attempt):
    time.sleep(min(60, 4 * 2 ** attempt) + random.random() * 2)


def generate(client, model, contents, schema=None, temperature=None, tries=6, check=None, config=None, **extra):
    """Trả về (response, dữ liệu). Có schema thì dữ liệu là dict đúng khuôn; không thì None.
    check(response) trả False nghĩa là câu trả lời dùng không được, xin lại."""
    parts = list(contents) if isinstance(contents, list) else [contents]
    in_prompt, last = False, None
    for attempt in range(tries):
        send, cfg = parts, config
        if config is None:
            options = dict(extra)
            if temperature is not None:
                options["temperature"] = temperature
            if schema is not None:
                options["response_mime_type"] = "application/json"
                if in_prompt:
                    send = parts + ["Trả về đúng một JSON theo khuôn (JSON Schema) sau:\n"
                                    + json.dumps(schema.model_json_schema(), ensure_ascii=False)]
                else:
                    options["response_schema"] = schema
            cfg = types.GenerateContentConfig(**options)
        try:
            r = client.models.generate_content(model=model, contents=send, config=cfg)
        except errors.APIError as e:
            last = e
            if e.code == 400 and schema is not None and not in_prompt:
                print("  Google không nhận khuôn dữ liệu, gửi khuôn trong lời nhắc:", str(e)[:200], flush=True)
                in_prompt = True
                continue
            if e.code not in BUSY:
                raise  # sai quyền, sai tên mô hình, đề bị chặn...: gọi lại cũng vậy
            print(f"  Google đang bận ({e.code}), chờ rồi gọi lại", flush=True)
            pause(attempt)
            continue
        except tuple(NETWORK) as e:
            last = e
            print("  Mất kết nối, gọi lại:", type(e).__name__, flush=True)
            pause(attempt)
            continue
        try:
            if check and not check(r):
                raise ValueError("câu trả lời rỗng")
            data = schema.model_validate_json(r.text).model_dump() if schema else None
            return r, data
        except Exception as e:  # JSON cụt, thiếu trường, bị chặn không có nội dung
            last = e
            print("  Trả lời chưa dùng được, xin lại:", str(e)[:150], flush=True)
            time.sleep(2)
    raise RuntimeError(f"Google không trả lời được sau {tries} lần: {last}")
