"""Hiệu ứng dùng chung: viền neon, giấy ghim nhắc bài, cách biến mất, khung viền, chuyển trang."""
import wave

import numpy as np
from manim import *

INK = "#0d1726"
# loại ghim: (tiêu đề, màu giấy, biểu tượng)
PINS = {"chu_y": ("Chú ý!", "#FFB4A8", "!"), "ghi_nho": ("Ghi nhớ", "#FFE48A", "sao"),
        "phat_hien": ("Phát hiện!", "#A8EFE6", "kinh"), "meo": ("Mẹo hay", "#CBE8A0", "den"),
        "dap_so": ("Đáp số", "#F9C2DC", "tick")}


def neon(shape, color, strength=1.0):
    """Viền phát sáng: chồng vài lớp nét từ rộng mờ đến hẹp đậm, lõi trắng."""
    layers = VGroup()
    for width, opacity, tint in ((26, 0.10, color), (17, 0.18, color), (10, 0.40, color), (5, 1.0, color),
                                 (1.6, 0.9, WHITE)):
        layer = shape.copy()
        layer.set_fill(opacity=0)
        layer.set_stroke(tint, width=width * strength, opacity=opacity)
        layers.add(layer)
    return layers.set_z_index(2)


def icon(kind):
    line = dict(color=INK, stroke_width=4)
    if kind == "sao":
        return Star(5, outer_radius=0.17, color="#C97A00", fill_opacity=1, stroke_width=0)
    if kind == "kinh":
        return VGroup(Circle(0.11, **line), Line([0.08, -0.08, 0], [0.19, -0.19, 0], color=INK, stroke_width=7))
    if kind == "den":
        rays = VGroup(*[Line(ORIGIN, UP * 0.06, **line).shift(UP * 0.17).rotate(a, about_point=ORIGIN)
                        for a in (-1.1, 0, 1.1)])
        return VGroup(Circle(0.1, color=INK, fill_color="#FFC857", fill_opacity=1, stroke_width=3), rays)
    if kind == "tick":
        return VMobject(color="#1E7B3C", stroke_width=9).set_points_as_corners(
            [[-0.16, 0, 0], [-0.04, -0.13, 0], [0.18, 0.15, 0]])
    ring = Circle(0.17, color="#C0392B", fill_opacity=1, stroke_width=0)
    mark = VGroup(Line(UP * 0.09, DOWN * 0.02, color=WHITE, stroke_width=6), Dot(DOWN * 0.09, radius=0.03, color=WHITE))
    return VGroup(ring, mark)


def pin_note(kind, text, label, at, width):
    """Tờ giấy nhắc ghim nghiêng. label(chuỗi, cỡ, màu) tạo chữ."""
    heading, paper, symbol = PINS[kind]
    head = VGroup(icon(symbol), label(r"\textbf{" + heading + "}", 30, INK)).arrange(RIGHT, buff=0.14)
    parts = [head]
    text = "".join(c for c in text if c not in "\\^$&_{}~").strip()
    if text:  # quy tắc dài thì xuống dòng trong khung, chữ nhỏ hơn một chút
        size = 26 if len(text) <= 24 else 22
        cm = (width - 0.45) * 1.12 * 32 / size
        parts.append(label(r"\parbox{" + f"{cm:.1f}" + r"cm}{\centering " + text + "}", size, INK))
    body = VGroup(*parts).arrange(DOWN, buff=0.14)
    if body.width > width - 0.25:
        body.scale_to_fit_width(width - 0.25)
    sheet = RoundedRectangle(width=width, height=body.height + 0.5, corner_radius=0.08, stroke_width=0,
                             fill_color=paper, fill_opacity=1)
    shadow = sheet.copy().set_fill("#000000", 0.35).shift(np.array([0.07, -0.08, 0]))
    body.move_to(sheet.get_center() + DOWN * 0.06)
    head_pin = VGroup(Dot(radius=0.11, color="#E0483B"), Dot([-0.03, 0.03, 0], radius=0.032, color=WHITE))
    head_pin.move_to(sheet.get_top())
    note = VGroup(shadow, sheet, body, head_pin)
    return note.move_to(at).rotate(-0.05 if kind in ("chu_y", "phat_hien") else 0.04).set_z_index(6)


def pin_in(note):
    """Giấy bay vào rồi được ghim: thu từ to về đúng cỡ."""
    return FadeIn(note, scale=1.7, rate_func=rate_functions.ease_out_back)


def drop_out(mobject):
    """Rơi nhẹ rồi tan: dùng cho giấy ghim, hình minh họa."""
    return FadeOut(mobject, shift=DOWN * 0.45, scale=0.85, rate_func=rate_functions.ease_in_out_sine)


def slide_out(mobject):
    """Từng dòng trượt sang trái rồi tan: dùng khi xóa bảng."""
    return LaggedStart(*[FadeOut(m, shift=LEFT * 0.35, rate_func=rate_functions.ease_in_sine) for m in mobject],
                       lag_ratio=0.12)


def flicker(t):
    """Nhịp bật đèn neon: chớp vài cái rồi sáng hẳn."""
    if t <= 0:
        return 0.0
    return 1.0 if t >= 0.7 or int(t * 10) % 2 == 0 else 0.15


# ------------------------------------------------------------ khung viền, màn chuyển trang
GOLD_LINE, TEAL_LINE, CORAL_BAND, NIGHT = "#FFC857", "#4ECDC4", "#FF7F6B", "#101d33"


