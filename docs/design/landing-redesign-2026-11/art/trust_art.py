"""Ray-marches four simple 3D objects (signed distance fields) and turns the
shading into a halftone dot mask. Output: alpha masks (white on transparent)
that the landing colours with CSS."""
import sys, math
import numpy as np
from PIL import Image, ImageDraw

OUT = sys.argv[1]
RES = 360          # shading grid
SIZE = 1200        # output px
SPACING = 15       # dot pitch in output px


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def length(v):
    return np.sqrt(np.sum(v * v, axis=-1))


def sd_round_box(p, b, r):
    q = np.abs(p) - (np.array(b) - r)
    return length(np.maximum(q, 0)) + np.minimum(np.max(q, axis=-1), 0) - r


def sd_capsule(p, a, b, r):
    a, b = np.array(a), np.array(b)
    pa, ba = p - a, b - a
    h = np.clip(np.sum(pa * ba, -1) / np.dot(ba, ba), 0, 1)
    return length(pa - ba * h[..., None]) - r


def sd_torus_xy(p, R, r):
    q = np.stack([np.sqrt(p[..., 0] ** 2 + p[..., 1] ** 2) - R, p[..., 2]], -1)
    return length(q) - r


def sd_round_cyl(p, ra, h, rb):
    # Cylinder along y, radius ra, half height h, rounded edges rb.
    d = np.stack([np.sqrt(p[..., 0] ** 2 + p[..., 2] ** 2) - ra + rb, np.abs(p[..., 1]) - h + rb], -1)
    return np.minimum(np.maximum(d[..., 0], d[..., 1]), 0) + length(np.maximum(d, 0)) - rb


def smin(a, b, k=0.04):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


# ---- scenes (each takes points N×3 in object space) ----
def lock(p):
    body = sd_round_box(p - [0, -0.28, 0], [0.5, 0.4, 0.2], 0.08)
    sh = sd_torus_xy(p - [0, 0.12, 0], 0.3, 0.075)
    sh = np.maximum(sh, -(p[..., 1] - 0.12))  # upper half only
    legs = np.minimum(sd_capsule(p, [-0.3, 0.12, 0], [-0.3, -0.05, 0], 0.075),
                      sd_capsule(p, [0.3, 0.12, 0], [0.3, -0.05, 0], 0.075))
    d = np.minimum(body, np.minimum(sh, legs))
    hole = np.minimum(length(p - [0, -0.2, 0.2]) - 0.075,
                      sd_round_box(p - [0, -0.36, 0.2], [0.032, 0.12, 0.1], 0.01))
    return np.maximum(d, -hole)


def revoke(p):
    ang = np.arctan2(p[..., 1], p[..., 0])
    ring = sd_torus_xy(p, 0.45, 0.085)
    gap = (ang > 0.35) & (ang < 1.35)  # open segment
    ring = np.where(gap, 10.0, ring)
    # arrowhead at the end of the gap (angle 1.35), pointing along the tangent
    a = 1.35
    tip = np.array([0.45 * math.cos(a), 0.45 * math.sin(a), 0])
    t = np.array([-math.sin(a), math.cos(a), 0])  # counter-clockwise tangent
    n = np.array([math.cos(a), math.sin(a), 0])
    q = p - tip
    u = np.sum(q * t, -1)
    v = np.sum(q * n, -1)
    w = q[..., 2]
    # flat triangular prism: base width 0.38, length 0.32, thickness 0.17
    tri = np.maximum(np.abs(v) - (0.19 * (1 - np.clip(u / 0.32, 0, 1))), np.maximum(-u, u - 0.32))
    arrow = np.maximum(tri, np.abs(w) - 0.085) - 0.02
    return smin(ring, arrow, 0.03)


def database(p):
    d = 10.0
    for y in (0.36, 0.0, -0.36):
        d = np.minimum(d, sd_round_cyl(p - [0, y, 0], 0.48, 0.14, 0.05))
    return d


def badge(p):
    disc = sd_round_cyl(rot(p, rot_x(math.pi / 2)), 0.55, 0.09, 0.05)
    rim = sd_torus_xy(p, 0.5, 0.045) - 0.0
    check = np.minimum(sd_capsule(p, [-0.24, 0.0, 0.1], [-0.07, -0.17, 0.1], 0.06),
                       sd_capsule(p, [-0.07, -0.17, 0.1], [0.27, 0.2, 0.1], 0.06))
    return np.minimum(smin(disc, rim, 0.02), check)


