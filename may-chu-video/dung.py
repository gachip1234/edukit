"""Bước 3: bộ dựng cố định (Manim). AI chỉ cung cấp dữ liệu trong script.json, không chạy mã do AI viết.
Chạy: JOB=thu_muc_ra manim -qh dung.py Video"""
import json
import os
import re
import sys
import wave
from pathlib import Path

import numpy as np
from manim import *

sys.path.insert(0, str(Path(__file__).parent))
from hieu_ung import (PINS, border, chime, curtain, drop_out, flicker, flower, neon, ornament, pin_in,  # noqa: E402
                      pin_note, slide_out, sparkle, upper, whoosh)
from common import draw_sequence, read_options, show_plan, cue_time  # noqa: E402
from minh_hoa import Visuals  # noqa: E402

JOB = os.environ["JOB"]
SCRIPT = json.load(open(f"{JOB}/script.json", encoding="utf-8"))
AUDIO = json.load(open(f"{JOB}/audio.json"))

# chỉ đổi cảnh khi sang câu mới: các cảnh liên tiếp của cùng một câu dùng chung tiêu đề (part) của cảnh đầu câu,
# dù kịch bản có ghi lệch (ví dụ "Câu a" rồi "Câu a - tính BC")
_prev_q = _prev_part = None
for _sc in SCRIPT["scenes"]:
    _q = _sc.get("question") or ""
    if _q and _q == _prev_q and _prev_part:
        _sc["part"] = _prev_part
    _prev_q, _prev_part = _q, _sc["part"]

config.background_color = "#0d1726"
GOLD_K, CORAL, TEAL, SKY, MUTED, PAPER = "#FFC857", "#FF7F6B", "#4ECDC4", "#6FA8FF", "#8A97AD", "#13233a"
PAD = 0.45
MARK = 2.5  # nét mảnh cho ký hiệu: vạch bằng nhau, cung góc, góc vuông
GROUP_COLORS = ("#FFD166", "#FF8FB1", "#6EE7B7")
TPL = TexTemplate()
TPL.add_to_preamble(r"\usepackage[T5]{fontenc}\usepackage[utf8]{inputenc}\usepackage{amsmath,amssymb}")

# các lệnh LaTeX đọc/ghi file hoặc chạy chương trình: không cho phép trong dữ liệu do AI/người dùng tạo
BANNED = ("\\input", "\\include", "\\write", "\\open", "\\read", "\\usepackage", "\\catcode", "\\def", "\\csname",
          "\\let", "\\loop", "\\newcommand", "^^")

HAS_FIG = bool(SCRIPT["figure"]["points"])
SPLIT = HAS_FIG or any((SCRIPT.get("visuals") or {}).values())  # có hình bên trái thì chữ ở nửa phải
MASCOT = read_options(JOB).get("mascot") or "cu"
STICKERS = Path(__file__).parent / "assets" / "stickers" / ("" if MASCOT == "cu" else MASCOT)
if not (STICKERS / "chao.png").exists():  # linh thú chưa có bộ ảnh thì dùng cú
    print(f"CẢNH BÁO: thiếu ảnh linh thú '{MASCOT}', dùng cú.", file=sys.stderr, flush=True)
    MASCOT = "cu"
    STICKERS = Path(__file__).parent / "assets" / "stickers"
SUB_PART = re.compile(r"\s*(Câu|Bài|Ý)\b", re.I)  # tiêu đề câu/ý nhỏ: đổi nhẹ, không lật trang
OWL_AT = np.array([-5.6, -2.95, 0])
FACING = {"cu": -1, "meo": -1, "cao": -1, "gau": 1, "tho": -1}  # ảnh gốc của từng linh thú nhìn về bên nào
OWL_H = 1.4  # cú nhỏ gọn, đi dạo quanh góc dưới bên trái
BUBBLE_AT = np.array([-3.6, -2.55, 0]) if SPLIT else np.array([-5.7, -1.45, 0])
PIN_AT, PIN_W = (np.array([-3.35, -2.75, 0]), 2.6) if SPLIT else (np.array([-5.6, -1.15, 0]), 2.2)
# có hình: chữ ở nửa phải; không hình: đề chiếm cả chiều ngang, bảng chừa chỗ cho cú
CARD_X, CARD_W = (0.15, 6.6) if SPLIT else (-6.7, 13.4)
BOARD_X, BOARD_W = (0.15, 6.6) if SPLIT else (-4.3, 11.0)
CARD_TOP, BOARD_BOTTOM = 2.55, -3.75


def safe(s):
    if any(b in s for b in BANNED):
        raise ValueError(f"Lệnh LaTeX bị cấm trong: {s}")
    # % và # chưa thoát sẽ làm LaTeX nuốt mất phần sau hoặc báo lỗi
    s = s.replace("°", r"\ensuremath{^\circ}")  # phông chữ không có dấu độ: để nguyên là mất
    s = re.sub(r"(?<!\\)([%#])", r"\\\1", s)
    # công thức trong dòng ($...$) mặc định ở cỡ chữ nhỏ (phân số, tổng bị co lại): ép cỡ hiển thị cho đồng đều
    return re.sub(r"(?<![\\$])\$(?!\$)([^$]*?)(?<!\\)\$", lambda m: "$\\displaystyle " + m.group(1) + "$", s)


def para(s, size, color=WHITE, width=BOARD_W):
    s = safe(s)
    cm = width * 1.12 * 32 / size  # bề rộng parbox để chữ tự xuống dòng vừa khung
    m = Tex(r"\parbox{" + f"{cm:.1f}" + r"cm}{\raggedright " + s + "}", tex_template=TPL, font_size=size, color=color)
    if m.width > width:
        m.scale_to_fit_width(width)
    return m


CHOICE_COLORS = {"A": "#6FA8FF", "B": "#4ECDC4", "C": "#FFC857", "D": "#FF7F6B"}
RIGHT_GREEN = "#5BE37D"


def split_choices(text):
    """Tách câu trắc nghiệm thành (đề, [(chữ cái, nội dung)]). Không có phương án A, B, ... liên tiếp thì trả danh sách rỗng."""
    found, want, last = [], "A", 0
    for m in re.finditer(r"(?:^|(?<=\s))([A-D])[.)]\s+", text):
        if m.group(1) == want and m.start() >= last:
            found.append(m)
            want, last = chr(ord(want) + 1), m.end()
    if len(found) < 2:
        return text, []
    options = [(m.group(1), text[m.end():(found[i + 1].start() if i + 1 < len(found) else len(text))].strip())
               for i, m in enumerate(found)]
    return text[:found[0].start()].strip(), options


