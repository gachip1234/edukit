from common import draw_sequence, show_plan

objs = {"A": {"id": "A", "type": "point", "points": ["A"]}, "B": {"id": "B", "type": "point", "points": ["B"]},
        "AB": {"id": "AB", "type": "segment", "points": ["A", "B"]},
        "tAB": {"id": "tAB", "type": "ticks", "points": ["A", "B"]}}
# lời giảng nhắc "bằng" ngay từ đầu: vạch bằng nhau vẫn không được lên trước đoạn AB
seq = [o for *_, o in draw_sequence(objs, ["tAB", "AB", "A", "B"], "Hai đoạn bằng nhau, xét đoạn A B nhé.", 6)]
assert seq.index("tAB") > seq.index("AB"), seq
assert seq.index("AB") > seq.index("A"), seq
# ký hiệu AI cho hiện trước đoạn của nó: dời sang cùng cảnh với đoạn
scenes = [{"show": ["A", "B", "tAB"], "read": -1, "say": "x"}, {"show": ["AB"], "read": -1, "say": "y"}]
plan = show_plan(scenes, objs)
assert "tAB" not in plan[0] and "tAB" in plan[1], plan
print("Dat", seq)
