"""Chạy: python test_han_muc.py. Thử hạn mức qua API thật của máy chủ, không gọi Google."""
import os
import tempfile

os.environ["DATA_DIR"] = tempfile.mkdtemp()
from fastapi.testclient import TestClient  # noqa: E402

import server  # noqa: E402

server.enqueue = lambda job_id, stage: server.update(job_id, status="cho_soan")  # không chạy việc thật
server.app.dependency_overrides[server.current_user] = lambda: {"email": "gv@thu.test", "admin": False}
client = TestClient(server.app)
body = {"problem": "Giải phương trình x + 1 = 2 giúp em.", "voice": "Puck"}
limit = server.han_muc.LIMITS["soan"]
codes = [client.post("/jobs", json=body).status_code for _ in range(limit + 1)]
assert codes == [200] * limit + [429], codes
assert client.get("/me").json()["left"] == {"video": 5, "soan": 0}
job = next(server.JOBS.glob("*/job.json")).parent.name
server.refund(job)
server.refund(job)  # hoàn hai lần cũng chỉ trả một lượt
assert client.get("/me").json()["left"]["soan"] == 1
print("Đạt")
