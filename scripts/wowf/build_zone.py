"""Cut the surroundings of each Hyjal Summit room out of the WoWF Guides zone map, so raids that
leave the guide's room still stand on real ground.

The zone map (https://wowfguides.com/hyjal-summit/3d/map/map.json) holds the game's terrain as a
height grid (8.3 yd cells, with holes) draped with the stitched minimap, plus building meshes in two
layers: `top` (above ground) and `under` (the Undergrove and the Rootspire's lower floors).

For each room this writes `3d/<key>/context.json`:
  terrain  the height grid around the room (surface rooms only), cells inside the room left out
  parts    packed meshes of the buildings around it, of the room's own layer
and the textures they use into `3d/hyjalmap/`.

usage: python -I build_zone.py <map.json> <public/wowf dir> <rooms.ts>
"""
import array, base64, json, math, os, re, sys, time, urllib.request

BASE = 'https://wowfguides.com/hyjal-summit/3d/map/'
map_path, out, rooms_path = sys.argv[1], sys.argv[2], sys.argv[3]
TEX_DIR = os.path.join(out, '3d', 'hyjalmap')
REACH = 360          # yards around the pin, enough for the farthest kites seen in logs
UNDER = {'gharalis', 'haunted', 'council', 'nythus'}
MAX_VERTS = 60000    # per part, for 16-bit indices


def dec(b64, code):
    a = array.array(code)
    a.frombytes(base64.b64decode(b64))
    return a


def enc(values, code):
    return base64.b64encode(array.array(code, values).tobytes()).decode()