def rot(p, m):
    return p @ m.T


SCENES = {
    'permission': (lock, rot_y(-0.55) @ rot_x(0.18)),
    'revocable': (revoke, rot_y(-0.6) @ rot_x(0.35)),
    'offchain': (database, rot_x(0.42) @ rot_y(0.3)),
    'states': (badge, rot_y(-0.5) @ rot_x(0.25)),
}


def render(name):
    f, m = SCENES[name]
    world = lambda pts: f(rot(pts, m.T))
    xs = np.linspace(-1.05, 1.05, RES)
    X, Y = np.meshgrid(xs, -xs)
    ro = np.stack([X, Y, np.full_like(X, 3.0)], -1).reshape(-1, 3)  # orthographic
    rd = np.array([0, 0, -1.0])
    t = np.zeros(len(ro))
    hit = np.zeros(len(ro), bool)
    for _ in range(140):
        pts = ro + rd * t[:, None]
        d = world(pts)
        hit |= d < 1e-3
        t = np.where(hit, t, t + d * 0.9)
        if np.all(hit | (t > 6)):
            break
    pts = ro + rd * t[:, None]
    e = 1e-3
    n = np.stack([world(pts + [e, 0, 0]) - world(pts - [e, 0, 0]),
                  world(pts + [0, e, 0]) - world(pts - [0, e, 0]),
                  world(pts + [0, 0, e]) - world(pts - [0, 0, e])], -1)
    n /= np.maximum(length(n)[:, None], 1e-9)
    L = np.array([-0.5, 0.65, 0.6]); L /= np.linalg.norm(L)
    diff = np.clip(n @ L, 0, 1)
    rim = np.clip(1 - n[:, 2], 0, 1) ** 2.2
    H = (L + [0, 0, 1]); H /= np.linalg.norm(H)
    spec = np.clip(n @ H, 0, 1) ** 40
    shade = 0.06 + 0.75 * diff ** 1.3 + 0.3 * rim + 0.7 * spec
    shade = np.where(hit, np.clip(shade, 0.08, 1), 0).reshape(RES, RES)
    # Cast shadow: a soft ellipse of small dots under the object.
    rows_hit = np.where(hit.reshape(RES, RES).any(1))[0]
    floor = (rows_hit.max() / (RES - 1)) * 2.1 - 1.05 if len(rows_hit) else 0.8
    sy = -(floor) - 0.06
    gauss = 0.16 * np.exp(-((X / 0.62) ** 2 + ((Y - sy) / 0.07) ** 2))
    shade = np.where(shade > 0, shade, gauss)
    # soft floor shadow / glow below objects reads as depth
    img = Image.new('L', (SIZE * 2, SIZE * 2), 0)
    dr = ImageDraw.Draw(img)
    pitch = SPACING * 2
    rows = int(SIZE * 2 / (pitch * 0.866)) + 2
    for j in range(rows):
        y = j * pitch * 0.866
        off = (pitch / 2) if j % 2 else 0
        for i in range(int(SIZE * 2 / pitch) + 2):
            x = i * pitch + off
            gx = int(np.clip(x / (SIZE * 2) * (RES - 1), 0, RES - 1))
            gy = int(np.clip(y / (SIZE * 2) * (RES - 1), 0, RES - 1))
            b = shade[gy, gx]
            if b < 0.03:
                continue
            r = pitch * 0.5 * (b ** 0.6) * 0.92
            dr.ellipse((x - r, y - r, x + r, y + r), fill=255)
    img = img.resize((SIZE, SIZE), Image.LANCZOS)
    rgba = Image.new('RGBA', (SIZE, SIZE), (255, 255, 255, 0))
    rgba.putalpha(img)
    rgba.save(f'{OUT}/trust-{name}.webp', 'WEBP', quality=88, method=6)
    rgba.save(f'{OUT}/preview-{name}.png')
    print(name, 'hit', int(hit.sum()))


for k in (sys.argv[2:] or SCENES):
    render(k)
