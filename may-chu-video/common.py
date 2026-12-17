"""Phần dùng chung: khóa Google, kiểm tra hình vẽ."""
import hashlib
import json
import math
import os
import re

import google.auth
from google.oauth2 import service_account


SCOPES = ["https://www.googleapis.com/auth/cloud-platform"]


def credentials():
    path = os.environ.get("GCP_KEY")
    if path:
        return service_account.Credentials.from_service_account_file(path, scopes=SCOPES)
    cred, project = google.auth.default(scopes=SCOPES)  # trên Cloud Run dùng tài khoản của dịch vụ
    return cred.with_quota_project(project) if not hasattr(cred, "project_id") else cred


def project_id(cred):
    return getattr(cred, "project_id", None) or os.environ.get("GOOGLE_CLOUD_PROJECT") or cred.quota_project_id


def read_options(job):
    try:
        with open(f"{job}/options.json", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


# đánh vần tên điểm, nếu không máy hay tự đổi "A B D C" thành "A B C D"
LETTERS = dict(zip("ABCDEFGHIKMNOPQRSTXY",
                   "a bê xê đê e ép gờ hát i ca mờ nờ o pê quy rờ ét tê ích i-dài".split()))


def spell(text):
    return re.sub(r"\b[A-Z](?: [A-Z])+\b",
                  lambda m: (", " if len(m.group()) > 3 else " ").join(LETTERS.get(c, c) for c in m.group().split()), text)


def _weight(text):
    return sum(1 + (1.2 if re.search(r"[,.!?;:…]$", t) else 0) for t in spell(text).split())


def said_at(say, pos, dur):
    """Giây (tính từ đầu đoạn giọng) mà máy đọc xong `say[:pos]`."""
    total = _weight(say)
    return dur * _weight(say[:pos]) / total if total else 0.0


def cue_time(say, snippet, dur):
    """Ước giây (tính từ đầu đoạn giọng) mà lời đọc tới cụm `snippet`. Chia theo số tiếng, dấu câu tính thêm một nhịp nghỉ."""
    words = snippet.split()
    found = re.search(r"\s+".join(re.escape(w) for w in words), say, re.I) if words else None
    if not found:
        return None

    return max(said_at(say, found.start(), dur) - 0.15, 0.0) if _weight(say) else None


def letters(say):
    """Tên điểm được đọc trong lời giảng: {tên: vị trí đọc xong lần đầu}."""
    seen = {}
    for m in re.finditer(r"\b[A-Z]{1,4}\b(?! ha\b)", say):
        for i, c in enumerate(m.group()):
            seen.setdefault(c, m.start() + i + 1)
    return seen


# ký hiệu chỉ vẽ khi đã đọc hết ý nói về nó ("... là trung điểm của A B và A C.")
MARK_WORDS = {"ticks": r"bằng|trung điểm|cân|đều", "right_angle": r"vuông|đường cao",
              "angle": r"góc|phân giác|độ|cân", "length": r"bằng|xăng|mét|dài"}


def draw_time(obj, say, dur, cues=()):
    """Giây bắt đầu vẽ một đối tượng: SAU khi lời đọc nhắc tới nó, không vẽ trước."""
    seen = letters(say)
    pos = max((seen[n] for n in obj["points"] if n in seen), default=None)
    word = re.search(MARK_WORDS.get(obj["type"], r"(?!)"), say, re.I)
    if word:
        pos = max(pos or 0, word.end())
        end = re.compile(r"[.!?;]|$").search(say, pos)
        pos = end.start()
    if pos is not None:
        return said_at(say, pos, dur)
    for cue in cues:  # lời không đọc tên điểm ("tam giác này"): theo cụm chữ AI đã chỉ ra
        start = cue_time(say, cue["say"], dur)
        if obj["id"] in cue["ids"] and start is not None:
            return start + said_at(say, len(cue["say"]), dur)
    return dur  # không thấy nhắc tới: vẽ khi đọc xong đoạn


def show_plan(scenes, objs):
    """Đối tượng nào hiện ở cảnh nào. Đang đọc đề mà AI cho hiện sớm (điểm F trước câu nói về F) thì
    dời tới cảnh đọc đề đầu tiên đã đọc đủ tên các điểm của nó."""
    reading = [i for i, s in enumerate(scenes) if s["read"] >= 0]
    heard, total = {}, set()
    for i in reading:
        total |= set(letters(scenes[i]["say"]))
        heard[i] = set(total)
    plan = [[] for _ in scenes]
    for i, scene in enumerate(scenes):
        for oid in scene["show"]:
            need = set(objs[oid]["points"])
            later = [j for j in reading if j >= i and need <= heard[j]]
            plan[later[0] if i in heard and later else i].append(oid)
    # ký hiệu (vạch bằng nhau, cung góc, góc vuông, số đo) chỉ vẽ SAU hình mà nó đánh dấu: cùng cảnh hoặc cảnh sau
    where = {oid: i for i, ids in enumerate(plan) for oid in ids}
    for oid in [o for ids in plan for o in ids if objs[o]["type"] in MARKS]:
        later = [where[d] for d in marked(objs, oid) if d in where]
        if later and max(later) > where[oid]:
            plan[where[oid]].remove(oid)
            where[oid] = max(later)
            plan[where[oid]].append(oid)
    return plan


MARKS = ("ticks", "angle", "right_angle", "length")


def marked(objs, oid):
    """Các đoạn/đa giác mà ký hiệu `oid` đánh dấu: phải có mặt trên hình trước khi vẽ ký hiệu."""
    pts = set(objs[oid]["points"])
    return [d for d, o in objs.items()
            if o["type"] in ("segment", "polygon") and o["points"] and (set(o["points"]) <= pts or pts <= set(o["points"]))]


def draw_sequence(objs, ids, say, dur, cues=()):
    """Thứ tự vẽ trong một cảnh: điểm, rồi hình (đoạn, đa giác), cuối cùng mới đến ký hiệu của hình đó,
    đúng thời điểm lời giảng nhắc tới; ký hiệu không bao giờ lên trước hình nó đánh dấu."""
    times = {o: draw_time(objs[o], say, dur, cues) for o in ids}
    for o in ids:
        if objs[o]["type"] in MARKS:
            deps = [times[d] for d in marked(objs, o) if d in times]
            if deps:
                times[o] = max(times[o], max(deps) + 0.3)
    rank = lambda o: 2 if objs[o]["type"] in MARKS else 0 if objs[o]["type"] == "point" else 1
    return sorted((times[o], rank(o), k, o) for k, o in enumerate(ids))


def complete_ticks(script):
    """AI hay chỉ đánh dấu bằng nhau cho MỘT đoạn. Hai đoạn đã khai là bằng nhau (length_ratio = 1, trung điểm)
    mà mới có một đoạn có dấu thì thêm dấu cho đoạn kia, cùng số vạch, và vẽ ngay sau đoạn đã có."""
    fig = script["figure"]
    objs = fig["objects"]
    covered = {frozenset(o["points"][:2]): o for o in objs if o["type"] == "ticks" and len(o["points"]) >= 2}
    pairs = []
    for c in fig["checks"]:
        p = c["points"]
        if c["type"] == "length_ratio" and len(p) >= 4 and abs((c.get("value") or 0) - 1) < 0.02:
            pairs.append((p[0:2], p[2:4]))
        elif c["type"] == "midpoint" and len(p) >= 3:  # M là trung điểm AB: AM = MB
            pairs.append(([p[1], p[0]], [p[0], p[2]]))
    used = {o["id"] for o in objs}
    for a, b in pairs:
        ka, kb = frozenset(a), frozenset(b)
        if (ka in covered) == (kb in covered):
            continue
        have, miss = (a, b) if ka in covered else (b, a)
        source = covered[frozenset(have)]
        new_id = "tk_" + "".join(miss)
        while new_id in used:
            new_id += "_"
        new = {"id": new_id, "type": "ticks", "points": list(miss), "count": source.get("count") or 1, "dashed": None}
        used.add(new_id)
        objs.append(new)
        covered[frozenset(miss)] = new
        for scene in script["scenes"]:
            if source["id"] in scene["show"]:
                scene["show"].insert(scene["show"].index(source["id"]) + 1, new_id)
                # lúc giọng nhắc tới dấu cũ thì dấu mới cũng lóe
                for cue in scene.get("cues") or []:
                    if source["id"] in cue["ids"] and new_id not in cue["ids"]:
                        cue["ids"].append(new_id)


def picture_path(job, prompt):
    return f"{job}/pictures/{hashlib.md5(prompt.encode()).hexdigest()[:12]}.png"


def numbers(text):
    """Các số xuất hiện trong chuỗi (bỏ số mũ, chỉ số; gộp số viết tách nhóm 140 000)."""
    text = re.sub(r"[\^_]\{?\d+\}?", "", text).replace("{,}", ".")
    text = re.sub(r"(?<=\d)(\\,|[ .~])(?=\d{3}\b)", "", text)
    return {float(n.replace(",", ".")) for n in re.findall(r"\d+(?:[.,]\d+)?", text)}


def prune_facts(script):
    """Bỏ thẻ số liệu ghi số không có trong đề (đỡ phải gọi AI soạn lại cả bài vì một thẻ phụ)."""
    v = script.get("visuals") or {}
    problem = script["problem"]
    given = numbers(" ".join(problem["given"] + [q["text"] for q in problem["questions"]]))
    bad = {f["id"] for f in v.get("facts") or [] if numbers(f["text"]) - given}
    if bad:
        v["facts"] = [f for f in v["facts"] if f["id"] not in bad]
        for s in script["scenes"]:
            s["facts"] = [i for i in s.get("facts") or [] if i not in bad]


def check_visuals(script):
    """Số liệu trên hình phải lấy đúng từ đề."""
    v = script.get("visuals") or {}
    problem = script["problem"]
    given = numbers(" ".join(problem["given"] + [q["text"] for q in problem["questions"]]))
    shown = []
    for f in v.get("facts") or []:
        shown.append((f["text"], numbers(f["text"])))
    for s in v.get("solids") or []:
        for key in ("r", "d", "h"):
            if s.get(key):
                shown.append((s[key], numbers(s[key])))
    chart = v.get("chart")
    errors = []
    if chart:
        shown.append(("biểu đồ", set(map(float, chart["values"]))))
        if len(chart["values"]) != len(chart["labels"]) or min(chart["values"], default=-1) < 0:
            errors.append("biểu đồ: labels và values phải cùng số phần tử, không âm")
        if len(set(chart["labels"])) != len(chart["labels"]):
            errors.append("biểu đồ: các labels phải khác nhau")
    errors += [f"hình minh họa ghi số không có trong đề: {t} {sorted(n - given)}" for t, n in shown if n - given]
    ids = {x["id"] for k in ("pictures", "solids") for x in v.get(k) or []} | ({"chart"} if chart else set())
    facts = {f["id"] for f in v.get("facts") or []}
    for s in script["scenes"]:
        bad = [i for i in s.get("view") or [] if i not in ids] + [i for i in s.get("facts") or [] if i not in facts]
        if bad:
            errors.append(f"cảnh {s['id']} dùng minh họa không tồn tại: {bad}")
    return errors


UNITS = {"mm": 0.1, "cm": 1.0, "dm": 10.0, "m": 100.0, "km": 100000.0}


def check_measures(fig, pts):
    """Số đo ghi trên hình phải khớp tỉ lệ tọa độ (đề 6 cm và 8 cm thì hai cạnh vẽ đúng tỉ lệ; góc ghi 60° thì đúng 60°)."""
    errors, scales = [], []
    for o in fig["objects"]:
        label, p = (o.get("label") or "").strip(), o["points"]
        if o["type"] not in ("length", "angle"):
            continue
        if not label:
            if o["type"] == "angle":  # góc bằng nhau: chỉ cần cung, không cần số đo
                continue
            errors.append(f"đối tượng {o['id']} thiếu label số đo")
            continue
        if any(n not in pts for n in p):
            continue
        if o["type"] == "length":
            found = re.fullmatch(r"\$?\s*(\d+(?:[.,]\d+)?)\s*\$?\s*(mm|cm|dm|m|km)?", label)
            size = math.dist(pts[p[0]], pts[p[1]]) if len(p) >= 2 else 0
            if found and size:
                value = float(found[1].replace(",", ".")) * UNITS.get(found[2] or "cm", 1.0)
                scales.append((o["id"], value / size))
        else:
            found = re.fullmatch(r"\$?\s*(\d+(?:[.,]\d+)?)\s*(?:°|\^\\circ|độ)\s*\$?", label)
            if found and len(p) >= 3:
                (ax, ay), (bx, by), (cx, cy) = (pts[n] for n in p[:3])
                real = abs(math.degrees(math.atan2((ax - bx) * (cy - by) - (ay - by) * (cx - bx),
                                                   (ax - bx) * (cx - bx) + (ay - by) * (cy - by))))
                if abs(real - float(found[1].replace(",", "."))) > 3:
                    errors.append(f"góc {o['id']} ghi {label} nhưng hình vẽ {real:.0f}°: sửa tọa độ cho đúng tỉ lệ")
    if len(scales) > 1:
        base = scales[0][1]
        wrong = [i for i, k in scales if abs(k / base - 1) > 0.04]
        if wrong:
            errors.append(f"số đo độ dài không đúng tỉ lệ tọa độ ({scales[0][0]} so với {', '.join(wrong)}): sửa tọa độ")
    return errors


MASCOT_NAMES = {"cu": "Cú", "meo": "Mèo", "cao": "Cáo", "gau": "Gấu Trúc", "tho": "Thỏ"}


def mascot_name(options):
    return MASCOT_NAMES.get((options or {}).get("mascot") or "cu", "Cú")


FEMALE = {"Sulafat", "Kore", "Aoede", "Leda", "Zephyr"}  # giọng nữ: xưng cô


def address(text, female):
    """Đổi cách xưng của người giảng cho đúng giới giọng đọc. Giữ nguyên tên người trong đề ("thầy Minh", "cô Lan")."""
    name = r"(?!\s+(?!(?:Cú|Mèo|Cáo|Gấu|Thỏ)\b)[A-ZĐÂ])"
    if female:
        return re.sub(r"\b([Tt])hầy\b(?!\s*(?:/|cô\b))" + name,
                      lambda m: "Cô" if m[1] == "T" else "cô", text)
    return re.sub(r"(?<![Tt]hầy )(?<![Tt]hầy/)\b([Cc])ô\b(?!\s+(?:đọng|lập|đặc)\b)" + name,
                  lambda m: "Thầy" if m[1] == "C" else "thầy", text)


def match_voice(script, voice):
    """Giáo viên có thể đổi giọng sau khi soạn: sửa lời giảng (trừ cảnh đọc đề) cho khớp."""
    for scene in script["scenes"]:
        if scene["read"] < 0:
            for key in ("say", "subtitle", "bubble", "pin_text"):
                if scene.get(key):
                    scene[key] = address(scene[key], voice in FEMALE)
            scene["board"] = [address(line, voice in FEMALE) for line in scene.get("board") or []]
            for cue in scene.get("cues") or []:
                cue["say"] = address(cue["say"], voice in FEMALE)


def plain_math(text):
    """Đưa cách viết LaTeX của góc và số đo về dạng thường: "góc ABC = 70°"."""
    text = re.sub(r"\\(?:widehat|hat)\s*\{?\s*([A-Z]{1,3})\s*\}?", r"góc \1", text.replace("$", ""))
    text = re.sub(r"\\angle\s*|∠\s*", "góc ", text)
    text = re.sub(r"\^\s*\{?\s*\\circ\s*\}?|\s*độ\b", "°", text)
    return re.sub(r"\\[,;:!]|\\text\s*\{([^}]*)\}", r" \1", text)


def stated_measures(text):
    """Các số đo nói rõ trong một câu: [("angle", "A" hoặc "ABC", "40°")], [("length", "AB", "6 cm")]."""
    text = plain_math(text)
    link = r"\s*(?:=|bằng|là|có số đo(?: bằng)?|dài)\s*"
    found = [("angle", m[1], f"{m[2]}°") for m in
             re.finditer(r"[Gg]óc\s+([A-Z]{3}|[A-Z])\b" + link + r"(\d+(?:[.,]\d+)?)\s*°(?!\s*[-+*/:])", text)
             if not re.search(r"[-+*/]\s*$", text[:m.start()])]  # "góc A + góc B = 110°" không phải số đo của B
    # chuỗi biến đổi: góc B = (180° - 40°) / 2 = 70° thì lấy kết quả cuối
    chain = re.search(r"[Gg]óc\s+([A-Z]{3}|[A-Z])\s*=[^;]*=\s*(\d+(?:[.,]\d+)?)\s*°\s*\.?\s*$", text)
    if chain and text.count("góc", 0, chain.start(2)) == 1:
        found.append(("angle", chain[1], f"{chain[2]}°"))
    found += [("length", m[1], f"{m[2]} {m[3]}") for m in
              re.finditer(r"(?<![A-Za-z])([A-Z]{2})" + link + r"(\d+(?:[.,]\d+)?)\s*(mm|cm|dm|km|m)\b", text)]
    return found


def complete_measures(script):
    """AI hay quên khai báo số đo trên hình: đọc đề và bảng rồi tự thêm cung góc, số đo độ dài còn thiếu.
    Chỉ thêm khi khớp tọa độ, nên không bao giờ ghi số sai lên hình."""
    fig = script["figure"]
    pts = {p["name"]: (p["x"], p["y"]) for p in fig["points"]}
    objs, scenes = fig["objects"], script["scenes"]
    if not pts or not scenes:
        return

    def sides(v):
        for o in objs:
            p = o["points"]
            if o["type"] == "polygon" and v in p:
                return p[p.index(v) - 1], p[(p.index(v) + 1) % len(p)]
        near = {o["points"][1 - o["points"].index(v)] for o in objs
                if o["type"] == "segment" and v in o["points"][:2]}
        return tuple(sorted(near)) if len(near) == 2 else None

    def direction(v, a):
        dx, dy = pts[a][0] - pts[v][0], pts[a][1] - pts[v][1]
        return math.atan2(dy, dx)

    def same(kind, a, b):
        if kind == "length":
            return set(a[:2]) == set(b[:2])
        if a[1] != b[1]:
            return False
        rays = lambda p: sorted(round(direction(p[1], x), 2) for x in (p[0], p[2]))
        return rays(a) == rays(b)

    def add(kind, name, label, scene):
        if kind == "angle":
            if len(name) == 1:
                around = sides(name) if name in pts else None
                if not around:
                    return
                points = [around[0], name, around[1]]
            else:
                points = list(name)
            if float(label[:-1].replace(",", ".")) == 90:
                return  # góc vuông đã có ký hiệu riêng
        else:
            points = list(name)
        if any(n not in pts for n in points) or len({pts[n] for n in points}) < len(points):
            return
        old = [o for o in objs if o["type"] == kind and same(kind, o["points"], points)]
        if any(o.get("label") for o in old):
            return
        new_id = "so_" + "".join(points)
        while any(o["id"] == new_id for o in objs):
            new_id += "_"
        new = {"id": new_id, "type": kind, "points": points, "count": None, "dashed": None, "label": label}
        lengths = [o for o in objs if o["type"] == "length"]
        if check_measures({"objects": (lengths if kind == "length" else []) + [new]}, pts):
            return
        objs.append(new)
        scene["show"].append(new_id)

    problem = script["problem"]
    items = problem["given"] + [q["text"] for q in problem["questions"]]
    for scene in scenes:
        if 0 <= scene["read"] < len(problem["given"]):  # số đo đề cho
            for found in stated_measures(items[scene["read"]]):
                add(*found, scene)
        elif scene["read"] < 0:  # số đo vừa tính ra, ghi trên bảng
            for line in scene.get("board") or []:
                for found in stated_measures(line):
                    add(*found, scene)
    shown = {i for s in scenes for i in s["show"]}
    reading = [s for s in scenes if s["read"] >= 0]
    for o in objs:  # có khai báo mà quên cho hiện
        if o["type"] in ("length", "angle") and o["id"] not in shown:
            (reading or scenes)[-1]["show"].append(o["id"])


def check_figure(script):
    """Kiểm tra bằng số: hình AI dựng có đúng các tính chất nó khai báo không."""
    errors = []
    fig = script["figure"]
    pts = {p["name"]: (p["x"], p["y"]) for p in fig["points"]}
    ids = {o["id"] for o in fig["objects"]}

    for o in fig["objects"]:
        need = {"point": 1, "segment": 2, "polygon": 3, "right_angle": 3, "ticks": 2, "length": 2, "angle": 3}[o["type"]]
        bad = [n for n in o["points"] if n not in pts]
        if bad or len(o["points"]) < need:
            errors.append(f"đối tượng {o['id']} thiếu điểm {bad}")
    for s in script["scenes"]:
        for i in s["show"] + s["highlight"] + [i for c in s.get("cues") or [] for i in c["ids"]]:
            if i not in ids:
                errors.append(f"cảnh {s['id']} dùng đối tượng không tồn tại: {i}")
        for c in s.get("cues") or []:
            if cue_time(s["say"], c["say"], 10) is None:
                errors.append(f"cảnh {s['id']}: cụm \"{c['say']}\" của cues phải chép nguyên văn từ say")

    errors += check_visuals(script)
    items = len(script["problem"]["given"]) + len(script["problem"]["questions"])
    reads = [s["read"] for s in script["scenes"] if s["read"] >= 0]
    if reads != list(range(items)):
        errors.append(f"mỗi câu của đề phải được đọc đúng một lần, theo thứ tự 0..{items - 1}; hiện là {reads}")
    if fig["points"] and not fig["objects"]:
        errors.append("hình có điểm nhưng không có đối tượng nào để vẽ")

    def vec(a, b):
        return pts[b][0] - pts[a][0], pts[b][1] - pts[a][1]

    def norm(v):
        return math.hypot(*v)

    def cos(u, v):
        return (u[0] * v[0] + u[1] * v[1]) / (norm(u) * norm(v))

    errors += check_measures(fig, pts)

    for c in fig["checks"]:
        t, p = c["type"], c["points"]
        try:
            if t == "right_angle":
                ok = abs(cos(vec(p[1], p[0]), vec(p[1], p[2]))) < 0.02
            elif t == "midpoint":
                m, a, b = (pts[n] for n in p)
                ok = norm((m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2)) < 0.02 * norm(vec(p[1], p[2]))
            elif t == "parallel":
                ok = abs(cos(vec(p[0], p[1]), vec(p[2], p[3]))) > 0.999
            elif t == "perpendicular":
                ok = abs(cos(vec(p[0], p[1]), vec(p[2], p[3]))) < 0.02
            elif t == "collinear":
                ok = abs(cos(vec(p[0], p[1]), vec(p[0], p[2]))) > 0.999
            else:  # length_ratio: AB / CD = value
                ratio = norm(vec(p[0], p[1])) / norm(vec(p[2], p[3]))
                ok = abs(ratio - c["value"]) < 0.02 * max(c["value"], 1)
        except (KeyError, IndexError, ZeroDivisionError, TypeError):
            ok = False
        if not ok:
            errors.append(f"hình sai tính chất {t} {p} {c.get('value') or ''}")
    return errors