def is_quiz():
    """Đề trắc nghiệm: có câu hỏi kèm phương án A, B, ..."""
    problem = SCRIPT["problem"]
    return any(split_choices(t)[1] for t in problem["given"] + [q["text"] for q in problem["questions"]])


def choice_grid(options, size, width):
    """Mỗi phương án một ô riêng có huy hiệu chữ cái; ngắn thì xếp hai cột, dài thì một cột. Trả về (nhóm, {chữ: ô})."""
    cols = 2 if max(len(c) for _, c in options) <= 26 and len(options) > 2 else 1
    gap = 0.18
    col_w = (width - gap * (cols - 1)) / cols
    pills = {}
    cells = []
    for letter, content in options:
        color = CHOICE_COLORS.get(letter, SKY)
        text = para(content, size, WHITE, col_w - 0.85)
        badge = VGroup(Circle(0.2, stroke_width=0, fill_color=color, fill_opacity=1),
                       Tex(r"\textbf{" + letter + "}", tex_template=TPL, font_size=26, color="#0d1726"))
        badge[1].move_to(badge[0])
        cells.append((letter, color, badge, text))
    rows = [cells[i:i + cols] for i in range(0, len(cells), cols)]
    layout = VGroup()
    for row in rows:
        height = max(max(t.height for _, _, _, t in row) + 0.3, 0.62)
        line = VGroup()
        for letter, color, badge, text in row:
            rect = RoundedRectangle(width=col_w, height=height, corner_radius=0.14, stroke_color=color, stroke_width=2,
                                    fill_color=color, fill_opacity=0.10)
            pill = VGroup(rect, badge.move_to(rect.get_left() + np.array([0.36, 0, 0])), text)
            text.move_to(rect.get_left() + np.array([0.7 + text.width / 2, 0, 0]))
            pills[letter] = pill
            line.add(pill)
        line.arrange(RIGHT, buff=gap)
        layout.add(line)
    layout.arrange(DOWN, buff=gap, aligned_edge=LEFT)
    return layout, pills


def card(rows):
    """Khung đề bài: rows = [(chuỗi, cỡ chữ, màu)]. Câu trắc nghiệm: đề ở trên, phương án xếp thành ô riêng bên dưới."""
    rows = [r for r in rows if r[0].strip()]  # đề đại số có thể không có câu giả thiết
    pills, items = {}, []
    for t, size, color in rows:
        stem, options = split_choices(t)
        if not options:
            items.append(para(t, size, color, CARD_W - 0.4))
            continue
        grid, found = choice_grid(options, max(size - 3, 22), CARD_W - 0.4)
        pills.update(found)
        items.append(VGroup(*([para(stem, size, color, CARD_W - 0.4)] if stem else []), grid)
                     .arrange(DOWN, aligned_edge=LEFT, buff=0.16))
    body = VGroup(*items).arrange(DOWN, aligned_edge=LEFT, buff=0.14)
    bg = RoundedRectangle(width=CARD_W, height=body.height + 0.35, corner_radius=0.16, stroke_color=SKY,
                          stroke_width=2.5, fill_color=PAPER, fill_opacity=1)
    bg.move_to([CARD_X, CARD_TOP, 0], aligned_edge=UL)
    body.move_to(bg.get_corner(UL) + np.array([0.2, -0.17, 0]), aligned_edge=UL)
    frame = VGroup(bg, body)
    frame.pills = pills
    return frame


def make_sfx(path, f0, f1, dur, vol):
    """Âm hiệu ứng tự tổng hợp (không dùng file có bản quyền)."""
    t = np.linspace(0, dur, int(44100 * dur), endpoint=False)
    data = np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f1, len(t))) / 44100) * np.exp(-4 * t / dur) * vol
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(44100)
        w.writeframes((data * 32767).astype(np.int16).tobytes())
    return path


def bubble(text):
    if not text:
        return Group()
    if any(c in text for c in "\\^"):
        raise ValueError(f"bubble không được chứa lệnh LaTeX: {text}")
    for c in "$&_{}~":
        text = text.replace(c, "")
    text = safe(text)
    label = Tex(r"\textbf{" + text + "}", tex_template=TPL, font_size=36, color="#0d1726")
    if label.width > 2.6:
        label.scale_to_fit_width(2.6)
    bg = RoundedRectangle(width=label.width + 0.5, height=label.height + 0.4, corner_radius=0.25,
                          fill_color=WHITE, fill_opacity=1, stroke_color=GOLD_K, stroke_width=5)
    group = VGroup(bg, label.move_to(bg))
    group.move_to(BUBBLE_AT, aligned_edge=LEFT).shift(LEFT * 0.8)
    return Group(group).set_z_index(5)


def confetti(center):
    colors = [GOLD_K, CORAL, TEAL, "#8BD17C", SKY, "#F78FB3"]
    anims = []
    for k in range(24):
        ang, r = TAU * k / 24, 1.1 + 0.55 * (k % 3)
        piece = (Star(5, outer_radius=0.13, stroke_width=0, fill_opacity=1) if k % 2 else Square(0.14, stroke_width=0,
                 fill_opacity=1)).set_color(colors[k % len(colors)]).move_to(center)
        end = center + r * np.array([np.cos(ang), np.sin(ang), 0])
        anims.append(Succession(piece.animate(run_time=0.55, rate_func=rate_functions.ease_out_cubic)
                                .move_to(end).rotate(PI), FadeOut(piece, shift=DOWN * 0.3, run_time=0.35)))
    return anims


