"""Vẽ hình theo mô tả JSON bằng Manim, nền trắng nét đen (kiểu hình trong đề thi).

Chạy:  python -m app.render spec.json out.png workdir

Mô tả (spec), mọi trường đều tùy chọn:
{
  "points":   {"A": [0, 3], "B": [-2, 0], "C": [4, 0], "H": [0, 0]},
  "segments": [["A","B"], ["A","C"], ["A","H","dashed"]],
  "polygons": [["A","B","C"]],
  "circles":  [{"center": "O", "radius": 2}, {"center": "O", "through": "A"}],
  "right_angles": [["A","H","B"]],              # vuông góc tại điểm giữa
  "angles":   [{"points": ["B","A","C"], "label": "60°"}],
  "ticks":    [["A","B"], ["A","C"]],            # gạch đánh dấu hai đoạn bằng nhau
  "texts":    [{"at": [1, 1], "text": "a"}],
  "hide_labels": ["H"],
  "graph": {"expr": "x**2 - 2*x", "x": [-2, 4], "y": [-2, 8], "points": [[1, -1, "I"]]},
  "size": [1200, 900]
}
Có "graph" thì vẽ hệ trục và đồ thị hàm số; ngược lại vẽ hình hình học.
"""
import ast
import json
import math
import sys

import numpy as np
from manim import (BLACK, WHITE, Axes, Circle, Dot, DashedLine, Line, Polygon, Scene, Text,
                   VGroup, config, tempconfig, Arc, ORIGIN)

MAX_ITEMS = 60
LABEL_SIZE = 30
STROKE = 3.2
W, H = 12.0, 7.2  # vùng vẽ (đơn vị Manim) bên trong khung 14.2 x 8


# ---------- biểu thức hàm số an toàn ----------
_ALLOWED_FUNCS = {"sin": np.sin, "cos": np.cos, "tan": np.tan, "sqrt": np.sqrt, "abs": np.abs,
                  "exp": np.exp, "log": np.log, "ln": np.log, "log10": np.log10}
_ALLOWED_NAMES = {"x", "pi", "e"}
_ALLOWED_NODES = (ast.Expression, ast.BinOp, ast.UnaryOp, ast.Constant, ast.Name, ast.Load,
                  ast.Call, ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow, ast.USub, ast.UAdd, ast.Mod)


def compile_expr(src: str):
    src = src.replace("^", "**")
    tree = ast.parse(src, mode="eval")
    for n in ast.walk(tree):
        if not isinstance(n, _ALLOWED_NODES):
            raise ValueError("Biểu thức hàm số không hợp lệ")
        if isinstance(n, ast.Name) and n.id not in _ALLOWED_NAMES | set(_ALLOWED_FUNCS):
            raise ValueError(f"Tên không được phép: {n.id}")
        if isinstance(n, ast.Call) and not (isinstance(n.func, ast.Name) and n.func.id in _ALLOWED_FUNCS):
            raise ValueError("Hàm không được phép")
    code = compile(tree, "<expr>", "eval")
    env = {"__builtins__": {}, **_ALLOWED_FUNCS, "pi": math.pi, "e": math.e}

    def f(x):
        with np.errstate(all="ignore"):
            return eval(code, env, {"x": x})
    return f


# ---------- tiện ích ----------
def num(v, name="giá trị"):
    if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v):
        raise ValueError(f"{name} phải là số")
    return float(v)


def pt(v):
    if not (isinstance(v, (list, tuple)) and len(v) == 2):
        raise ValueError("Tọa độ phải có dạng [x, y]")
    return np.array([num(v[0]), num(v[1])])


def label(text, size=LABEL_SIZE):
    return Text(str(text), font="Liberation Serif", font_size=size, color=BLACK)


