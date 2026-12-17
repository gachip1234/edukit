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
assert client.get("/me").json()["left"] == {"video": 8, "soan": 0}
job = next(server.JOBS.glob("*/job.json")).parent.name
server.refund(job)
server.refund(job)  # hoàn hai lần cũng chỉ trả một lượt
assert client.get("/me").json()["left"]["soan"] == 1
# hết lượt: gửi yêu cầu, quản trị viên cấp thêm
assert limit == 16 and server.han_muc.LIMITS["video"] == 8
assert client.post("/credits/request", json={"note": "Em xin thêm"}).status_code == 200
assert client.post("/credits/request", json={"note": "Xin lại"}).status_code == 200  # gửi lại chỉ cập nhật
assert client.get("/me").json()["pending"] is True
server.teachers = lambda: ["gv@thu.test"]
server.app.dependency_overrides[server.current_user] = lambda: {"email": "admin@thu.test", "admin": True}
info = client.get("/admin/credits").json()
assert len(info["requests"]) == 1 and info["requests"][0]["note"] == "Xin lại", info
assert client.put("/admin/credits", json={"email": "gv@thu.test", "video": 2, "soan": 5}).json()["left"] == {"video": 10, "soan": 6}
assert client.put("/admin/credits", json={"email": "la@thu.test", "video": 1}).status_code == 404
assert client.get("/admin/credits").json()["requests"] == []  # cấp xong thì yêu cầu được đóng
server.app.dependency_overrides[server.current_user] = lambda: {"email": "gv@thu.test", "admin": False}
assert client.put("/admin/credits", json={"email": "gv@thu.test", "video": 9}).status_code == 403
print("Đạt")
