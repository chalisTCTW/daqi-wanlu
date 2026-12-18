import json, math, random
import numpy as np, cv2, cairocffi as cairo

random.seed(7)
S = 2
idx = np.load('/home/claude/geo/idx.npy').astype(np.int32)
H, W = idx.shape
geo = json.load(open('/home/claude/geo/state.json'))
h = open('/home/claude/geo/editor.html', encoding='utf-8').read()
i = h.index('const META=') + 11
meta, _ = json.JSONDecoder().raw_decode(h[i:])
cells = meta['cells']

land = (idx > 0).astype(np.float32)
soft = cv2.GaussianBlur(land, (0, 0), 3.0)
landm = (soft > 0.5).astype(np.uint8)
alpha = cv2.GaussianBlur(landm.astype(np.float32), (0, 0), 1.0)

def hexrgb(s):
    s = s.lstrip('#'); return np.array([int(s[k:k + 2], 16) for k in (0, 2, 4)], np.float32)

PAPER = hexrgb('e6d8b6'); PLAIN = hexrgb('dccb9c'); GREEN = hexrgb('9db38a'); BLUE = hexrgb('86a6a2')
SEA = hexrgb('b4c5bd'); SEA_DEEP = hexrgb('9fb3ab'); INK = hexrgb('3b3226')

ridge_main = np.zeros((H, W), np.uint8); ridge_sub = np.zeros((H, W), np.uint8)
for r in geo['ridges']:
    pts = (np.array(r['pts']) * S).astype(np.int32)
    cv2.polylines(ridge_main if r['kind'] == '主稜線' else ridge_sub, [pts], False, 255, 6)
dm = cv2.distanceTransform(255 - ridge_main, cv2.DIST_L2, 5)
ds = cv2.distanceTransform(255 - ridge_sub, cv2.DIST_L2, 5)
t_main = np.exp(-dm / 260.0); t_sub = np.exp(-ds / 130.0) * 0.75
tm = np.clip(np.maximum(t_main, t_sub), 0, 1)

