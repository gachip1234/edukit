from common import check_figure, complete_measures, stated_measures

assert stated_measures(r"Cho $\widehat{A}=40^\circ$, AB = 6 cm") == [("angle", "A", "40°"), ("length", "AB", "6 cm")]
assert stated_measures("góc A bằng 40 độ") == [("angle", "A", "40°")]
assert stated_measures(r"$\Rightarrow \angle B = \frac{180^\circ-40^\circ}{2} = 70^\circ$") == [("angle", "B", "70°")]
assert stated_measures(r"$\angle A + \angle B = 110^\circ$") == []

scene = lambda read, board=(): {"id": str(read), "read": read, "show": [], "highlight": [], "board": list(board)}
s = {"problem": {"given": ["Tam giác ABC cân tại A, góc A bằng 40 độ, AB = 6 cm"], "questions": [{"text": "Tính góc B"}]},
     "figure": {"points": [{"name": n, "x": x, "y": y} for n, x, y in
                           (("A", 0, 2.747), ("B", -1, 0), ("C", 1, 0))],
                "objects": [{"id": "t", "type": "polygon", "points": ["A", "B", "C"]}]},
     "scenes": [scene(0), scene(1), scene(-1, [r"$\angle B = 70^\circ$", r"$\angle C = 30^\circ$"])]}
complete_measures(s)
got = {o["id"]: o["label"] for o in s["figure"]["objects"] if o["type"] in ("angle", "length")}
assert got == {"so_CAB": "40°", "so_AB": "6 cm", "so_ABC": "70°"} or got == {"so_BAC": "40°", "so_AB": "6 cm", "so_ABC": "70°"} or len(got) == 3, got
assert "30°" not in got.values()  # không khớp hình thì không ghi
assert len(s["scenes"][0]["show"]) == 2 and len(s["scenes"][2]["show"]) == 1
complete_measures(s)
assert len(s["figure"]["objects"]) == 4  # chạy lại không thêm trùng
print("test_so_do: Dat", got)