def build_geometry(spec):
    P = {k: pt(v) for k, v in (spec.get("points") or {}).items()}
    if not P:
        raise ValueError("Cần ít nhất một điểm trong 'points'")
    if len(P) > MAX_ITEMS:
        raise ValueError("Quá nhiều điểm")

    def get(name):
        if name not in P:
            raise ValueError(f"Điểm '{name}' chưa được khai báo")
        return P[name]

    circles = []
    for c in spec.get("circles") or []:
        o = get(c["center"])
        r = num(c["radius"], "bán kính") if "radius" in c else float(np.linalg.norm(get(c["through"]) - o))
        if r <= 0:
            raise ValueError("Bán kính phải dương")
        circles.append((o, r))

    # khung bao để tự co giãn
    pts = list(P.values())
    lo = np.min(pts, axis=0)
    hi = np.max(pts, axis=0)
    for o, r in circles:
        lo = np.minimum(lo, o - r)
        hi = np.maximum(hi, o + r)
    size = np.maximum(hi - lo, 1e-6)
    s = min(W / size[0], H / size[1])
    center = (lo + hi) / 2

    def T(p):
        q = (np.asarray(p, dtype=float) - center) * s
        return np.array([q[0], q[1], 0.0])

    g = VGroup()
    kw = dict(color=BLACK, stroke_width=STROKE)

    for poly in spec.get("polygons") or []:
        g.add(Polygon(*[T(get(n)) for n in poly], fill_opacity=0, **kw))
    for seg in spec.get("segments") or []:
        a, b = T(get(seg[0])), T(get(seg[1]))
        dashed = len(seg) > 2 and seg[2] == "dashed"
        g.add((DashedLine(a, b, dash_length=0.12, **kw) if dashed else Line(a, b, **kw)))
    for o, r in circles:
        g.add(Circle(radius=r * s, **kw).move_to(T(o)))

    for tri in spec.get("right_angles") or []:
        a, b, c = (get(n) for n in tri)
        u = (a - b) / (np.linalg.norm(a - b) or 1)
        v = (c - b) / (np.linalg.norm(c - b) or 1)
        d = 0.35 / s
        p1, p2, p3 = b + u * d, b + (u + v) * d, b + v * d
        g.add(Line(T(p1), T(p2), **kw), Line(T(p2), T(p3), **kw))

    for ang in spec.get("angles") or []:
        a, b, c = (get(n) for n in ang["points"])
        t1 = math.atan2(*(a - b)[::-1])
        t2 = math.atan2(*(c - b)[::-1])
        d = (t2 - t1 + math.pi) % (2 * math.pi) - math.pi
        rad = 0.6
        g.add(Arc(radius=rad, start_angle=t1, angle=d, arc_center=T(b), **kw))
        if ang.get("label"):
            mid = t1 + d / 2
            g.add(label(ang["label"], 24).move_to(T(b) + np.array([math.cos(mid), math.sin(mid), 0]) * (rad + 0.4)))

    for pair in spec.get("ticks") or []:
        a, b = T(get(pair[0])), T(get(pair[1]))
        m = (a + b) / 2
        dv = (b - a) / (np.linalg.norm(b - a) or 1)
        nv = np.array([-dv[1], dv[0], 0]) * 0.14
        g.add(Line(m - nv - dv * 0.05, m + nv - dv * 0.05, **kw))

    # nhãn điểm: đẩy ra xa trọng tâm hình
    hide = set(spec.get("hide_labels") or [])
    cen = np.mean([T(p) for p in pts], axis=0)
    for name, p in P.items():
        g.add(Dot(T(p), radius=0.06, color=BLACK))
        if name in hide:
            continue
        out = T(p) - cen
        n = np.linalg.norm(out)
        out = out / n if n > 1e-6 else np.array([0, 1.0, 0])
        g.add(label(name).move_to(T(p) + out * 0.42))

    for t in spec.get("texts") or []:
        g.add(label(t["text"], 26).move_to(T(pt(t["at"]))))
    return g


def build_graph(spec):
    gr = spec["graph"]
    x0, x1 = num(gr["x"][0]), num(gr["x"][1])
    y0, y1 = num(gr["y"][0]), num(gr["y"][1])
    if x1 <= x0 or y1 <= y0:
        raise ValueError("Khoảng x, y không hợp lệ")
    f = compile_expr(str(gr["expr"]))

    def step(a, b):
        raw = (b - a) / 8
        mag = 10 ** math.floor(math.log10(raw))
        return min((m * mag for m in (1, 2, 5, 10) if m * mag >= raw), default=mag)

    axes = Axes(
        x_range=[x0, x1, step(x0, x1)], y_range=[y0, y1, step(y0, y1)],
        x_length=W - 1, y_length=H - 0.6, tips=True,
        axis_config={"color": BLACK, "stroke_width": 2.4, "include_numbers": True,
                     "font_size": 22, "decimal_number_config": {"color": BLACK}},
    )
    g = VGroup(axes)
    g.add(axes.plot(lambda x: f(x), x_range=[x0, x1, (x1 - x0) / 400], color=BLACK,
                    stroke_width=STROKE, use_smoothing=False))
    for item in gr.get("points") or []:
        px, py = num(item[0]), num(item[1])
        g.add(Dot(axes.c2p(px, py), radius=0.07, color=BLACK))
        if len(item) > 2:
            g.add(label(item[2], 26).move_to(axes.c2p(px, py) + np.array([0.3, 0.3, 0])))
    g.add(label("x", 26).next_to(axes.x_axis.get_end(), ORIGIN + np.array([0.3, -0.3, 0])))
    g.add(label("y", 26).next_to(axes.y_axis.get_end(), ORIGIN + np.array([0.4, 0, 0])))
    return g


class Figure(Scene):
    def __init__(self, spec, **kw):
        super().__init__(**kw)
        self.spec = spec

    def construct(self):
        g = build_graph(self.spec) if self.spec.get("graph") else build_geometry(self.spec)
        g.move_to(ORIGIN)
        self.add(g)


def main():
    spec_path, out_path, workdir = sys.argv[1:4]
    spec = json.load(open(spec_path, encoding="utf8"))
    w, h = (spec.get("size") or [1200, 900])
    w = int(min(max(w, 300), 2400))
    h = int(min(max(h, 300), 2400))
    with tempconfig({
        "media_dir": workdir, "pixel_width": w, "pixel_height": h,
        "frame_width": 14.2, "frame_height": 14.2 * h / w,
        "background_color": WHITE, "save_last_frame": True, "write_to_movie": False,
        "disable_caching": True, "verbosity": "ERROR", "progress_bar": "none",
        "output_file": "fig",
    }):
        scene = Figure(spec)
        scene.render()
        found = sorted(__import__("pathlib").Path(workdir).rglob("*.png"))
        if not found:
            raise RuntimeError("Manim không xuất được ảnh")
        png = found[0]
        open(out_path, "wb").write(png.read_bytes())


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # thông báo ngắn cho API
        print(f"{type(e).__name__}: {e}", file=sys.stderr)
        sys.exit(1)