rng = np.random.default_rng(3)
noise = cv2.GaussianBlur(rng.normal(0, 1, (H // 4, W // 4)).astype(np.float32), (0, 0), 2.0)
noise = cv2.resize(noise, (W, H), interpolation=cv2.INTER_CUBIC)
noise = noise / (np.abs(noise).max() + 1e-6)
fine = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 0.8)
fine = fine / (np.abs(fine).max() + 1e-6)

coastd = cv2.distanceTransform(landm, cv2.DIST_L2, 5)
plain_mix = np.clip(1 - coastd / 260.0, 0, 1)[..., None] * 0.35
landc = PAPER * (1 - plain_mix) + PLAIN * plain_mix
greenblue = GREEN * (1 - np.clip(tm, 0, 1)[..., None] * 0.55) + BLUE * (np.clip(tm, 0, 1)[..., None] * 0.55)
landc = landc * (1 - tm[..., None] * 0.72) + greenblue * (tm[..., None] * 0.72)
landc += (noise[..., None] * 7 + fine[..., None] * 4)

sead = cv2.distanceTransform(1 - landm, cv2.DIST_L2, 5)
deep = np.clip(sead / 420.0, 0, 1)[..., None]
seac = SEA * (1 - deep) + SEA_DEEP * deep + noise[..., None] * 5 + fine[..., None] * 3
period = 26.0
ring = np.abs(((sead + 6) % period) - period / 2) / (period / 2)
ripple = np.clip((0.18 - (1 - ring)) * -1, 0, 1)
line = np.clip(1 - np.abs(((sead + 6) % period) - 1.2) / 1.6, 0, 1)
fade = np.clip(1 - sead / 300.0, 0, 1) ** 1.3
seac = seac * (1 - (line * fade * 0.42)[..., None]) + INK * 0 + hexrgb('5d7570') * (line * fade * 0.42)[..., None]

img = landc * alpha[..., None] + seac * (1 - alpha[..., None])

edge = cv2.morphologyEx(landm, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)).astype(np.float32)
edge = cv2.GaussianBlur(cv2.dilate(edge, np.ones((3, 3), np.uint8)), (0, 0), 0.9)
img = img * (1 - edge[..., None] * 0.85) + INK * edge[..., None] * 0.85
lip = np.clip(1 - np.abs(sead - 9) / 2.2, 0, 1) * (1 - landm)
img = img * (1 - lip[..., None] * 0.35) + hexrgb('6f7f74') * lip[..., None] * 0.35

group_of_unit = {u['id']: u['group'] for u in geo['units']}
gid = {g['id']: k + 1 for k, g in enumerate(geo['groups'])}
cell_group = np.zeros(len(cells) + 1, np.int32)
for k, c in enumerate(cells, 1):
    uid = geo['assign'].get(c[0])
    if uid is not None:
        cell_group[k] = gid.get(group_of_unit.get(int(uid)) or group_of_unit.get(uid), 0)
gmap = cell_group[idx]
gb = np.zeros((H, W), np.uint8)
gb[:, 1:] |= (gmap[:, 1:] != gmap[:, :-1]) & (gmap[:, 1:] > 0) & (gmap[:, :-1] > 0)
gb[1:, :] |= (gmap[1:, :] != gmap[:-1, :]) & (gmap[1:, :] > 0) & (gmap[:-1, :] > 0)
gb = cv2.dilate(gb, np.ones((2, 2), np.uint8)).astype(np.float32)
yy, xx = np.mgrid[0:H, 0:W]
dash = ((xx + yy) // 9 % 2 == 0).astype(np.float32)
gbf = cv2.GaussianBlur(gb * dash, (0, 0), 0.7) * landm
img = img * (1 - gbf[..., None] * 0.45) + hexrgb('8a6f48') * gbf[..., None] * 0.45

vy = (yy / H - 0.5); vx = (xx / W - 0.5)
vig = np.clip((vx ** 2 + vy ** 2) * 1.1, 0, 1)


img = np.clip(img, 0, 255).astype(np.uint8)
np.save('/home/claude/mapwork/landm.npy', landm)

surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
ctx = cairo.Context(surf)
rgba = np.dstack([img[..., 2], img[..., 1], img[..., 0], np.full((H, W), 255, np.uint8)])
buf = surf.get_data(); np.frombuffer(buf, np.uint8)[:] = rgba.reshape(-1)
surf.mark_dirty()

def smooth_path(ctx, pts):
    ctx.move_to(*pts[0])
    for k in range(1, len(pts) - 1):
        mx, my = (pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2
        ctx.curve_to(pts[k][0], pts[k][1], pts[k][0], pts[k][1], mx, my)
    ctx.line_to(*pts[-1])


def river_mouth_first(pts):
    def sd(p):
        x, y = int(min(max(p[0], 0), W - 1)), int(min(max(p[1], 0), H - 1))
        return coastd[y, x]
    return pts if sd(pts[0]) <= sd(pts[-1]) else pts[::-1]

def chaikin(pts, n=2):
    for _ in range(n):
        out = [pts[0]]
        for p, q in zip(pts, pts[1:]):
            out += [(0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]), (0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1])]
        out.append(pts[-1]); pts = out
    return pts

def ribbon(pts, wfun):
    L, R = [], []
    n = len(pts)
    for k in range(n):
        a = pts[max(0, k - 1)]; b = pts[min(n - 1, k + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]; ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln, dx / ln; w = wfun(k / (n - 1)) / 2
        L.append((pts[k][0] + nx * w, pts[k][1] + ny * w)); R.append((pts[k][0] - nx * w, pts[k][1] - ny * w))
    ctx.move_to(*L[0])
    for p in L[1:]: ctx.line_to(*p)
    for p in reversed(R): ctx.line_to(*p)
    ctx.close_path()

for r in sorted(geo['rivers'], key=lambda r: r['cls'] != '一級河川'):
    pts = chaikin(river_mouth_first([(x * S, y * S) for x, y in r['pts']]), 2)
    wmax = 5.0 if r['cls'] == '一級河川' else 3.0
    wf = lambda t, wmax=wmax: 1.0 + (wmax - 1.0) * ((1 - t) ** 0.7)
    ribbon(pts, lambda t: wf(t) + 3.0); ctx.set_source_rgba(0.95, 0.94, 0.86, 0.4); ctx.fill()
    ribbon(pts, wf); ctx.set_source_rgba(0.27, 0.42, 0.47, 0.92); ctx.fill()

def resample(pts, step):
    out = [pts[0]]; acc = 0.0
    for a, b in zip(pts, pts[1:]):
        seg = math.dist(a, b)
        while acc + seg >= step:
            t = (step - acc) / seg
            a = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); seg = math.dist(a, b); acc = 0.0
            out.append(a)
        acc += seg
    return out

peaks = []
for r in geo['ridges']:
    main = r['kind'] == '主稜線'
    pts = [(x * S, y * S) for x, y in r['pts']]
    for p in resample(pts, 19 if main else 26):
        if main:
            sz = random.uniform(46, 78) * (1.35 if random.random() < 0.15 else 1)
            peaks.append((p[0] + random.uniform(-9, 9), p[1] + random.uniform(-6, 6), sz, 2))
            for _ in range(2):
                if random.random() < 0.6:
                    peaks.append((p[0] + random.uniform(-40, 40), p[1] + random.uniform(16, 44), sz * random.uniform(0.45, 0.7), 1))
        else:
            sz = random.uniform(28, 46)
            peaks.append((p[0] + random.uniform(-8, 8), p[1] + random.uniform(-5, 5), sz, 1))
            if random.random() < 0.5:
                peaks.append((p[0] + random.uniform(-26, 26), p[1] + random.uniform(10, 26), sz * random.uniform(0.5, 0.7), 0))

def onland(x, y):
    xi, yi = int(x), int(y)
    return 0 <= xi < W and 0 <= yi < H and landm[yi, xi] and coastd[yi, xi] > 6

INKC = (0.18, 0.16, 0.12)

def catmull(pts, seg=8):
    out = []
    P = [pts[0]] + pts + [pts[-1]]
    for k in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[k - 1], P[k], P[k + 1], P[k + 2]
        for j in range(seg):
            t = j / seg; t2 = t * t; t3 = t2 * t
            out.append(tuple(0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3) for i in (0, 1)))
    out.append(pts[-1]); return out

