"""Kiểm: tự thêm dấu bằng nhau cho đoạn còn thiếu, và ước thời điểm giọng đọc tới một cụm chữ. Chạy: python test_hinh.py"""
from common import check_figure, complete_ticks, cue_time


def script():
    return {
        "problem": {"given": ["Cho hình chữ nhật ABCD."], "questions": [{"label": "a", "text": "Chứng minh"}]},
        "visuals": {}, "figure": {
            "points": [{"name": "A", "x": 0, "y": 0}, {"name": "B", "x": 4, "y": 0}, {"name": "C", "x": 4, "y": 3},
                       {"name": "D", "x": 0, "y": 3}, {"name": "M", "x": 2, "y": 0}],
            "objects": [{"id": "ab", "type": "segment", "points": ["A", "B"]},
                        {"id": "tAB", "type": "ticks", "points": ["A", "B"], "count": 2}],
            "checks": [{"type": "length_ratio", "points": ["A", "B", "D", "C"], "value": 1},
                       {"type": "midpoint", "points": ["M", "A", "B"]}]},
        "scenes": [{"id": "s1", "part": "Đề bài", "say": "Ta có A B bằng D C, rất đẹp.", "read": 0, "show": ["ab", "tAB"],
                    "highlight": [], "cues": [{"say": "A B bằng", "ids": ["tAB"]}]},
                   {"id": "s2", "part": "Câu a", "say": "x", "read": 1, "show": [], "highlight": []}]}


s = script()
complete_ticks(s)
ids = [o["id"] for o in s["figure"]["objects"]]
ticks = {o["id"]: o for o in s["figure"]["objects"] if o["type"] == "ticks"}
assert "tk_DC" in ids, ids  # AB = DC: thêm dấu cho DC
assert ticks["tk_DC"]["count"] == 2 and ticks["tk_DC"]["points"] == ["D", "C"]
assert "tk_AM" not in ids and "tk_MB" not in ids  # M là trung điểm nhưng cả AM, MB chưa có dấu: không tự bịa
assert s["scenes"][0]["show"] == ["ab", "tAB", "tk_DC"], s["scenes"][0]["show"]
assert s["scenes"][0]["cues"][0]["ids"] == ["tAB", "tk_DC"]  # lóe cả hai đoạn
complete_ticks(s)  # chạy lại không thêm nữa
assert [o["id"] for o in s["figure"]["objects"]].count("tk_DC") == 1
assert not [e for e in check_figure(s) if "cues" in e or "không tồn tại" in e], check_figure(s)

s["scenes"][0]["cues"].append({"say": "không có trong lời", "ids": ["ab"]})
assert any("cues" in e for e in check_figure(s))

# trung điểm: đã có dấu cho AM thì thêm cho MB
m = script()
m["figure"]["objects"] = [{"id": "tAM", "type": "ticks", "points": ["A", "M"], "count": 1}]
m["figure"]["checks"] = [{"type": "midpoint", "points": ["M", "A", "B"]}]
m["scenes"][0]["show"] = ["tAM"]
complete_ticks(m)
assert any(o["id"] == "tk_MB" for o in m["figure"]["objects"])

say = "Ôi chà! Nhìn nè, A B bằng D C đó nha, quá đã."
t = cue_time(say, "A B bằng", 10.0)
assert t is not None and 2.0 < t < 6.0, t
assert cue_time(say, "xyz", 10.0) is None
assert cue_time(say, "ôi chà", 10.0) == 0.0  # không phân biệt hoa thường; đầu câu thì 0
print("test_hinh: Đạt, cue A B bằng ->", round(t, 2), "s")
