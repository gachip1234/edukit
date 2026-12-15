"""Chạy: python test_tinh.py"""
from tinh import check_math

DUNG = [
    r"V_{cau} = \frac{4}{3}\pi \cdot 6^3 = 288\pi \text{ (cm}^3\text{)}",
    r"V_{nuoc} = 288\pi \cdot 95\% = 273,6\pi \text{ (cm}^3\text{)}",
    r"V = 273,6\pi \cdot (100\% - 5\%) = 259,92\pi",
    r"R = 7 : 2 = 3,5 \text{ (cm)}",
    r"n = \frac{259,92\pi}{110,25\pi} \approx 2,36 \text{ (ly)}",
    r"S = 3,14 \cdot 6^2 = 113,04",
    r"S = \pi \cdot 6^2 \approx 113,1",
    r"\sqrt{3^2 + 4^2} = \sqrt{25} = 5",
    r"x = \sqrt{2} \approx 1,41",
    r"T = 140\,000 \cdot 2 = 280\,000",
    r"T = 5\,232\,600 : 90\% = 5.814.000",
    r"1 \text{ m} = 100 \text{ cm}",
    r"A = 2 \text{ triệu} = 2\,000\,000",
    r"\frac{2}{8} = 25\%",
    r"2x + 3 = 7 \Leftrightarrow x = 2",
    r"\Delta = 5^2 - 4 \cdot 2 \cdot (-6) = 73 > 0",
    r"x_1 = 2, x_2 = -3",
    r"x = 2\frac{1}{3} = \frac{7}{3}",
    r"\widehat{BAC} = 60^\circ",
    r"\overline{X} = \frac{162+135+170+150+180+175+190}{7} = \frac{1162}{7} = 166",
    r"a^2 = b^2 + c^2",
    r"V \approx 1\,200 = 1\,200",
]
SAI = [
    r"n = \frac{259,92\pi}{110,25\pi} \approx 2,35 \text{ (ly)}",
    r"V = \frac{4}{3}\pi \cdot 6^3 = 286\pi",
    r"S = 7 \cdot 8 = 54 \text{ (cm}^2\text{)}",
    r"x = \sqrt{2} = 1,41",
    r"y = 2 \cdot 5 = 10 = 12",
    r"T = 140\,000 \cdot 3 = 42\,000",
]


def errors(tex):
    return check_math({"scenes": [{"part": "Câu a", "board": [f"Ta có: ${tex}$"]}]})


bad = [f"báo nhầm: {t} -> {errors(t)}" for t in DUNG if errors(t)] + [f"bỏ lọt: {t}" for t in SAI if not errors(t)]
print("\n".join(bad) or f"Đạt: {len(DUNG)} phép đúng, {len(SAI)} phép sai")
for t in SAI:
    print(" ", *errors(t))
raise SystemExit(bool(bad))
