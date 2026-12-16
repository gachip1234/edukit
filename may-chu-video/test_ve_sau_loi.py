from common import draw_time, show_plan

objs = {o["id"]: o for o in (
    {"id": "tri", "type": "polygon", "points": ["A", "B", "C"]},
    {"id": "tAD", "type": "ticks", "points": ["A", "D"]},
    {"id": "F", "type": "point", "points": ["F"]})}
say1 = "Gọi D, E lần lượt là trung điểm của A B và A C."
say2 = "Trên tia đối của tia E D lấy điểm F sao cho E F bằng E D."
scenes = [{"read": 0, "say": "Cho tam giác A B C có ba góc nhọn.", "show": ["tri"]},
          {"read": 1, "say": say1, "show": ["tAD", "F"]}, {"read": 2, "say": say2, "show": []}]
assert show_plan(scenes, objs) == [["tri"], ["tAD"], ["F"]]  # F dời sang câu nói về F
assert 1 < draw_time(objs["tri"], scenes[0]["say"], 4) <= 4
assert draw_time(objs["tAD"], say1, 5) > 4.5  # vạch bằng nhau: sau khi đọc hết câu
assert 1 < draw_time(objs["F"], say2, 6) < 5  # điểm F: ngay sau tiếng "F"
assert draw_time(objs["tri"], "Xét tam giác này nhé.", 3) == 3
print("test_ve_sau_loi: Dat")