def get(name):
    dest = os.path.join(TEX_DIR, name)
    if os.path.exists(dest):
        return
    os.makedirs(TEX_DIR, exist_ok=True)
    req = urllib.request.Request(BASE + name, headers={'User-Agent': 'Mozilla/5.0'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
    except Exception as e:  # noqa: BLE001 - a missing texture leaves that material untextured
        print('missing', name, e)
        return
    open(dest, 'wb').write(data)
    print(f'{len(data):>9}  {name}')
    time.sleep(0.1)


# Room pins and sizes from rooms.ts (the pins there are the ones checked against logs).
src = open(rooms_path, encoding='utf-8').read()
rooms = {}
for m in re.finditer(r"key:'(\w+)'[^\n]*?pin:\[([-\d.]+),([-\d.]+),([-\d.]+)\], radius:(\d+)", src):
    if "HYJAL" in src[m.start():m.start() + 400]:
        rooms[m.group(1)] = ([float(m.group(i)) for i in (2, 3, 4)], int(m.group(5)))

mp = json.load(open(map_path, encoding='utf-8'))
q, c0, tr = mp['q'], mp['centre'], mp['terrain']
chunks = []
for ch in mp['chunks']:
    p = dec(ch['p'], 'h')
    P = [p[i] * q[i % 3] + q[3 + i % 3] for i in range(len(p))]
    chunks.append((ch, P, dec(ch['u'], 'h'), dec(ch['c'], 'B')))
NR, NC, S = tr['nr'], tr['nc'], tr['s']
H = dec(tr['h'], 'h')
HOLE = dec(tr['hole'], 'B')
height = [H[k] * tr['hq'][0] + tr['hq'][1] for k in range(NR * NC)]


def in_hole(x, z):
    fj, fi = (x - tr['x0']) / S, (z - tr['z0']) / S
    if not (0 <= fj < NC - 1 and 0 <= fi < NR - 1):
        return False
    g = int(fi) * (NC - 1) + int(fj)
    return bool(HOLE[g >> 3] & (128 >> (g & 7)))


def ground(x, z):
    """Terrain height at map-local x, z (bilinear), or None off the grid."""
    fj, fi = (x - tr['x0']) / S, (z - tr['z0']) / S
    if not (0 <= fj < NC - 1 and 0 <= fi < NR - 1):
        return None
    j, i = int(fj), int(fi)
    g = i * (NC - 1) + j
    if HOLE[g >> 3] & (128 >> (g & 7)):
        return None  # heights under a hole are not the ground; a building fills it
    u, v = fj - j, fi - i
    k = i * NC + j
    return (height[k] * (1 - u) + height[k + 1] * u) * (1 - v) + (height[k + NC] * (1 - u) + height[k + NC + 1] * u) * v


used = set()
for key, ((east, north, up), radius) in sorted(rooms.items()):
    arena = json.load(open(os.path.join(out, '3d', key, 'arena.json'), encoding='utf-8'))
    R = (arena.get('terrain') or {}).get('R', radius)
    # map-local = (east - c0.east, up - c0.up, -(north - c0.north)); room-local = map-local - pin-local
    px, py, pz = east - c0['east'], up - c0['up'], -(north - c0['north'])
    if key in UNDER:
        # The underground rooms sit in caves whose pieces float apart once cut, and raids stay in those rooms.
        stale = os.path.join(out, '3d', key, 'context.json')
        if os.path.exists(stale):
            os.remove(stale)
        continue
    result = {'tex': '3d/hyjalmap/'}

    # ---- terrain: grid cells within reach, leaving out those the room's own disc covers
    j0 = max(0, math.floor((px - REACH - tr['x0']) / S)); j1 = min(NC - 1, math.ceil((px + REACH - tr['x0']) / S))
    i0 = max(0, math.floor((pz - REACH - tr['z0']) / S)); i1 = min(NR - 1, math.ceil((pz + REACH - tr['z0']) / S))
    if j1 - j0 >= 2 and i1 - i0 >= 2:
        nr, nc = i1 - i0 + 1, j1 - j0 + 1
        hs = [height[(i0 + i) * NC + j0 + j] - py for i in range(nr) for j in range(nc)]
        lo, hi = min(hs), max(hs)
        hq = [max(hi - lo, 1e-3) / 65534, (hi + lo) / 2]
        holes = bytearray((nr - 1) * (nc - 1))
        for i in range(nr - 1):
            for j in range(nc - 1):
                g = (i0 + i) * (NC - 1) + j0 + j
                corners = [(tr['x0'] + (j0 + j + dj) * S - px, tr['z0'] + (i0 + i + di) * S - pz) for di in (0, 1) for dj in (0, 1)]
                inside = all(math.hypot(x, z) < R - 1 for x, z in corners)
                if HOLE[g >> 3] & (128 >> (g & 7)) or inside:
                    holes[i * (nc - 1) + j] = 1
        result['terrain'] = {
            'x0': tr['x0'] + j0 * S - px, 'z0': tr['z0'] + i0 * S - pz, 's': S, 'nr': nr, 'nc': nc,
            'hq': hq, 'h': enc([round((h - hq[1]) / hq[0]) for h in hs], 'h'),
            'hole': enc(holes, 'B'),
            # where this crop sits on the whole-zone ground picture
            'uv': [j0 / (NC - 1), i0 / (NR - 1), (nc - 1) / (NC - 1), (nr - 1) / (NR - 1)],
            'tex': 'ground.jpg',
        }

    # ---- buildings of the room's layer, outside its disc, not towering over the raid
    parts, verts, uvs, cols, mats, remap = [], [], [], [], {}, {}

    def flush():
        global verts, uvs, cols, mats, remap
        if not verts:
            return
        lo = [min(verts[i::3]) for i in range(3)]
        hi = [max(verts[i::3]) for i in range(3)]
        qs = [max(hi[i] - lo[i], 1e-3) / 65534 for i in range(3)]
        qo = [(hi[i] + lo[i]) / 2 for i in range(3)]
        us = max(max((abs(v) for v in uvs), default=0), 1e-3) / 32767
        parts.append({
            'q': qs + qo, 'p': enc([max(-32767, min(32767, round((verts[i] - qo[i % 3]) / qs[i % 3]))) for i in range(len(verts))], 'h'),
            'us': us, 'u': enc([round(v / us) for v in uvs], 'h'), 'c': enc(cols, 'B'),
            'm': [{'t': t, 'i': enc(i, 'H')} for t, i in sorted(mats.items())],
        })
        used.update(mats)
        verts, uvs, cols, mats, remap = [], [], [], {}, {}

    for ci, (ch, P, U, C) in enumerate(chunks):
        # The underground layer is taken only where the terrain has a hole (cave mouths), so it is not a void.
        below = ch.get('layer') == 'under'
        for m in ch['m']:
            idx = dec(m['i'], 'H')
            for t in range(0, len(idx), 3):
                tri = idx[t:t + 3]
                xs = [P[v * 3] - px for v in tri]
                ys = [P[v * 3 + 1] - py for v in tri]
                zs = [P[v * 3 + 2] - pz for v in tri]
                cx, cz = sum(xs) / 3, sum(zs) / 3
                if abs(cx) > REACH or abs(cz) > REACH or math.hypot(cx, cz) < R - 1.5:
                    continue
                if below:
                    if not in_hole(cx + px, cz + pz):
                        continue
                else:
                    g = ground(cx + px, cz + pz)
                    # Canopies and roofs far above the ground would hide the raid from above.
                    if g is not None and min(ys) > g - py + 30:
                        continue
                if len(verts) // 3 + 3 > MAX_VERTS:
                    flush()
                keep = []
                for v in tri:
                    k = (ci, v)
                    if k not in remap:
                        remap[k] = len(verts) // 3
                        verts += [P[v * 3] - px, P[v * 3 + 1] - py, P[v * 3 + 2] - pz]
                        uvs += [U[v * 2] * ch['us'], U[v * 2 + 1] * ch['us']]
                        cols += [C[v * 3], C[v * 3 + 1], C[v * 3 + 2]]
                    keep.append(remap[k])
                mats.setdefault(m['t'], []).extend(keep)
    flush()
    result['parts'] = parts
    if not parts and 'terrain' not in result:
        print(key, 'nothing on the zone map here')
        continue
    path = os.path.join(out, '3d', key, 'context.json')
    open(path, 'w', encoding='utf-8').write(json.dumps(result, separators=(',', ':')))
    print(key, 'terrain' if 'terrain' in result else 'no terrain', len(parts), 'parts', os.path.getsize(path), 'bytes')

for t in sorted(used | {tr['tex']}):
    get(t)
for name in os.listdir(TEX_DIR):
    if name not in used and name != tr['tex']:
        os.remove(os.path.join(TEX_DIR, name))