for x, y, s, tier in sorted(peaks, key=lambda p: p[1]):
    if not onland(x, y): continue
    hw = s * random.uniform(0.85, 1.15)
    nb = random.choice([1, 2, 2, 3])
    main_k = random.randrange(nb)
    ctrl = [(x - hw, y)]
    for k in range(nb):
        px = x - hw + 2 * hw * (k + 0.5 + random.uniform(-0.15, 0.15)) / nb
        hgt = s * (1.0 if k == main_k else random.uniform(0.5, 0.78))
        if k > 0:
            ctrl.append(((ctrl[-1][0] + px) / 2, y - hgt * random.uniform(0.45, 0.6)))
        ctrl.append((px, y - hgt))
    ctrl.append((x + hw, y))
    sil = catmull(ctrl, 10)
    peak = min(ctrl, key=lambda p: p[1])
    def outline():
        ctx.move_to(*sil[0])
        for p in sil[1:]: ctx.line_to(*p)
    outline(); ctx.line_to(x + hw, y + 2); ctx.line_to(x - hw, y + 2); ctx.close_path()
    path = ctx.copy_path()
    g = cairo.LinearGradient(x, peak[1], x, y + 2)
    if tier == 2:
        g.add_color_stop_rgba(0, 0.31, 0.47, 0.47, 0.95); g.add_color_stop_rgba(0.55, 0.50, 0.62, 0.53, 0.88); g.add_color_stop_rgba(1, 0.74, 0.75, 0.59, 0.0)
    elif tier == 1:
        g.add_color_stop_rgba(0, 0.41, 0.56, 0.48, 0.92); g.add_color_stop_rgba(0.6, 0.60, 0.68, 0.54, 0.78); g.add_color_stop_rgba(1, 0.78, 0.77, 0.60, 0.0)
    else:
        g.add_color_stop_rgba(0, 0.53, 0.63, 0.51, 0.85); g.add_color_stop_rgba(1, 0.80, 0.78, 0.62, 0.0)
    ctx.set_source(g); ctx.fill()
    ctx.append_path(path)
    sh = cairo.LinearGradient(x - hw, 0, peak[0] + hw * 0.05, 0)
    sh.add_color_stop_rgba(0, 0.14, 0.22, 0.22, 0.26); sh.add_color_stop_rgba(1, 0.14, 0.22, 0.22, 0.0)
    ctx.set_source(sh); ctx.fill()
    ctx.save(); ctx.append_path(path); ctx.clip()
    for k in range(int(2 + s / 20)):
        t = random.uniform(0.2, 0.85)
        sx = peak[0] - (peak[0] - (x - hw)) * t * random.uniform(0.6, 1.0); sy = peak[1] + (y - peak[1]) * random.uniform(0.15, 0.6)
        ln = random.uniform(0.12, 0.22) * s
        ctx.move_to(sx, sy); ctx.curve_to(sx - ln * 0.25, sy + ln * 0.35, sx - ln * 0.4, sy + ln * 0.7, sx - ln * 0.42, sy + ln)
        ctx.set_source_rgba(*INKC, 0.24); ctx.set_line_width(0.9); ctx.stroke()
    ctx.restore()
    outline(); ctx.set_line_cap(cairo.LINE_CAP_ROUND); ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.set_source_rgba(*INKC, 0.75 if tier == 2 else 0.55); ctx.set_line_width(1.6 if tier == 2 else 1.1); ctx.stroke()

surf.flush()
out = np.frombuffer(surf.get_data(), np.uint8).reshape(H, W, 4)[..., :3][..., ::-1]
cv2.imwrite('/home/claude/mapwork/base-terrain.png', out[..., ::-1].copy() if False else cv2.cvtColor(out, cv2.COLOR_RGB2BGR))
print('ok', W, H)