class Video(Scene):
    def construct(self):
        self.build_figure()
        self.pop = make_sfx(f"{JOB}/pop.wav", 380, 900, 0.12, 0.25)
        self.ding = make_sfx(f"{JOB}/ding.wav", 1320, 1320, 0.7, 0.2)
        self.whoosh = whoosh(f"{JOB}/whoosh.wav")
        self.chime = chime(f"{JOB}/chime.wav")
        self.sparkle = sparkle(f"{JOB}/sparkle.wav")
        self.owl, self.pose, self.talk = None, None, Group()
        frame_lines = border()
        given = SCRIPT["problem"]["given"]
        questions = SCRIPT["problem"]["questions"]
        asked = [q["text"] if len(questions) == 1 or re.match(r"\s*(?:Câu|Bài)\s*\d", q["text"], re.I)
                 else f"{q['label']}) {q['text']}" for q in questions]
        items = given + asked
        choice_quiz = is_quiz()  # đề trắc nghiệm: mỗi câu tự có đủ phương án, bỏ dòng giả thiết gộp
        visuals = Visuals(SCRIPT, JOB, lambda t, size, color: Tex(safe(t), tex_template=TPL, font_size=size, color=color))
        stage, stage_key, chips, chip_of = Group(), None, [], {}
        note, underline = None, None
        marks, dimmed, mark_key = VGroup(), [], ()

        title_tex = r"\textbf{" + upper(safe(SCRIPT["title"])).replace("·", r"$\cdot$") + "}"
        title = Tex(title_tex, tex_template=TPL, font_size=38, color=GOLD_K).to_edge(UP, buff=0.3)
        if title.width > 9:
            title.scale_to_fit_width(9)
        under_title = ornament().move_to([0, 3.08, 0])
        divider = Line([-0.1, 2.9, 0], [-0.1, -3.75, 0], color=MUTED, stroke_width=1.5)
        intro = Tex(title_tex, tex_template=TPL, font_size=76, color=GOLD_K).shift(UP * 0.6)
        if intro.width > 12:
            intro.scale_to_fit_width(12)

        header, part, frame, frame_key, last_q = None, None, None, None, None
        board, cursor, shown, read, timeline, started = VGroup(), 0.0, set(), [], [], False
        plan = show_plan(SCRIPT["scenes"], getattr(self, "objs", {}))
        for i, (sc, au) in enumerate(zip(SCRIPT["scenes"], AUDIO)):
            opening = i == 0 and sc["read"] < 0
            qnow = sc.get("question") or ""
            flip = bool(qnow) and qnow != last_q  # sang câu mới: lần chuyển cảnh DUY NHẤT của câu đó
            if qnow:
                last_q = qnow
            new_part = i > 0 and (sc["part"] != part or flip)

            # ---- chỉ lật trang (3 dải màu) đúng một lần khi sang câu mới; các lần đổi phần khác chỉ đổi tiêu đề nhẹ
            if new_part:
                soft = started and not flip
                part = sc["part"]
                sheets = self.cover_in(part) if flip else None
                old = [m for m in (intro, underline, header, frame, board, note) if m is not None]
                if soft:
                    gone = [m for m in (*old, *self.talk) if m is not header]
                    new_head = self.header(part)
                    self.play(FadeOut(Group(*gone, header)), run_time=0.4)
                    self.play(FadeIn(new_head, shift=RIGHT * 0.2), run_time=0.3)
                    self.remove(*old, *self.talk, header)
                    header = new_head
                elif sheets is None:  # vào trang đầu sau phần chào, chưa phải câu nào: mờ dần, không lật trang
                    self.play(FadeOut(Group(*old, *self.talk)), run_time=0.4)
                    self.remove(*old, *self.talk)
                else:
                    self.remove(*old, *self.talk)
                if len(board):
                    self.remove(*board)
                self.talk, note, frame, frame_key, board, cursor = Group(), None, None, None, VGroup(), None
                if stage_key is None and len(stage):  # tranh ở trang chào không theo sang trang sau
                    self.remove(stage, *stage)
                    stage = Group()
                if not soft:
                    if not started:
                        started = True
                        self.add(title, under_title, *([divider] if SPLIT else []))
                    header = self.header(part)
                    self.add(header)
                    if sheets is not None:
                        self.cover_out(sheets)
                    else:
                        self.wait(0.2)

            start = self.renderer.time
            self.add_sound(au["file"])
            used = 0.0

            if opening:
                underline = neon(Line(LEFT, RIGHT).set_length(intro.width).next_to(intro, DOWN, buff=0.25), TEAL, 0.8)
                self.add_sound(self.whoosh)
                self.play(Create(frame_lines), Write(intro), run_time=1.2)
                self.play(FadeIn(underline, rate_func=flicker), run_time=0.5)
                used += 1.7
            elif not started:  # kịch bản không có cảnh chào
                started = True
                part = sc["part"]
                header = self.header(part)
                self.add_sound(self.whoosh)
                self.play(Create(frame_lines), FadeIn(title, under_title, header, shift=DOWN * 0.3),
                          *([Create(divider)] if SPLIT else []), run_time=0.9)
                used += 0.9

            pin = sc.get("pin") if sc.get("pin") in PINS else None
            if note is not None and pin:
                self.play(drop_out(note), run_time=0.35)
                used += 0.35
                note = None
            # đang có giấy ghim thì không bật bong bóng thoại đè lên
            used += self.actor({**sc, "bubble": ""} if pin or note is not None else sc)
            if pin and pin != "dap_so":
                note, took = self.stick(pin, sc)
                used += took

            # ---- khung đề bài: đang đọc thì hiện dần từng câu, đang giải thì giữ giả thiết + câu đang làm
            if choice_quiz and not opening:  # trắc nghiệm: từng câu lên màn hình rồi giải ngay, xong mới sang câu sau
                if sc["read"] >= 0:
                    text = items[sc["read"]]
                    num = re.match(r"\s*(?:Câu|Bài)\s*(\d+)", text, re.I)
                    key = ("q", num.group(1) if num else str(sc["read"]))
                else:
                    current = [t for q, t in zip(questions, asked) if q["label"] == sc["question"]]
                    text, key = (current[0], ("q", sc["question"])) if current else ("", None)
                rows = [(text, 27, GOLD_K)] if text else []
                if not rows and frame:  # cảnh tổng kết: dọn câu hỏi, chừa chỗ cho bảng đáp án
                    outs = [FadeOut(frame, shift=UP * 0.3)] + ([slide_out(board)] if len(board) else [])
                    self.play(*outs, run_time=0.55)
                    used += 0.55
                    frame, frame_key, board, cursor = None, None, VGroup(), None
            elif sc["read"] >= 0:
                read.append(sc["read"])
                key = ("read", len(read))
                rows = [(items[j], 32 if len(" ".join(items)) < 320 else 27,
                         GOLD_K if j == sc["read"] else WHITE) for j in read]
            elif not opening:
                current = [t for q, t in zip(questions, asked) if q["label"] == sc["question"]]
                key = ("solve", sc["question"])
                rows = [(" ".join(given), 24, WHITE)] + [(t, 27, GOLD_K) for t in current or asked]
                if visuals or choice_quiz:  # số liệu đã nằm trên thẻ bên trái; câu trắc nghiệm đã có đủ đề
                    rows = rows[1:]
            else:
                key, rows = None, []
            if rows and key != frame_key:
                new_frame = card(rows)
                if new_frame.height > 3.3 and key[0] == "solve" and len(rows) > 1 and given and not visuals:  # đề dài: chỉ giữ câu hỏi
                    new_frame = card(rows[1:])
                reading = frame and key[0] == frame_key[0] == "read" and len(new_frame[1]) > len(frame[1])
                outs = []
                if len(board):
                    outs.append(slide_out(board))
                    board, cursor = VGroup(), None
                if reading:  # khung nở thêm, câu cũ giữ nguyên, chỉ câu mới trượt vào
                    old = len(frame[1])
                    self.play(*outs, ReplacementTransform(frame[0], new_frame[0]),
                              *[ReplacementTransform(a, b) for a, b in zip(frame[1], new_frame[1][:old])],
                              *[FadeIn(m, shift=UP * 0.2) for m in new_frame[1][old:]], run_time=0.55)
                    self.remove(new_frame[0], *new_frame[1])
                    self.add(new_frame)
                else:
                    if frame:
                        outs.append(FadeOut(frame, shift=UP * 0.3))
                    self.play(*outs, FadeIn(new_frame, shift=UP * 0.3), run_time=0.55)
                used += 0.55
                frame, frame_key, cursor = new_frame, key, None
            top = (frame[0].get_bottom()[1] if frame else CARD_TOP) - 0.28
            if cursor is None:
                cursor = top

            # ---- hình minh họa thực tế
            want = tuple(sc.get("view") or [])
            if want and want != stage_key:
                new_stage = visuals.view(want)
                if len(new_stage):
                    if opening:
                        self.play(VGroup(intro, underline).animate.shift(UP * 1.7), run_time=0.4)
                        self.remove(intro, underline)
                        self.add(intro, underline)
                        new_stage.scale(1.15).move_to(DOWN * 0.45)
                        used += 0.4
                    if len(stage):
                        self.play(drop_out(stage), *([FadeOut(marks)] if len(marks) else []), run_time=0.45)
                        used += 0.45
                        marks, dimmed, mark_key = VGroup(), [], ()
                    self.add_sound(self.pop)
                    used += visuals.enter(self, new_stage)
                    stage, stage_key = new_stage, None if opening else want  # cảnh sau đưa tranh về chỗ
                    if visuals.pouring(want):
                        used += visuals.pour(self)
            for fid in sc.get("facts") or []:
                if fid in visuals.facts and fid not in chips and len(chips) < 6:
                    chip = visuals.chip(fid, len(chips))
                    chips.append(fid)
                    chip_of[fid] = chip
                    self.add_sound(self.pop)
                    self.play(FadeIn(chip, shift=UP * 0.25), run_time=0.4)
                    used += 0.4
            # hình hoặc số liệu đang được nhắc tới: sáng lên, phóng nhẹ rồi trả lại
            targets = []
            for fid in sc.get("focus") or []:
                target = chip_of.get(fid) or (stage if len(stage) and fid in (want or stage_key or ()) else None)
                if target is not None and all(target is not t for t in targets):
                    targets.append(target)
            if targets:
                self.add_sound(self.pop)
                self.play(*[Indicate(t, scale_factor=1.1, color=GOLD_K, run_time=1.8) for t in targets[:2]], run_time=1.8)
                used += 1.8

            # cột, điểm, phần quạt đang nói đến: viền neon sáng suốt đoạn, phần khác mờ đi
            want_marks = tuple(sc.get("bars") or []) if stage_key and "chart" in stage_key else ()
            if want_marks != mark_key:
                frames, others = visuals.focus(want_marks) if want_marks else (VGroup(), [])
                anims = [m.animate.set_opacity(1) for m in dimmed if m not in others]
                anims += [m.animate.set_opacity(0.25) for m in others]
                if len(marks):
                    anims.append(FadeOut(marks))
                if anims:
                    self.play(*anims, run_time=0.4)
                    used += 0.4
                if len(frames):
                    self.add_sound(self.ding)
                    self.play(FadeIn(frames, rate_func=flicker), run_time=0.7)
                    used += 0.7
                marks, dimmed, mark_key = frames, others, want_marks

            # ---- vẽ hình theo đúng trình tự
            # chờ giọng đọc nhắc tới rồi mới vẽ
            order = lambda: [(t, k, o) for t, _, k, o in draw_sequence(
                self.objs, [o for o in plan[i] if o not in shown], sc["say"], au["dur"], sc.get("cues") or [])]
            new = order()
            if choice_quiz and HAS_FIG:
                gone = not rows and not opening  # cảnh tổng kết: dọn hình câu cuối
                if (sc.get("question") and sc["question"] != self.group) or (gone and self.group is not None):
                    used += self.clear_figure()  # hình câu sau thay hình câu trước, không vẽ đè
                    shown.clear()
                    self.use_group(sc["question"] if sc.get("question") else None)
                    new = order()
            for at, _, oid in new:
                wait = start + at - self.renderer.time
                if wait > 0.04:
                    self.wait(wait)
                shown.add(oid)
                before = {id(m) for m in self.mobjects}
                self.draw(oid, 1.0 if self.objs[oid]["type"] == "polygon" else 0.6)
                self.fig_mobs += [m for m in self.mobjects if id(m) not in before]

            # hình lóe neon đúng lúc giọng đọc nhắc tới (ước theo vị trí cụm chữ trong lời đọc)
            glows = VGroup()
            for k, cue in enumerate(sc.get("cues") or []):
                lit = [o for o in cue["ids"] if o in shown]
                if not lit:
                    continue
                t = cue_time(sc["say"], cue["say"], au["dur"])
                t = au["dur"] * (k + 1) / (len(sc["cues"]) + 2) if t is None else t  # lời đã sửa: chia đều
                key = pin in ("phat_hien", "ghi_nho", "dap_so") or sc["sticker"] == "tuyet_voi"
                glows.add(self.flash(lit, max(start + t, self.renderer.time + 0.05), hold=key))
            if not sc.get("cues") and sc["highlight"]:  # kịch bản cũ chưa có cues: sáng cả đoạn như trước
                old = VGroup(*[self.glow(o) for o in sc["highlight"] if o in shown])
                if len(old):
                    self.play(FadeIn(old, rate_func=flicker), run_time=0.6)
                    used += 0.6
                    glows.add(*old)

            for line in sc["board"]:
                # "a || b || c": MỘT dòng biến đổi tại chỗ từ a sang b rồi c; dòng xong thì giữ lại, dòng kế tiếp xuống hàng dưới
                # bỏ bước đã có trên bảng (mô hình hay chép lại dòng trước): mỗi biểu thức chỉ hiện một lần
                if not hasattr(board, "seen"):
                    board.seen = set()
                parts = []
                for piece in (p.strip() for p in line.split("||")):
                    key_ = re.sub(r"\\(left|right|,|;|!|quad)|[\s$]", "", piece).lstrip("=")
                    if piece and key_ not in board.seen:
                        board.seen.add(key_)
                        parts.append(piece)
                if not parts:
                    continue
                stages = [para(piece, 32) for piece in parts]
                m = stages[0]
                tall = max(s_.height for s_ in stages)
                if cursor - tall < BOARD_BOTTOM and len(board):
                    if is_quiz():
                        self.play(slide_out(board), run_time=0.45)
                        used += 0.45
                        board, cursor = VGroup(), top
                    else:  # tự luận: viết liền từ trên xuống như vở, hết chỗ thì đẩy các dòng cũ lên, dòng trên cùng trôi mất
                        lift = BOARD_BOTTOM - (cursor - tall)
                        gone = [x for x in board if x.get_top()[1] + lift > top + 0.05]
                        keep = [x for x in board if x not in gone]
                        anims = [FadeOut(x, shift=UP * lift) for x in gone]
                        if keep:
                            anims.append(VGroup(*keep).animate.shift(UP * lift))
                        self.play(*anims, run_time=0.5)
                        board.remove(*gone)
                        used += 0.5
                        cursor = cursor + lift if len(board) else top
                m.move_to([BOARD_X, cursor, 0], aligned_edge=UL)
                cursor -= tall + 0.28
                board.add(m)
                self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.8)
                used += 0.8
                if self.renderer.time - start < au["dur"] - 1.0:  # mỗi bước giải được nhấn mạnh: sáng chữ, phóng nhẹ rồi trả lại
                    self.play(Indicate(m, scale_factor=1.1, color=GOLD_K, run_time=1.4), run_time=1.4)
                    used += 1.4
                for k, nxt in enumerate(stages[1:], 1):  # các bước tiếp theo của dòng, rải đều theo lời giảng
                    at = start + au["dur"] * (0.3 + 0.55 * k / len(stages))
                    if at - self.renderer.time > 0.04:
                        self.wait(at - self.renderer.time)
                    nxt.move_to(m.get_corner(UL), aligned_edge=UL)  # biến đổi ngay trên dòng đó
                    self.add_sound(self.pop)
                    self.play(ReplacementTransform(m, nxt), run_time=0.8)
                    board.remove(m)
                    board.add(nxt)
                    m = nxt
                    used += 0.8
                    if self.renderer.time - start < au["dur"] - 0.8:
                        self.play(Indicate(m, scale_factor=1.1, color=GOLD_K, run_time=1.4), run_time=1.4)
                        used += 1.4

            if sc["sticker"] == "tuyet_voi" and sc["board"]:  # đóng khung neon cho kết quả
                box = neon(SurroundingRectangle(board[-1], buff=0.12, corner_radius=0.1), GOLD_K, 0.7)
                self.play(FadeIn(box, rate_func=flicker), run_time=0.7)
                board.add(box)
                used += 0.7

            celebrated = False
            answer = (sc.get("answer") or "").strip().upper()[:1]
            if answer and frame is not None and answer in getattr(frame, "pills", {}):
                said = cue_time(sc["say"], "chọn", au["dur"])
                wait = start + (au["dur"] * 0.6 if said is None else said + 0.35) - self.renderer.time
                if wait > 0.04:
                    self.wait(wait)
                used += self.reveal(frame, answer)
                celebrated = True

            if pin == "dap_so":  # đáp số chỉ được ghim sau khi bảng đã tính ra
                note, took = self.stick(pin, sc)
                used += took
                if not celebrated:
                    used += self.bloom()
                    celebrated = True
            if sc["sticker"] == "tuyet_voi" and sc["board"] and not celebrated:
                used += self.bloom()

            self.wait(max(au["dur"] + PAD - (self.renderer.time - start), 0.1))
            if len(glows):
                self.remove(*glows)
            timeline.append([start, start + au["dur"], sc["subtitle"]])
        self.wait(0.6)
        for m in self.mobjects:
            m.clear_updaters()
        self.play(*[FadeOut(m) for m in self.mobjects], run_time=0.9)
        json.dump(timeline, open(f"{JOB}/timeline.json", "w", encoding="utf-8"), ensure_ascii=False)

    def reveal(self, frame, letter):
        """Phương án đúng nổi bật: viền neon xanh, dấu tick, các phương án khác mờ đi, rồi hoa bay lên."""
        pill = frame.pills[letter]
        tick = VMobject(color=RIGHT_GREEN, stroke_width=7).set_points_as_corners(
            [[-0.13, 0, 0], [-0.03, -0.11, 0], [0.15, 0.12, 0]]).move_to(pill[0].get_right() + LEFT * 0.4)
        glow = neon(pill[0].copy(), RIGHT_GREEN, 0.8)
        others = [p for k, p in frame.pills.items() if k != letter]
        self.add_sound(self.ding)
        pill[0].set_fill(RIGHT_GREEN, 0.28).set_stroke(RIGHT_GREEN, 3)
        self.play(FadeIn(glow, rate_func=flicker), Create(tick), *[p.animate.set_opacity(0.3) for p in others],
                  run_time=0.7)
        self.remove(glow, tick)  # đưa vào khung để khung đổi trang thì cùng biến mất
        frame.add(glow, tick)
        return 0.7 + self.bloom()

    def edge_light(self):
        """Vệt sáng chạy một vòng quanh viền khung."""
        ring = RoundedRectangle(width=13.95, height=7.75, corner_radius=0.16)
        return neon(ring, "#BFF5FF", 0.9).set_z_index(41)

    def bloom(self):
        """Hoa nhỏ xíu bay lên từ đáy bảng, kèm tiếng lấp lánh nhẹ."""
        rng = np.random.default_rng(len(self.mobjects) + 7)
        colors = ["#FF8FB1", "#FFD166", "#6EE7B7", "#9AD1FF", "#FFFFFF", "#F4A6E8"]
        x0, x1 = BOARD_X + 0.3, BOARD_X + BOARD_W - 0.3
        anims = []
        for k in range(18):
            f = flower(colors[k % len(colors)], float(rng.uniform(0.09, 0.16)))
            f.move_to([rng.uniform(x0, x1), BOARD_BOTTOM + rng.uniform(0, 0.5), 0])
            rise = rng.uniform(2.8, 4.4)
            anims.append(Succession(FadeIn(f, scale=0.3, run_time=0.2),
                                    f.animate(run_time=1.3, rate_func=rate_functions.ease_out_sine)
                                    .shift(np.array([rng.uniform(-0.5, 0.5), rise, 0])).rotate(float(rng.uniform(-2, 2))),
                                    FadeOut(f, shift=UP * 0.2, run_time=0.4)))
        self.add_sound(self.sparkle)
        self.play(LaggedStart(*anims, lag_ratio=0.05), ShowPassingFlash(self.edge_light(), time_width=0.22,
                                                                        run_time=2.1), run_time=2.1)
        return 2.1

    def header(self, name):
        if not is_quiz():  # tự luận: không chèn tiêu đề phần, chỉ có nội dung giải
            return Dot([-6.7, 3.55, 0], radius=0.01).set_opacity(0)
        tex = Tex(r"\textbf{" + upper(safe(name)) + "}", tex_template=TPL, font_size=30, color=TEAL)
        return tex.move_to([-6.7, 3.55, 0], aligned_edge=UL)

    def cover_in(self, name):
        """Ba dải màu quét vào che kín trang cũ, hiện tên phần mới."""
        label = (Tex(r"\textbf{" + upper(safe(name)) + "}", tex_template=TPL, font_size=64, color=GOLD_K)
                 if is_quiz() else VGroup())  # tự luận: màn chuyển trang không ghi tên phần
        sheets = curtain(label)
        for sheet in sheets:
            sheet.shift(RIGHT * 17)
        self.add_sound(self.whoosh)
        self.play(LaggedStart(*[s.animate.shift(LEFT * 17) for s in sheets], lag_ratio=0.18), run_time=0.75,
                  rate_func=rate_functions.ease_in_out_sine)
        self.add_sound(self.chime)
        self.wait(0.6)
        return sheets

    def cover_out(self, sheets):
        """Kéo màn đi để lộ trang mới, nghỉ một nhịp rồi mới giảng."""
        self.add_sound(self.whoosh)
        self.play(LaggedStart(*[s.animate.shift(LEFT * 17) for s in reversed(sheets)], lag_ratio=0.18),
                  run_time=0.75, rate_func=rate_functions.ease_in_out_sine)
        self.remove(*sheets)
        self.wait(0.35)

    def stick(self, kind, sc):
        """Ghim giấy nhắc. Trả về (tờ giấy, số giây đã dùng)."""
        note = pin_note(kind, sc.get("pin_text", ""), lambda t, size, color: Tex(
            safe(t), tex_template=TPL, font_size=size, color=color), PIN_AT, PIN_W)
        self.add_sound(self.pop)
        self.play(pin_in(note), run_time=0.55)
        if kind in ("ghi_nho", "chu_y", "meo", "phat_hien"):  # quy tắc cần nhớ: giấy rung lắc và sáng lên gây chú ý
            self.play(Wiggle(note, scale_value=1.12, rotation_angle=0.05 * TAU, n_wiggles=5, run_time=1.3),
                      Indicate(note, scale_factor=1.0, color="#FFFFFF", run_time=1.3), run_time=1.3)
            return note, 1.85
        return note, 0.55

    # ---------------------------------------------------------- cú thầy giáo
    def actor(self, sc):
        anims = [FadeOut(self.talk, scale=0.6, shift=UP * 0.3)] if len(self.talk) else []
        self.talk = bubble(sc.get("bubble", ""))
        if sc["sticker"] != self.pose:
            self.pose = sc["sticker"]
            if self.owl:
                self.owl.clear_updaters()
                anims.append(FadeOut(self.owl, scale=0.6))
            self.owl = ImageMobject(str(STICKERS / f"{self.pose}.png")).scale_to_fit_height(OWL_H).move_to(OWL_AT)
            anims.append(FadeIn(self.owl, scale=0.3, rate_func=rate_functions.ease_out_back))
        if len(self.talk):
            anims.append(FadeIn(self.talk, scale=0.3, rate_func=rate_functions.ease_out_back))
        used = 0.0
        if anims:
            self.add_sound(self.pop)
            self.play(*anims, run_time=0.45)
            used += 0.45
        if not self.owl.updaters:
            self.bob(self.owl)
        if self.pose in ("tuyet_voi", "tam_biet"):
            self.add_sound(self.ding)
            self.play(*confetti(OWL_AT + UP * 0.3 + RIGHT * 0.4), run_time=0.9)
            used += 0.9
        return used

    def bob(self, owl):
        """Cú nhún nhảy nhẹ cho sinh động."""
        t = [0.0]
        last = [OWL_AT[0], FACING.get(MASCOT, 1)]  # hướng ảnh gốc đang nhìn (1 = sang phải, -1 = sang trái)

        def move(m, dt):
            t[0] += dt
            # đi qua lại nhẹ nhàng, nhún chân từng bước và thỉnh thoảng nhảy lên
            x = 0.5 * np.sin(0.75 * t[0])
            y = 0.06 * abs(np.sin(5 * t[0])) + 0.1 * max(np.sin(0.9 * t[0] + 1.0), 0) ** 6 + 0.12 * np.sin(0.4 * t[0])
            m.move_to(OWL_AT + np.array([x, y, 0]))
            heading = 1 if np.cos(0.75 * t[0]) >= 0 else -1  # đi sang phải hay sang trái
            if heading != last[1]:  # đổi hướng thì quay đầu theo
                m.flip(UP)
                last[1] = heading

        owl.add_updater(move)

    # ---------------------------------------------------------- hình vẽ
    def build_figure(self):
        fig = SCRIPT["figure"]
        self.objs = {o["id"]: o for o in fig["objects"]}
        self.labelled = set()
        self.active, self.fig_mobs, self.group, self.groups = set(self.objs), [], None, {}
        if not fig["points"]:
            return
        raw = {p["name"]: np.array([p["x"], p["y"], 0.0]) for p in fig["points"]}
        arr = np.array(list(raw.values()))
        lo, hi = arr.min(axis=0), arr.max(axis=0)
        size = np.maximum(hi - lo, 1e-6)
        k = min(5.0 / size[0], 3.75 / size[1])
        center = np.array([-3.45, 0.6, 0])
        self.pts = {n: (p - (lo + hi) / 2) * k + center for n, p in raw.items()}
        self.centroid = sum(self.pts.values()) / len(self.pts)
        self.whole = (self.pts, self.centroid, set(self.objs))
        self.fig_mobs, self.group = [], None
        self.groups = {}
        if is_quiz():  # trắc nghiệm: mỗi câu một hình riêng, tự canh cỡ và vị trí cho vừa khung
            plan = show_plan(SCRIPT["scenes"], self.objs)
            members = {}
            for scene, oids in zip(SCRIPT["scenes"], plan):
                if scene.get("question") and oids:
                    members.setdefault(scene["question"], []).extend(oids)
            for key, oids in members.items():
                names = {n for o in oids for n in self.objs[o]["points"] if n in raw}
                if not names:
                    continue
                part = np.array([raw[n] for n in names])
                low, high = part.min(axis=0), part.max(axis=0)
                span = np.maximum(high - low, 1e-6)
                scale = min(5.0 / span[0], 3.75 / span[1])
                pts = {n: (raw[n] - (low + high) / 2) * scale + center for n in names}
                self.groups[key] = (pts, sum(pts.values()) / len(pts), set(oids))

    def use_group(self, key):
        """Chuyển sang hình của câu `key` (tọa độ, đối tượng riêng); không có thì dùng hình chung."""
        self.group = key
        self.pts, self.centroid, self.active = self.groups.get(key, self.whole)

    def live(self):
        return [o for i, o in self.objs.items() if i in self.active]

    def clear_figure(self):
        """Xóa hình câu trước (cả tên điểm, số đo) trước khi vẽ hình câu sau, tránh vẽ đè."""
        alive = [m for m in self.fig_mobs if m in self.mobjects]
        if alive:
            self.play(*[FadeOut(m) for m in alive], run_time=0.5)
            self.remove(*alive)
        self.fig_mobs = []
        self.labelled.clear()
        return 0.5 if alive else 0.0

    def shape(self, o, color, width):
        p = [self.pts[n] for n in o["points"]]
        if o["type"] == "point":
            return Circle(0.2, color=color, stroke_width=width).move_to(p[0])
        if o["type"] == "segment":
            if o.get("dashed"):
                return DashedLine(p[0], p[1], color=color, stroke_width=width, dash_length=0.14)
            return Line(p[0], p[1], color=color, stroke_width=width)
        if o["type"] == "polygon":
            return Polygon(*p, stroke_color="#9FC9FF", stroke_width=3, stroke_opacity=0.7, fill_color=TEAL, fill_opacity=0.16)
        if o["type"] == "length":
            return Line(p[0], p[1], color=color, stroke_width=width)
        if o["type"] == "angle":  # 1, 2, 3 cung: các góc cùng số cung là bằng nhau
            v, a, b = p[1], p[0] - p[1], p[2] - p[1]
            first = np.arctan2(a[1], a[0])
            radius, count = self.radius(o), self.arc_count(o)
            sweep = (np.arctan2(b[1], b[0]) - first + np.pi) % (2 * np.pi) - np.pi
            return VGroup(*[Arc(radius=radius + 0.09 * k, start_angle=first, angle=sweep, color=color,
                                stroke_width=width).shift(v) for k in range(count)])
        if o["type"] == "right_angle":
            u, v = (p[0] - p[1]), (p[2] - p[1])
            u, v = 0.3 * u / np.linalg.norm(u), 0.3 * v / np.linalg.norm(v)
            return VMobject(color=color, stroke_width=width).set_points_as_corners(
                [p[1] + u, p[1] + u + v, p[1] + v])
        d = (p[1] - p[0]) / np.linalg.norm(p[1] - p[0])
        n = np.array([-d[1], d[0], 0])
        mid, count = (p[0] + p[1]) / 2, o.get("count") or 1
        return VGroup(*[
            Line(mid + d * (j - (count - 1) / 2) * 0.11 - n * 0.14,
                 mid + d * (j - (count - 1) / 2) * 0.11 + n * 0.14, color=color, stroke_width=width)
            for j in range(count)])

    def rays(self, o):
        """Hai tia của một góc (vectơ đơn vị) và độ mở của góc."""
        p = [self.pts[n] for n in o["points"]]
        a, b = ((q - p[1]) / np.linalg.norm(q - p[1]) for q in (p[0], p[2]))
        return a, b, np.arccos(np.clip(np.dot(a, b), -1, 1))

    def same_vertex(self, o):
        return [(x, self.rays(x)) for x in self.live()
                if x["type"] == "angle" and x["points"][1] == o["points"][1]]

    def arc_count(self, o):
        """Số cung. Ghi số đo cho một góc đã đánh dấu bằng góc khác thì dùng lại đúng số cung (và màu) đó."""
        if o.get("count"):
            return o["count"]
        a, b, wide = self.rays(o)
        for x, (c, d, other) in self.same_vertex(o):
            if x.get("count") and abs(other - wide) < 0.02 and np.dot(a + b, c + d) > 0 and \
                    np.linalg.norm((a + b) - (c + d)) < 0.05:
                return x["count"]
        return 1

    def radius(self, o):
        """Góc lớn chứa góc nhỏ cùng đỉnh (góc A và hai nửa do tia phân giác) thì vẽ cung ra ngoài, không đè nhau."""
        a, b, wide = self.rays(o)
        angle = lambda u, v: np.arccos(np.clip(np.dot(u, v), -1, 1))
        inside = [x for x, (c, d, other) in self.same_vertex(o) if other < wide - 0.05
                  and all(angle(a, r) + angle(r, b) < wide + 0.02 for r in (c, d))]
        return max([self.radius(x) + 0.09 * (self.arc_count(x) - 1) + 0.17 for x in inside], default=0.4)

    def draw(self, oid, total):
        """Vẽ một đối tượng: chấm điểm trước, rồi kẻ nét có đầu bút chạy theo. Trả về số giây đã dùng."""
        o = self.objs[oid]
        used, dots = 0.0, []
        for n in o["points"]:
            if n not in self.labelled:
                self.labelled.add(n)
                away = self.pts[n] - self.centroid
                length = np.linalg.norm(away)
                away = away / length if length > 0.3 else UP
                dot = Dot(self.pts[n], radius=0.065, color=GOLD_K).set_z_index(2)
                label = MathTex(n, font_size=38).move_to(self.pts[n] + away * 0.38).set_z_index(3)
                dots += [FadeIn(dot, scale=3), FadeIn(label)]
        if dots:
            self.add_sound(self.pop)
            self.play(*dots, run_time=0.35)
            used += 0.35
        if o["type"] == "point":
            return used
        rt = max(total - used, 0.3)
        if o["type"] in ("length", "angle"):
            return used + self.measure(o, rt)
        color, width = self.stroke(o)
        m = self.shape(o, color, width)
        if o["type"] == "polygon":
            m.set_z_index(-1)
            self.play(Create(m), run_time=rt)
        elif o["type"] == "segment":
            a, b = (self.pts[n] for n in o["points"])
            # đầu bút phát sáng chạy theo nét, vẽ xong cả nét lóe nhẹ một cái
            pen = VGroup(Dot(a, radius=0.2, color=CORAL, fill_opacity=0.3), Dot(a, radius=0.09, color=WHITE)).set_z_index(4)
            self.play(Create(m), MoveAlongPath(pen, Line(a, b)), run_time=rt, rate_func=smooth)
            self.remove(pen)
            spark = neon(m.copy(), GOLD_K, 0.6)
            self.play(FadeIn(spark, rate_func=there_and_back), run_time=0.3)
            self.remove(spark)
            used += 0.3
        else:
            self.play(Create(m), run_time=rt)
        return used + rt

    def stroke(self, o):
        """Nét đậm nhạt theo vai trò: cạnh của hình đậm, đoạn kẻ trong hình vừa, đường phụ (đứt) mảnh và mờ."""
        if o["type"] == "right_angle":
            return "#7CD4FF", MARK
        if o["type"] in ("ticks", "angle"):  # mỗi nhóm bằng nhau một màu
            count = self.arc_count(o) if o["type"] == "angle" else o.get("count") or 1
            return GROUP_COLORS[(count - 1) % len(GROUP_COLORS)], MARK
        if o.get("dashed"):
            return "#8FA3C4", 3
        sides = set()
        for other in self.live():
            if other["type"] == "polygon":
                p = other["points"]
                sides |= {frozenset((p[k], p[(k + 1) % len(p)])) for k in range(len(p))}
        if not sides or frozenset(o["points"][:2]) in sides:
            return WHITE, 6.5
        return "#9FD8FF", 4

    def place_angle(self, label, o, arcs):
        """Đặt số đo ngay ngoài cung, nằm gọn giữa hai cạnh. Góc hẹp thì lùi ra xa đỉnh hơn hoặc thu chữ lại."""
        a, b, wide = self.rays(o)
        v = self.pts[o["points"][1]]
        mid = a + b
        mid = mid / np.linalg.norm(mid) if np.linalg.norm(mid) > 1e-6 else UP
        half = wide / 2
        for x in self.live():  # có đường phân giác, đường cao đi giữa góc thì ghi lệch sang một bên
            if x["type"] == "segment" and o["points"][1] in x["points"][:2]:
                other = self.pts[x["points"][1 - x["points"].index(o["points"][1])]] - v
                if np.dot(other / np.linalg.norm(other), mid) > np.cos(min(0.12, half / 2)):
                    mid = rotate_vector(mid, half / 2)
                    half /= 2
                    break
        reach = min(np.linalg.norm(self.pts[n] - v) for n in (o["points"][0], o["points"][2]))
        near = self.radius(o) + 0.09 * (arcs - 1) + 0.07
        for _ in range(4):
            support = lambda u: 0.5 * (abs(u[0]) * label.width + abs(u[1]) * label.height)
            side = max(support(rotate_vector(rotate_vector(mid, s * half), PI / 2)) for s in (1, -1))
            far = max(near + support(mid), (side + 0.04) / max(np.sin(min(half, PI / 2)), 0.05))
            if far <= 0.55 * reach:
                break
            label.scale(0.88)
        label.move_to(v + mid * far)

    def measure(self, o, rt):
        """Ghi số đo độ dài hoặc góc ngay trên hình. Trả về số giây đã dùng."""
        p = [self.pts[n] for n in o["points"]]
        text = (o.get("label") or "").replace("độ", "°").replace("$", "").replace("^\\circ", "°").strip()
        color = "#7CF5D0" if o["type"] == "length" else "#FFB86B"
        if o["type"] == "angle":
            color = self.stroke(o)[0]
        label = Tex(safe(text), tex_template=TPL, font_size=26, color=color) if text else None
        extra, parts = [], []
        if o["type"] == "length":
            d = p[1] - p[0]
            n = np.array([-d[1], d[0], 0]) / np.linalg.norm(d)
            mid = (p[0] + p[1]) / 2
            if any(np.linalg.norm(q - mid) < 0.35 for q in self.pts.values()):
                mid = p[0] + d * 0.34  # giữa đoạn đã có điểm (tên điểm): ghi số đo lệch sang một bên
            if np.dot(n, mid - self.centroid) < -0.05 or (abs(np.dot(n, mid - self.centroid)) <= 0.05 and n[1] < 0):
                n = -n
            label.move_to(mid + n * (0.09 + 0.5 * (abs(n[0]) * label.width + abs(n[1]) * label.height)))
        else:
            arcs = self.shape(o, color, MARK)
            arc = arcs[0]
            v, a, b = p[1], p[0] - p[1], p[2] - p[1]
            mid = a / np.linalg.norm(a) + b / np.linalg.norm(b)
            mid = mid / np.linalg.norm(mid) if np.linalg.norm(mid) > 1e-6 else UP
            wedge = VMobject(stroke_width=0, fill_color=color, fill_opacity=0.22).set_points_as_corners(
                [v, *[arc.point_from_proportion(k / 12) for k in range(13)], v])
            if label:
                self.place_angle(label, o, len(arcs))
            extra = [Create(arcs), FadeIn(wedge.set_z_index(0))]
        if label:
            # không lót ô nền: chỉ viền mảnh quanh nét chữ cho dễ đọc khi có đường đi qua
            label.set_stroke("#0D1726", width=4, background=True)
            parts = [FadeIn(label.set_z_index(3), scale=1.3)]
        self.add_sound(self.pop)
        time = max(min(rt, 0.9), 0.5)
        self.play(*extra, *parts, run_time=time)
        return time

    def flash(self, oids, at, hold=False):
        """Nhóm hình phát sáng neon, tự bật đúng giây `at` rồi tắt dần, kèm tiếng 'ting' nhẹ."""
        group = VGroup(*[self.glow(o) for o in oids])
        layers = [(m, m.get_stroke_opacity(), m.get_fill_opacity()) for m in group.family_members_with_points()]

        def pulse(t):
            if t < 0 or (t > 2.2 and not hold):
                return 0.0
            if t < 0.5:  # chớp như đèn neon bật
                return 1.0 if int(t * 12) % 2 == 0 else 0.2
            if t < 1.7:
                return 1.0
            # ý chính (phát hiện, ghi nhớ, đáp số): giữ sáng, thở nhẹ tới hết cảnh
            return 0.75 + 0.25 * float(np.cos((t - 1.7) * 4)) if hold else 1 - (t - 1.7) / 0.5

        def update(_):
            level = pulse(self.renderer.time - at)
            for m, stroke, fill in layers:
                m.set_stroke(opacity=stroke * level)
                m.set_fill(opacity=fill * level)

        update(None)
        group.add_updater(update)
        self.add(group)
        self.add_sound(self.ding, time_offset=max(at - self.renderer.time, 0), gain=-9)
        return group

    def glow(self, oid):
        o = self.objs[oid]
        m = self.shape(o, CORAL, 8)
        if o["type"] == "polygon":
            return VGroup(m.set_fill(CORAL, 0.28), neon(m, CORAL, 0.7))
        return neon(m, CORAL, 0.8)
