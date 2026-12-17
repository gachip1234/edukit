"""Hình minh họa cho bài toán thực tế: tranh (AI vẽ), khối 3D, thẻ số liệu, biểu đồ cột.
Số liệu luôn do bộ dựng viết ra; tranh AI chỉ để gợi cảnh, không được chứa chữ số."""
import os
import re

import numpy as np
from manim import *

from common import picture_path
from hieu_ung import neon

GOLD_K, CORAL, TEAL, SKY, LIME, PINK, PAPER = "#FFC857", "#FF7F6B", "#4ECDC4", "#6FA8FF", "#8BD17C", "#F78FB3", "#13233a"
WATER = "#59C3FF"
MUTED = "#8A97AD"
COLORS = [GOLD_K, TEAL, PINK, LIME, SKY, CORAL]
# vùng bên trái, phía trên cú thầy giáo
AREA_CENTER, AREA_W, AREA_H = np.array([-3.55, 1.38, 0]), 6.4, 2.75
FACT_TOP = -0.55


def number(text, default):
    m = re.search(r"\d+(?:[.,]\d+)?", text or "")
    return float(m.group().replace(",", ".")) if m else default


def axis_scale(top):
    """Giá trị lớn nhất của trục và bước chia 'tròn' (1, 2, 5 nhân lũy thừa 10), khoảng 4 đến 5 vạch."""
    raw = top / 4
    base = 10 ** np.floor(np.log10(raw))
    tick = next(m * base for m in (1, 2, 2.5, 5, 10) if m * base >= raw)
    return float(np.ceil(top / tick) * tick), float(tick)


def wet(mobject):
    mobject.is_water = True
    return mobject


