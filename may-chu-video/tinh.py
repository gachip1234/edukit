"""Kiểm phép tính bằng máy: tính lại hai vế của mỗi dấu = hoặc ≈ trên bảng khi cả hai vế toàn là số.
Vế có chữ (ẩn, tên hình, đơn vị viết trần) thì bỏ qua, nên không kiểm được lập luận hay phương trình chứa ẩn."""
import ast
import math
import re

PIS = (math.pi, 3.14, 3.1416)  # đề có thể cho lấy pi xấp xỉ
SPLIT = r"\\(?:Rightarrow|Longrightarrow|Leftrightarrow|implies|iff|rightarrow|to|quad|qquad)(?![a-zA-Z])|\\\\|[;⇒⇔]|(?<!\\),(?=\s|\\)"
SKIP = r"[<>≤≥≠±]|\\(?:le|ge|leq|geq|ne|neq|pm|mp|equiv)(?![a-zA-Z])"
TEXT = r"\\(?:text|mathrm|textrm)\s*"


def braced(s, i):
    """Đối số LaTeX bắt đầu tại s[i]: {…} hoặc một ký tự. Trả về (nội dung, vị trí sau nó)."""
    while i < len(s) and s[i] == " ":
        i += 1
    if i >= len(s):
        raise ValueError("thiếu đối số")
    if s[i] != "{":
        return s[i], i + 1
    depth = 0
    for j in range(i, len(s)):
        depth += {"{": 1, "}": -1}.get(s[j], 0)
        if depth == 0:
            return s[i + 1:j], j + 1
    raise ValueError("thiếu ngoặc")


def commands(s):
    """Đổi \\frac, \\sqrt thành biểu thức thường."""
    while m := re.search(r"\\[dt]?frac|\\sqrt", s):
        if m.group() == "\\sqrt":
            i, root = m.end(), "2"
            if o := re.match(r"\s*\[([^\]]*)\]", s[i:]):
                root, i = o.group(1), i + o.end()
            a, j = braced(s, i)
            new = f"(({commands(a)})**(1/({root})))"
        else:
            if re.search(r"\d\s*$", s[:m.start()]):
                raise ValueError("hỗn số")  # 2⅓ là 2 + 1/3, không phải phép nhân
            a, j = braced(s, m.end())
            b, j = braced(s, j)
            new = f"(({commands(a)})/({commands(b)}))"
        s = s[:m.start()] + new + s[j:]
    return s


def evaluate(node, pi):
    if isinstance(node, ast.Expression):
        return evaluate(node.body, pi)
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        return float(node.value)
    if isinstance(node, ast.Name) and node.id == "P":
        return pi
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        v = evaluate(node.operand, pi)
        return -v if isinstance(node.op, ast.USub) else v
    if isinstance(node, ast.BinOp):
        a, b = evaluate(node.left, pi), evaluate(node.right, pi)
        if isinstance(node.op, ast.Add):
            return a + b
        if isinstance(node.op, ast.Sub):
            return a - b
        if isinstance(node.op, ast.Mult):
            return a * b
        if isinstance(node.op, ast.Div):
            return a / b
        if isinstance(node.op, ast.Pow) and abs(b) <= 12 and not (a < 0 and b != int(b)):
            return a ** b
    raise ValueError("không tính được")


