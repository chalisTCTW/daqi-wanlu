import colorsys
import re
import sys

PAPER = '#f2e8cf'
PAPER2 = '#e8dab8'
INK = '#2b241b'
INK2 = '#5a4a36'
INK3 = '#7d6c55'
RULE = 'rgba(138,106,68,0.55)'
RULE_STRONG = '#8a6a44'

COLOR_RE = re.compile(r"#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(\s*[0-9.]+\s*,\s*[0-9.]+\s*,\s*[0-9.]+\s*(?:,\s*[0-9.]+\s*)?\)")
GRAD_RE = re.compile(r"(?:linear|radial)-gradient\((?:[^()]|\([^()]*\))*\)")
KEY_RE = re.compile(r"([A-Za-z]+)\s*[:=]\s*(?:\{\s*)?(?:[^,;{}]*?)$")


def parse(c):
    c = c.strip()
    if c.startswith('#'):
        h = c[1:]
        if len(h) == 3:
            h = ''.join(x * 2 for x in h)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a
    nums = [float(x) for x in re.findall(r"[0-9.]+", c)]
    return int(nums[0]), int(nums[1]), int(nums[2]), (nums[3] if len(nums) > 3 else 1.0)


def hls(r, g, b):
    return colorsys.rgb_to_hls(r / 255, g / 255, b / 255)


def accent(r, g, b):
    h, l, s = hls(r, g, b)
    if s < 0.22 or l < 0.16:
        return None
    deg = h * 360
    if deg < 18 or deg >= 330:
        return 'red'
    if deg < 55:
        return 'gold'
    if deg < 160:
        return 'green'
    if deg < 255:
        return 'blue'
    return 'purple'


TEXT_ACCENT = {'red': '#a8362a', 'gold': '#7a5216', 'green': '#3f6b35', 'blue': '#2f4a7a', 'purple': '#6a4a7a'}
BG_ACCENT = {'red': '#f0d9cf', 'gold': '#efdfb6', 'green': '#dde6cf', 'blue': '#d9e2e6', 'purple': '#e4d9e6'}
BORDER_ACCENT = {'red': '#a8362a', 'gold': '#8a6a44', 'green': '#4e7a45', 'blue': '#2f4a7a', 'purple': '#6a4a7a'}


def map_color(c, role):
    r, g, b, a = parse(c)
    h, l, s = hls(r, g, b)
    acc = accent(r, g, b)
    if role == 'bg':
        if a < 0.85 and not acc:
            return f"rgba(43,36,27,{round(min(a, 0.8) * 0.3, 3)})"
        if acc == 'gold':
            return '#e3cf9c'
        if acc:
            return BG_ACCENT[acc]
        if l < 0.55:
            return PAPER
        return PAPER2
    if role == 'text':
        if acc and s > 0.25:
            return TEXT_ACCENT[acc]
        if l >= 0.72:
            return INK
        if l >= 0.45:
            return INK2
        return INK3
    if role == 'border':
        if acc:
            return BORDER_ACCENT[acc] if a > 0.5 else 'rgba(138,106,68,0.45)'
        return RULE
    if role == 'shadow':
        if acc:
            return c
        return f"rgba(43,36,27,{round(min(a, 0.6) * 0.4, 3)})"
    if role == 'fill':
        if acc:
            return TEXT_ACCENT[acc]
        return INK2 if l > 0.4 else INK3
    return c


ROLE_OF = {
    'background': 'bg', 'backgroundColor': 'bg', 'bg': 'bg',
    'color': 'text', 'fill': 'fill', 'stroke': 'fill', 'stopColor': 'fill',
    'border': 'border', 'borderColor': 'border', 'borderTop': 'border', 'borderBottom': 'border',
    'borderLeft': 'border', 'borderRight': 'border', 'outline': 'border', 'borderTopColor': 'border',
    'boxShadow': 'shadow',
}


def grad_to_flat(g):
    cols = [parse(c) for c in COLOR_RE.findall(g)]
    if not cols:
        return PAPER
    r = sum(c[0] for c in cols) / len(cols); gg = sum(c[1] for c in cols) / len(cols); b = sum(c[2] for c in cols) / len(cols)
    a = sum(c[3] for c in cols) / len(cols)
    return map_color(f"rgba({int(r)},{int(gg)},{int(b)},{round(a, 3)})", 'bg')


def recolor_line(line):
    if 'textShadow' in line:
        line = re.sub(r"textShadow:\s*'[^']*'", "textShadow: 'none'", line)
        line = re.sub(r'textShadow:\s*"[^"]*"', "textShadow: 'none'", line)
    line = line.replace("backdropFilter: 'blur(12px)'", "backdropFilter: 'none'").replace("backdropFilter: 'blur(8px)'", "backdropFilter: 'none'")
    out = []
    pos = 0
    tokens = []
    for m in GRAD_RE.finditer(line):
        tokens.append((m.start(), m.end(), 'grad'))
    for m in COLOR_RE.finditer(line):
        if any(s <= m.start() < e for s, e, _ in tokens):
            continue
        tokens.append((m.start(), m.end(), 'color'))
    tokens.sort()
    for s, e, kind in tokens:
        before = line[:s]
        km = list(re.finditer(r"([A-Za-z]+)\s*(?::(?!:)|=(?!=))", before))
        key = km[-1].group(1) if km else ''
        role = ROLE_OF.get(key)
        if role is None and key.startswith('border'):
            role = 'border'
        out.append(line[pos:s])
        frag = line[s:e]
        if role is None:
            out.append(frag)
        elif kind == 'grad':
            out.append(grad_to_flat(frag) if role == 'bg' else frag)
        else:
            out.append(map_color(frag, role))
        pos = e
    out.append(line[pos:])
    return ''.join(out)


def main(path, start_marker=None, end_marker=None):
    src = open(path, encoding='utf-8').read()
    a = src.index(start_marker) if start_marker else 0
    b = src.index(end_marker, a) if end_marker else len(src)
    seg = '\n'.join(recolor_line(l) for l in src[a:b].split('\n'))
    open(path, 'w', encoding='utf-8').write(src[:a] + seg + src[b:])


if __name__ == '__main__':
    main(*sys.argv[1:])
