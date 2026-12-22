"""Download the WoWF Guides Barrow Deeps 3D rooms, models, textures and ability art
(used with the author's permission) into the project's public/wowf folder.

usage: python -I fetch_wowf.py <guide.html> <out dir>
"""
import json, os, re, sys, time, urllib.request

BASE = 'https://wowfguides.com/barrow-deeps/'
html_path, out = sys.argv[1], sys.argv[2]
s = open(html_path, encoding='utf-8').read()

def get(rel):
    dest = os.path.join(out, rel.replace('/', os.sep))
    if os.path.exists(dest):
        return dest
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    req = urllib.request.Request(BASE + rel, headers={'User-Agent': 'Mozilla/5.0 AnalyzeForever asset sync'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    open(dest, 'wb').write(data)
    print(f'{len(data):>9}  {rel}')
    time.sleep(0.15)
    return dest

def textures(js, d):
    names = set()
    for m in js.get('m', []):
        for k in ('t', 't2'):
            if m.get(k):
                names.add(m[k])
    for n in names:
        if js.get('tx') and n in js['tx']:
            continue
        get(d + n)

bosses = {}
for m in re.finditer(r"const BOSS=\{", s):
    block = s[m.start():s.find('actors:', m.start())]
    name = re.search(r"name:(['\"])(.+?)\1", block).group(2)
    d = re.search(r"dir:'([^']+)'", block).group(1)
    origin = [float(v) for v in re.search(r"origin:\[([^\]]+)\]", block).group(1).split(',')]
    files = sorted(set(re.findall(r"file:'([^']+\.json)'", block)))
    boss_file = re.search(r"boss:\{file:'([^']+)'", block).group(1)
    bosses[d.split('/')[1]] = {'name': name, 'dir': d, 'origin': origin, 'boss': boss_file, 'files': files}

props = set()
for key, b in bosses.items():
    arena = json.load(open(get(b['dir'] + 'arena.json'), encoding='utf-8'))
    for part in ('wmo', 'platform'):
        if arena.get(part):
            textures(arena[part], b['dir'])
    if arena.get('terrain', {}).get('tex'):
        get(b['dir'] + arena['terrain']['tex'])
    props.update(p['k'] for p in arena.get('props', []))
    for f in b['files']:
        textures(json.load(open(get(b['dir'] + f), encoding='utf-8')), b['dir'])

for k in sorted(props):
    textures(json.load(open(get('3d/props/' + k + '.json'), encoding='utf-8')), '3d/props/')

imgs = set(re.findall(r"['\"](img/[a-z\-]+(?:/[a-z\-]+)?\.(?:jpg|png))['\"]", s))
for kind in ('tank', 'healer', 'melee', 'ranged'):
    imgs.add(f'img/role-{kind}.png')
for rel in sorted(imgs):
    get(rel)

# ability name -> picture, from the tooltip tables
tips = {}
for m in re.finditer(r"LTIPS\((\{.*?\})\)", s):
    try:
        table = json.loads(m.group(1))
    except ValueError:
        continue
    for img, tip in table.items():
        if tip.get('n'):
            tips.setdefault(img.split('/')[1], {})[tip['n']] = img

pins = json.loads(re.search(r"const MAP=(\{.*?\});", s).group(1))['pins']
meta = {'source': BASE, 'bosses': bosses, 'pins': {p['id']: p['at'] for p in pins}, 'abilityArt': tips}
open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8').write(json.dumps(meta, indent=1))
print('bosses', list(bosses), 'props', sorted(props))
