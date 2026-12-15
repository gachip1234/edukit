"""Chạy: python test_google.py (không gọi mạng). Giả lập Google từ chối và soát khuôn dữ liệu gửi đi."""
import json
from types import SimpleNamespace

from google.genai import errors
from pydantic import BaseModel

import goi_google
import soan

goi_google.pause = lambda attempt: None


class Item(BaseModel):
    name: str


def fake(*replies):
    seen = []

    def generate_content(model, contents, config):
        seen.append((contents, config))
        reply = replies[len(seen) - 1]
        if isinstance(reply, int):
            raise errors.APIError(reply, {"error": {"message": "giả lập"}})
        return SimpleNamespace(text=reply)

    return SimpleNamespace(models=SimpleNamespace(generate_content=generate_content)), seen


client, seen = fake(429, 503, '{"name": "a"}')
assert goi_google.generate(client, "m", "p", Item)[1] == {"name": "a"} and len(seen) == 3
client, seen = fake(400, '{"name": "b"}')  # không nhận khuôn -> gửi khuôn trong lời nhắc
assert goi_google.generate(client, "m", "p", Item)[1] == {"name": "b"}
assert seen[1][1].response_schema is None and "JSON Schema" in seen[1][0][-1]
client, seen = fake('{"nam', '{"name": "c"}')  # JSON cụt -> xin lại
assert goi_google.generate(client, "m", "p", Item)[1] == {"name": "c"}
client, seen = fake(403)
try:
    goi_google.generate(client, "m", "p", Item)
    raise AssertionError("403 phải báo ngay")
except errors.APIError:
    assert len(seen) == 1


def empty_enums(node, path="$"):
    if isinstance(node, dict):
        if "" in node.get("enum", []):
            yield path
        for key, value in node.items():
            yield from empty_enums(value, f"{path}.{key}")
    elif isinstance(node, list):
        for i, value in enumerate(node):
            yield from empty_enums(value, f"{path}[{i}]")


for model in (soan.Script, soan.Review):
    assert not (bad := list(empty_enums(model.model_json_schema()))), f"enum có chuỗi rỗng (Google từ chối): {bad}"
print("Đạt")
