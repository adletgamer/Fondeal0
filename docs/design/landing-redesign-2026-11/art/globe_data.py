# Builds an even dot grid on the sphere from world-atlas countries-110m (Natural Earth)
# and flags land, Latin America and Peru for the landing globe.
import json, math, sys
topo = json.load(open(sys.argv[1], encoding='utf-8'))
sx, sy = topo['transform']['scale']; tx, ty = topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    x = y = 0; pts = []
    for dx, dy in a:
        x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)
def arc(i):
    return arcs[i] if i >= 0 else arcs[~i][::-1]
def ring(idx):
    out = []
    for i in idx:
        p = arc(i); out.extend(p if not out else p[1:])
    # unwrap longitudes so rings that cross the antimeridian stay continuous
    fixed = [out[0]]
    for x, y in out[1:]:
        px = fixed[-1][0]
        while x - px > 180: x -= 360
        while x - px < -180: x += 360
        fixed.append((x, y))
    return fixed
LATAM = {'Mexico','Guatemala','Belize','Honduras','El Salvador','Nicaragua','Costa Rica','Panama','Cuba',
 'Dominican Rep.','Haiti','Puerto Rico','Jamaica','Trinidad and Tobago','Bahamas','Colombia','Venezuela','Guyana','Suriname',
 'Ecuador','Peru','Bolivia','Brazil','Paraguay','Chile','Argentina','Uruguay','Falkland Is.'}
countries = []
for g in topo['objects']['countries']['geometries']:
    name = g['properties'].get('name')
    polys = g['arcs'] if g['type'] == 'MultiPolygon' else ([g['arcs']] if g['type'] == 'Polygon' else [])
    rings = [[ring(r) for r in poly] for poly in polys]
    xs = [p[0] for poly in rings for r in poly for p in r]; ys = [p[1] for poly in rings for r in poly for p in r]
    if not xs: continue
    countries.append((name, rings, (min(xs), max(xs), min(ys), max(ys))))
def inside(r, x, y):
    c = False; n = len(r)
    for i in range(n):
        x1, y1 = r[i]; x2, y2 = r[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c
def which(lon, lat):
    for name, rings, (a, b, c, d) in countries:
        if name == 'Antarctica': continue
        for L in (lon, lon - 360, lon + 360):
            if not (a <= L <= b and c <= lat <= d): continue
            for poly in rings:
                if inside(poly[0], L, lat) and not any(inside(h, L, lat) for h in poly[1:]):
                    return name
    return None
STEP = float(sys.argv[3]) if len(sys.argv) > 3 else 2.0
rows = []; tot = {'all': 0, 'land': 0, 'latam': 0, 'peru': 0}
lat = 90 - STEP / 2
def hexs(bits):
    return ''.join('%x' % int(''.join(bits[i:i + 4]).ljust(4, '0'), 2) for i in range(0, len(bits), 4))
while lat > -90:
    n = max(1, round(360 * math.cos(math.radians(lat)) / STEP))
    kind = []
    for i in range(n):
        lon = -180 + (i + 0.5) * 360 / n
        name = which(lon, lat) if lat > -60 else None
        k = 0 if not name else (3 if name == 'Peru' else 2 if name in LATAM else 1)
        kind.append(k); tot['all'] += 1
        tot['land'] += k > 0; tot['latam'] += k >= 2; tot['peru'] += k == 3
    # two bit-planes: land (k>0) and highlight (k>=2), plus Peru (k==3)
    rows.append((round(lat, 2), n, hexs(['1' if k else '0' for k in kind]),
                 hexs(['1' if k >= 2 else '0' for k in kind]), hexs(['1' if k == 3 else '0' for k in kind])))
    lat -= STEP
with open(sys.argv[2], 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Generated from world-atlas@2.0.2 countries-110m (Natural Earth, public domain).\n')
    f.write('// Rows of an even dot grid on the sphere, %g degrees apart:\n' % STEP)
    f.write('// [latitude, dots in row, land bitmask, Latin America bitmask, Peru bitmask], masks in hex.\n')
    f.write('export const GLOBE_STEP = %g;\n' % STEP)
    f.write('export const GLOBE_ROWS: [number, number, string, string, string][] = [\n')
    for r in rows:
        f.write("  [%s, %d, '%s', '%s', '%s'],\n" % r)
    f.write('];\n')
print(tot, len(rows))