def upper(text):
    """In hoa phần chữ, giữ nguyên công thức trong $...$."""
    return "$".join(part if k % 2 else part.upper() for k, part in enumerate(text.split("$")))


def border():
    """Viền mảnh hai lớp, bốn góc có nẹp và hạt kim cương."""
    outer = RoundedRectangle(width=14.02, height=7.82, corner_radius=0.18, stroke_color=GOLD_LINE, stroke_width=1.6,
                             stroke_opacity=0.75)
    inner = RoundedRectangle(width=13.88, height=7.68, corner_radius=0.13, stroke_color=TEAL_LINE, stroke_width=0.8,
                             stroke_opacity=0.5)
    corners = VGroup()
    for sx, sy in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
        at = np.array([sx * 7.01, sy * 3.91, 0])
        bracket = VMobject(color=GOLD_LINE, stroke_width=5).set_points_as_corners(
            [at + LEFT * sx * 0.55, at, at + DOWN * sy * 0.42])
        gem = Square(0.11, fill_color=GOLD_LINE, fill_opacity=1, stroke_width=0).rotate(PI / 4).move_to(at)
        corners.add(VGroup(bracket, gem))
    return VGroup(outer, inner, corners).set_z_index(40)


def ornament(half=2.6):
    """Đường trang trí dưới tiêu đề: hai nét mảnh và hạt kim cương ở giữa."""
    gem = Square(0.13, fill_color=GOLD_LINE, fill_opacity=1, stroke_width=0).rotate(PI / 4)
    wings = VGroup(*[Line(RIGHT * s * 0.22, RIGHT * s * half, color=TEAL_LINE, stroke_width=1.6) for s in (-1, 1)])
    dots = VGroup(*[Dot(RIGHT * s * (half + 0.1), radius=0.03, color=GOLD_LINE) for s in (-1, 1)])
    return VGroup(wings, gem, dots)


def band(color):
    """Một dải nghiêng đủ phủ kín màn hình."""
    w, h, s = 17.0, 4.6, 1.4
    return Polygon([-w / 2 - s / 2, -h, 0], [w / 2 - s / 2, -h, 0], [w / 2 + s / 2, h, 0], [-w / 2 + s / 2, h, 0],
                   fill_color=color, fill_opacity=1, stroke_width=0)


def curtain(name):
    """Ba dải màu của màn chuyển trang; dải cuối mang tên phần mới."""
    bands = [band(CORAL_BAND).set_z_index(30), band(TEAL_LINE).set_z_index(31), band(NIGHT).set_z_index(32)]
    deco = VGroup(ornament(2.4).shift(UP * 0.8), ornament(2.4).shift(DOWN * 0.8))
    cover = VGroup(bands[2], VGroup(name, deco).set_z_index(33))
    return [bands[0], bands[1], cover]


def whoosh(path, dur=0.85, volume=0.45):
    """Tiếng lật trang: tiếng gió tự tổng hợp, to dần rồi lịm."""
    n = int(44100 * dur)
    noise = np.random.default_rng(7).uniform(-1, 1, n)
    soft = np.convolve(noise, np.ones(24) / 24, mode="same")
    mix = np.linspace(0, 1, n)
    sound = (soft * (1 - mix) + (noise - soft) * 0.35 * mix + soft * mix) * np.sin(np.pi * mix) ** 2
    return write_wav(path, sound / np.abs(sound).max() * volume)


def chime(path, volume=0.18):
    """Hai nốt chuông báo sang trang mới."""
    t = np.linspace(0, 0.75, int(44100 * 0.75), endpoint=False)
    sound = np.zeros_like(t)
    for start, freq in ((0.0, 880.0), (0.14, 1318.5)):
        late = np.clip(t - start, 0, None)
        sound += np.sin(2 * np.pi * freq * late) * np.exp(-6 * late) * (t >= start)
    return write_wav(path, sound / np.abs(sound).max() * volume)


def sparkle(path, volume=0.12):
    """Chuỗi nốt nhỏ lấp lánh đi lên, êm tai, báo kết quả đúng."""
    dur = 1.1
    t = np.linspace(0, dur, int(44100 * dur), endpoint=False)
    sound = np.zeros_like(t)
    for start, freq in ((0.0, 1046.5), (0.09, 1318.5), (0.18, 1568.0), (0.29, 2093.0)):
        late = np.clip(t - start, 0, None)
        sound += (np.sin(2 * np.pi * freq * late) + 0.3 * np.sin(4 * np.pi * freq * late)) * np.exp(-5.5 * late) * (t >= start)
    return write_wav(path, sound / np.abs(sound).max() * volume)


def flower(color, radius=0.12):
    """Bông hoa nhỏ năm cánh, nhụy vàng."""
    petals = VGroup(*[Circle(radius * 0.55, stroke_width=0, fill_color=color, fill_opacity=1)
                      .move_to(radius * 0.62 * np.array([np.cos(a), np.sin(a), 0]))
                      for a in np.arange(5) * TAU / 5 + PI / 2])
    return VGroup(petals, Dot(radius=radius * 0.3, color="#FFD54A")).set_z_index(8)


def write_wav(path, data):
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(44100)
        w.writeframes((data * 32767).astype(np.int16).tobytes())
    return path