class Visuals:
    def __init__(self, script, job, tex):
        v = script.get("visuals") or {}
        self.pictures = {p["id"]: p for p in v.get("pictures") or []}
        self.solids = {s["id"]: s for s in v.get("solids") or []}
        self.facts = {f["id"]: f for f in v.get("facts") or []}
        self.chart = v.get("chart")
        self.job, self.tex = job, tex
        self.items = {}  # phần của biểu đồ theo tên, để làm nổi
        self.shown = {}

    def __bool__(self):
        return bool(self.pictures or self.solids or self.facts or self.chart)

    def label(self, text, size=26, color=WHITE):
        return self.tex(text, size, color)

    # ------------------------------------------------------------ một khung nhìn: 1 hoặc 2 hình cạnh nhau
    def view(self, ids):
        width = AREA_W / len(ids) - 0.15
        items = []
        for i in ids:
            if i == "chart" and self.chart:
                items.append(self.chart_view(width))
            elif i in self.solids:
                items.append(self.solid(self.solids[i], width))
            elif i in self.pictures and os.path.exists(path := picture_path(self.job, self.pictures[i]["prompt"])):
                m = ImageMobject(path).scale_to_fit_height(AREA_H)
                if m.width > width:
                    m.scale_to_fit_width(width)
                items.append(m)
        self.shown = dict(zip([i for i in ids if i in self.solids or i in self.pictures or i == "chart"], items))
        group = Group(*items)
        if items:
            group.arrange(RIGHT, buff=0.3).move_to(AREA_CENTER)
        return group

    def pouring(self, ids):
        return sorted(self.solids.get(i, {}).get("skin") or "" for i in ids) == ["dua", "ly"]

    def pour(self, scene):
        """Dòng nước chảy từ trái dừa sang ly. Trả về số giây đã dùng."""
        skins = {self.solids[i]["skin"]: self.shown[i] for i in self.shown if i in self.solids}
        if "dua" not in skins or "ly" not in skins:
            return 0.0
        dua, ly = skins["dua"][0], skins["ly"][0]  # phần tử 0 là thân vật, không tính tên
        a, b = dua.get_right() + UP * 0.35, ly.get_top() + DOWN * 0.15
        stream = CubicBezier(a, a + RIGHT * 0.6 + UP * 0.5, b + UP * 0.7, b).set_stroke(WATER, 9, 0.9)
        drops = VGroup(*[Dot(a, radius=0.07, color=WATER) for _ in range(5)])
        scene.play(Create(stream), LaggedStart(*[MoveAlongPath(d, stream) for d in drops], lag_ratio=0.18), run_time=1.4)
        scene.play(FadeOut(stream), FadeOut(drops), run_time=0.3)
        return 1.7

    def solid(self, s, width):
        kind, fill = s["kind"], min(max(s.get("fill") or 0, 0), 1)
        d_text, h_text, r_text = s.get("d") or "", s.get("h") or "", s.get("r") or ""
        line = dict(color=WHITE, stroke_width=3.5)
        water = dict(stroke_width=0, fill_color=WATER, fill_opacity=0.45)
        g = VGroup()

        def rim(center, rx, ry, solid_back=False):
            """Đáy elip: nửa sau nét đứt, nửa trước nét liền."""
            front = Arc(radius=1, start_angle=PI, angle=PI, **line).stretch(rx, 0, about_point=ORIGIN).stretch(ry, 1, about_point=ORIGIN).shift(center)
            back = Arc(radius=1, start_angle=0, angle=PI, **line).stretch(rx, 0, about_point=ORIGIN).stretch(ry, 1, about_point=ORIGIN).shift(center)
            return VGroup(front, back if solid_back else DashedVMobject(back, num_dashes=14))

        skin = s.get("skin") or ""
        if kind == "sphere":
            r = 1.2
            if skin == "dua":  # vỏ xanh, cùi trắng quanh lòng chứa nước, cuống dừa
                husk = Circle(r * 1.22, stroke_color="#2F6B2A", stroke_width=5, fill_color="#6CBF4B", fill_opacity=1)
                flesh = Circle(r * 1.05, stroke_width=0, fill_color="#FFF8E7", fill_opacity=1)
                hollow = Circle(r, stroke_width=0, fill_color="#6B4A2B", fill_opacity=1)
                shine = Arc(radius=r * 1.13, start_angle=PI * 0.6, angle=PI * 0.28, stroke_color="#B8EB8F", stroke_width=9)
                stem = Polygon([-0.2, r * 1.19, 0], [0.2, r * 1.19, 0], [0.09, r * 1.45, 0], [-0.03, r * 1.43, 0],
                               stroke_width=0, fill_color="#8A5A2B", fill_opacity=1)
                g.add(stem, husk, flesh, hollow, shine)
                water["fill_opacity"] = 0.75
            ball = Circle(r, **line)
            if fill:
                level = -r + 2 * r * fill
                box = Rectangle(width=3 * r, height=level + r).move_to([0, (level - r) / 2, 0])
                g.add(wet(Intersection(Circle(r), box, **water)))
            radius = Line(ORIGIN, RIGHT * r, color=GOLD_K, stroke_width=4)
            g.add(ball, rim(ORIGIN, r, r * 0.3), radius, Dot(ORIGIN, radius=0.06, color=GOLD_K))
            if r_text:
                g.add(self.label(r_text, 34, GOLD_K).set_stroke(PAPER, 8, background=True).next_to(radius, UP, buff=0.12))
        elif kind in ("cylinder", "cone"):
            d = number(d_text, 2 * number(r_text, 1))
            ratio = min(max(number(h_text, d * 1.3) / d, 0.6), 1.6)
            rx = 0.85
            h, ry = 2 * rx * ratio, rx * 0.28
            base, top = DOWN * h / 2, UP * h / 2
            if kind == "cylinder":
                if skin == "ly":  # thân thủy tinh mờ, ống hút, vệt sáng
                    g.add(Rectangle(width=2 * rx, height=h, stroke_width=0, fill_color=WHITE, fill_opacity=0.07),
                          Line(base + RIGHT * 0.05, top + RIGHT * 0.55 + UP * 0.5, color=CORAL, stroke_width=11))
                    water["fill_opacity"] = 0.6
                if fill:
                    level = base + UP * h * fill
                    g.add(wet(Rectangle(width=2 * rx, height=h * fill, **water).move_to((base + level) / 2)),
                          wet(Ellipse(width=2 * rx, height=2 * ry, **water).move_to(base)),
                          wet(Ellipse(width=2 * rx, height=2 * ry, stroke_color=WATER, stroke_width=2,
                                      fill_color=WATER, fill_opacity=0.55).move_to(level)))
                g.add(rim(base, rx, ry), rim(top, rx, ry, True),
                      Line(base + LEFT * rx, top + LEFT * rx, **line), Line(base + RIGHT * rx, top + RIGHT * rx, **line))
                if skin == "ly":
                    g.add(Line(base + LEFT * rx * 0.7 + UP * 0.2, top + LEFT * rx * 0.7 + DOWN * 0.25, color=WHITE,
                               stroke_width=7).set_opacity(0.55))
                across, side = top, RIGHT * (rx + 0.1)
            else:
                g.add(rim(base, rx, ry), Line(base + LEFT * rx, top, **line), Line(base + RIGHT * rx, top, **line),
                      DashedLine(base, top, color=GOLD_K, stroke_width=3))
                across, side = base, RIGHT * rx * 0.75
            if d_text or r_text:
                a = across + (LEFT * rx if d_text else ORIGIN)
                seg = Line(a, across + RIGHT * rx, color=GOLD_K, stroke_width=4)
                g.add(seg, Dot(across, radius=0.055, color=GOLD_K))
                text = self.label(d_text or r_text, 34, GOLD_K)
                text.next_to(across + UP * ry if kind == "cylinder" else across + DOWN * ry,
                             UP if kind == "cylinder" else DOWN, buff=0.1)
                g.add(text)
            if h_text:
                text = self.label(h_text, 34, GOLD_K)
                text.move_to(side + RIGHT * (text.width / 2 + 0.05))
                g.add(text)
        else:  # hộp chữ nhật: r = chiều dài, d = chiều rộng, h = chiều cao
            w, h, off = 1.9, 1.3, np.array([0.7, 0.45, 0])
            front = [np.array(p) for p in ([0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0])]
            back = [p + off for p in front]
            if fill:
                level = [front[0], front[1], front[1] + UP * h * fill, front[0] + UP * h * fill]
                g.add(wet(Polygon(*level, **water)))
            g.add(Polygon(*front, **line), Line(front[3], back[3], **line), Line(front[2], back[2], **line),
                  Line(front[1], back[1], **line), Line(back[3], back[2], **line), Line(back[2], back[1], **line),
                  DashedLine(front[0], back[0], **line), DashedLine(back[0], back[1], **line),
                  DashedLine(back[0], back[3], **line))
            for text, at, way in ((r_text, (front[0] + front[1]) / 2, DOWN), (d_text, (front[1] + back[1]) / 2, RIGHT),
                                  (h_text, (front[0] + front[3]) / 2, LEFT)):
                if text:
                    g.add(self.label(text, 34, GOLD_K).next_to(at, way, buff=0.12))
        g = VGroup(g)
        if s.get("name"):
            g.add(self.label(s["name"], 34, SKY).next_to(g[0], DOWN, buff=0.12))
        if g.height > AREA_H:
            g.scale_to_fit_height(AREA_H)
        if g.width > width:
            g.scale_to_fit_width(width)
        return g

    # ------------------------------------------------------------ biểu đồ: cột, đường, tròn
    def chart_view(self, width):
        c = self.chart
        kind = c.get("kind") or "cot"
        values, labels = c["values"], c["labels"]
        show = [f"{v:g}".replace(".", "{,}") for v in values]
        self.items, static, moving = {}, VGroup(), []
        if kind == "tron":
            radius, total, start = 1.25, sum(values) or 1, PI / 2
            hub = Dot(ORIGIN, radius=0.01).set_opacity(0)
            legend = VGroup()
            for i, (name, value) in enumerate(zip(labels, values)):
                angle = -TAU * value / total
                color = COLORS[i % len(COLORS)]
                sector = Sector(radius=radius, start_angle=start, angle=angle, fill_color=color, fill_opacity=0.95,
                                stroke_color=PAPER, stroke_width=3)
                # phần trăm nằm ngay trong quạt (quạt nhỏ thì đặt bên ngoài); chú giải chỉ ghi tên
                percent = 100 * value / total
                places = 0 if abs(percent - round(percent)) < 0.05 else 1
                mid = start + angle / 2
                small = percent < 8
                pct = DecimalNumber(0, num_decimal_places=places, unit=r"\%", font_size=26,
                                    color=WHITE if small else "#0d1726")
                pct.move_to((radius * (1.28 if small else 0.64)) * np.array([np.cos(mid), np.sin(mid), 0]))
                pct.set_z_index(3)
                start += angle
                row = VGroup(Square(0.2, fill_color=color, fill_opacity=1, stroke_width=0),
                             self.label(name, 24)).arrange(RIGHT, buff=0.14)
                legend.add(row)
                self.items[name] = VGroup(sector, row, pct)
                moving.append((sector, row, pct, percent))
            legend.arrange(DOWN, aligned_edge=LEFT, buff=0.14).next_to(Circle(radius), RIGHT, buff=0.45)
            static.add(hub)
            g = VGroup(static, *[self.items[n] for n in labels])
        else:
            w, h = width - 0.3, 2.0
            top, tick = axis_scale(max(values) or 1)
            for k in range(1, int(round(top / tick)) + 1):  # vạch chia và đường kẻ mờ để đọc số liệu chính xác
                y = h * k * tick / top
                static.add(Line([0, y, 0], [w, y, 0], color=MUTED, stroke_width=1, stroke_opacity=0.35))
                static.add(self.label(f"{k * tick:g}".replace(".", "{,}"), 16, MUTED).move_to([-0.3, y, 0]))
            static.add(Line([0, 0, 0], [w, 0, 0], color=WHITE, stroke_width=3))
            if kind != "duong":
                static.add(Line([0, 0, 0], [0, h + 0.1, 0], color=WHITE, stroke_width=2))
            if kind == "duong":
                static.add(Line([0, 0, 0], [0, h + 0.15, 0], color=WHITE, stroke_width=3))
            step, previous = w / len(values), None
            for i, (name, value) in enumerate(zip(labels, values)):
                x, y = step * (i + 0.5), h * value / top
                tag = self.label(name, 18)
                if tag.width > step * 0.95:
                    tag.scale_to_fit_width(step * 0.95)
                tag.move_to([x, -0.2, 0])
                static.add(tag)
                text = self.label(show[i], 22)
                if kind == "duong":
                    mark = Dot([x, y, 0], radius=0.085, color=COLORS[i % len(COLORS)]).set_z_index(1)
                    link = Line(previous, [x, y, 0], color=SKY, stroke_width=5) if previous is not None else None
                    previous = np.array([x, y, 0])
                    text.next_to(mark, UP, buff=0.1)
                    parts = [mark, text] + ([link] if link else [])
                else:
                    mark = Rectangle(width=step * 0.62, height=max(y, 0.01), stroke_width=0, fill_opacity=0.95,
                                     fill_color=COLORS[i % len(COLORS)]).move_to([x, max(y, 0.01) / 2, 0])
                    link = None
                    text.next_to(mark, UP, buff=0.07)
                    parts = [mark, text]
                self.items[name] = VGroup(*parts)
                moving.append((mark, text, link))
            g = VGroup(static, *[self.items[n] for n in labels])
        if c.get("title"):
            title = self.label(c["title"], 22, SKY).next_to(g, UP, buff=0.15)
            static.add(title)
        if g.width > width:
            g.scale_to_fit_width(width)
        if g.height > AREA_H:
            g.scale_to_fit_height(AREA_H)
        g.kind, g.static, g.moving = kind, static, moving
        return g

    def grow_chart(self, scene, g):
        """Biểu đồ hiện dần: cột mọc từ trục lên, đường kẻ từng đoạn, hình tròn nở từng phần."""
        scene.play(FadeIn(g.static), run_time=0.4)
        steps = []
        for part in g.moving:
            if g.kind == "tron":
                sector, row, pct, percent = part
                steps.append(AnimationGroup(GrowFromPoint(sector, g.static[0].get_center()),
                                            FadeIn(row, shift=LEFT * 0.25),
                                            ChangeDecimalToValue(pct, percent, introducer=True)))  # số phần trăm chạy từ 0 lên
                continue
            mark, text, link = part
            if g.kind == "cot":
                steps.append(AnimationGroup(GrowFromEdge(mark, DOWN, rate_func=rate_functions.ease_out_back),
                                            FadeIn(text, shift=UP * 0.45)))
            else:
                anims = [GrowFromCenter(mark), FadeIn(text, shift=UP * 0.2)]
                steps.append(AnimationGroup(*([Create(link)] if link else []), *anims))
        run = min(2.6, 0.55 + 0.3 * len(steps))
        scene.play(LaggedStart(*steps, lag_ratio=0.45), run_time=run)
        return 0.4 + run

    def focus(self, names):
        """Viền neon cho phần được nhắc và các phần cần làm mờ. Trả về (viền, danh sách làm mờ)."""
        names = [n for n in names if n in self.items]
        if not names:
            return VGroup(), []
        frames = VGroup()
        for name in names:
            mark = self.items[name][0]
            if isinstance(mark, Dot):
                mark = Circle(mark.width * 1.3).move_to(mark)
            frames.add(neon(mark, CORAL, 0.8))
        return frames, [self.items[n] for n in self.items if n not in names]

    # ------------------------------------------------------------ cách từng hình hiện ra
    def enter(self, scene, group):
        """Đưa các hình lên khung. Trả về số giây đã dùng."""
        charts = [m for m in group if hasattr(m, "moving")]
        others = [m for m in group if not hasattr(m, "moving")]
        used = 0.0
        if others:
            waters = [w for m in others for w in m.get_family() if getattr(w, "is_water", False)]
            for w in waters:  # giấu nước trước, đổ vào sau
                w.saved_opacity = w.get_fill_opacity()
                w.set_fill(opacity=0)
            scene.play(*[FadeIn(m, scale=0.85, rate_func=rate_functions.ease_out_back) for m in others], run_time=0.7)
            used += 0.7
            if waters:
                rising = []
                for w in waters:
                    w.set_fill(opacity=w.saved_opacity)
                    rising.append(GrowFromEdge(w, DOWN, rate_func=rate_functions.ease_in_out_sine))
                scene.play(*rising, run_time=0.9)
                used += 0.9
        for chart in charts:
            used += self.grow_chart(scene, chart)
        scene.remove(*group, *[w for m in group for w in m.get_family()])
        scene.add(group)  # gom lại thành một nhóm để lúc biến mất đi cùng nhau
        return used

    # ------------------------------------------------------------ thẻ số liệu, xếp 2 cột
    def chip(self, fact_id, index):
        color = COLORS[index % len(COLORS)]
        text = self.label(self.facts[fact_id]["text"], 26)
        if text.width > 2.95:
            text.scale_to_fit_width(2.95)
        bg = RoundedRectangle(width=3.15, height=0.44, corner_radius=0.14, stroke_color=color, stroke_width=3,
                              fill_color=PAPER, fill_opacity=1)
        group = VGroup(bg, text.move_to(bg))
        return group.move_to([-5.18 + 3.25 * (index % 2), FACT_TOP - 0.5 * (index // 2), 0])