def side(tex):
    """Một vế → (các giá trị ứng với từng cách lấy pi, đơn vị, sai số làm tròn cho phép) hoặc None nếu có chữ."""
    s = tex.replace("{,}", ".").replace("\\%", "%").replace("π", "\\pi ")
    units = []

    def unit(m):
        units.append(re.sub(TEXT + r"|[\s{}().^]", "", m.group()))
        return " "

    s = re.sub(TEXT + r"\{\s*\(.*?\)\s*\}", unit, s)          # \text{ (cm}^3\text{)}
    s = re.sub(TEXT + r"\{[^{}]*\}(\s*\^\s*\{?\d\}?)?", unit, s)  # \text{ cm}^2
    name = "".join(units)
    if re.search(r"nghìn|ngàn|triệu|tỉ|tỷ", name):
        return None
    try:
        s = re.sub(r"\\left|\\right", "", s)
        s = re.sub(r"(?<=\d)(?:\\[,; :]|~| )+(?=\d{3}(?!\d))", "", s)  # 140 000
        s = re.sub(r"\\[,;!: ]|~", " ", s).strip().rstrip(".,")
        s = re.sub(r"\d{1,3}(?:\.\d{3}){2,}", lambda m: m.group().replace(".", ""), s)  # 5.232.600
        s = re.sub(r"(?<=\d),(?=\d)", ".", s)
        literal = re.fullmatch(r"-?\s*(\d+(?:\.\d+)?)\s*(%|\\pi)?", s)
        s = commands(s)
        s = re.sub(r"\\(?:cdot|times)(?![a-zA-Z])", "*", s)
        s = re.sub(r"\\div(?![a-zA-Z])|:", "/", s)
        s = re.sub(r"\\pi(?![a-zA-Z])", " P ", s)
        s = re.sub(r"\^\s*(\{[^{}]*\}|\d)", lambda m: f"**({m.group(1).strip('{}')})", s)
        s = s.translate(str.maketrans("{}[]", "()()"))
        s = re.sub(r"(\d+(?:\.\d+)?|\))\s*%", r"(\1/100)", s)
        s = re.sub(r"(?<=[\dP)])\s*(?=[P(])|(?<=[P)])\s*(?=\d)", "*", s)  # 288π, 2(3+1)
        if not s.strip() or re.search(r"[^\d\s.+\-*/()P]", s):
            return None
        tree = ast.parse(s.strip(), mode="eval")
        values = [evaluate(tree, pi) for pi in PIS]
    except (ValueError, SyntaxError, ZeroDivisionError, OverflowError, RecursionError):
        return None
    tolerance = None
    if literal:  # số viết gọn: cho phép sai nửa đơn vị của hàng cuối cùng được viết
        digits, suffix = literal.group(1), literal.group(2)
        if "." in digits:
            step = 10.0 ** -len(digits.split(".")[1])
        else:
            step = 10.0 ** (len(digits) - len(digits.rstrip("0"))) if digits.strip("0") else 1.0
        tolerance = 0.5 * step * {"%": 0.01, "\\pi": math.pi, None: 1}[suffix]
    return values, name, tolerance


def vn(x):
    return f"{round(x, 4):.10g}".replace(".", ",")


def check_statement(statement):
    """Lỗi đầu tiên trong một chuỗi a = b ≈ c, hoặc None."""
    if re.search(SKIP, statement):
        return None
    parts = re.split(r"(=|≈|\\approx(?![a-zA-Z])|\\simeq(?![a-zA-Z]))", statement)
    last, last_tex, approx = None, "", False
    for i in range(0, len(parts), 2):
        approx = approx or (i > 0 and parts[i - 1] != "=")
        now = side(parts[i])
        if now is None:
            continue
        if last and not (last[1] and now[1] and last[1] != now[1]):  # khác đơn vị (đổi đơn vị) thì thôi
            pairs = list(zip(last[0], now[0]))
            exact = any(math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9) for a, b in pairs)
            limit = min((t for t in (last[2], now[2]) if t is not None), default=None)
            rounded = any(abs(a - b) <= (limit if limit is not None else 0.01 * abs(a)) + 1e-9 for a, b in pairs)
            if not exact and not (approx and rounded):
                if rounded:
                    return f"«${last_tex} = {parts[i].strip()}$» là số làm tròn, phải viết dấu ≈"
                return (f"«${last_tex} {'\\approx' if approx else '='} {parts[i].strip()}$» sai: "
                        f"vế trái bằng {vn(pairs[0][0])}, vế phải bằng {vn(pairs[0][1])}")
        last, last_tex, approx = now, parts[i].strip(), False
    return None


def check_math(script):
    errors = []
    for number, scene in enumerate(script.get("scenes") or [], 1):
        for line in scene.get("board") or []:
            for math_tex in re.findall(r"\$+([^$]+)\$+", line):
                for statement in re.split(SPLIT, math_tex):
                    if error := check_statement(statement):
                        errors.append(f"Cảnh {number} ({scene.get('part', '')}), phép tính {error}")
    return errors
