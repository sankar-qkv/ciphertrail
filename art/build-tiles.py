"""Packs the tiles the world uses into src/tiles.js.
Usage: python art/build-tiles.py <folder of the unzipped art pack>      (needs Pillow)
"""
import base64, json, pathlib, sys
from PIL import Image

pack = pathlib.Path(sys.argv[1])
sheet = Image.open(pack / "Tileset/Tileset.png").convert("RGBA")
block = lambda x, y, w=1, h=1: [(x + i, y + j) for j in range(h) for i in range(w)]
HOUSES = [c for y in (0, 6, 12, 18) for c in block(19, y, 8, 5)]
WANTED = (block(0, 0, 7) + block(5, 1, 2) + block(0, 1, 5, 3) + block(5, 2, 1, 2) + block(0, 5, 4, 3)
          + block(7, 0, 5, 3) + block(16, 3, 3, 3) + block(0, 28, 4) + block(3, 29) + block(0, 29, 3, 2)
          + block(7, 8, 2, 3) + HOUSES)
WANTED = [c for c in dict.fromkeys(WANTED)]

# The pack's grass is neon; this is a calmer green. Tiles with grass behind them match too.
SOFT = {}
for (r, g, b, a) in set(sheet.crop((0, 0, 16, 16)).getdata()):
    SOFT[(r, g, b)] = (round(r * .5 + 62), round(g * .8 + 26), round(b * .75 + 34))

for (r, g, b, a) in set(sheet.crop((80, 0, 112, 32)).getdata()):
    SOFT.setdefault((r, g, b), (round(r * .7 + 30), round(g * .72 + 14), round(b * .8 + 28)))

palette = {None: 0}
def index(p):
    key = None if p[3] < 128 else SOFT.get(p[:3], p[:3])
    return palette.setdefault(key, len(palette))

def clear_corners(im):
    """Makes the cream ground around a house transparent, working in from the tile's edge."""
    px = im.load()
    ground = lambda p: p[3] and p[0] > 215 and p[1] > 195 and 170 < p[2] < 235 and p[0] - p[2] > 12
    todo = [(i, j) for i in range(16) for j in range(16) if i in (0, 15) or j in (0, 15)]
    while todo:
        i, j = todo.pop()
        if 0 <= i < 16 and 0 <= j < 16 and ground(px[i, j]):
            px[i, j] = (0, 0, 0, 0)
            todo += [(i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)]
    return im

data = bytearray()
for (x, y) in WANTED:
    im = sheet.crop((x * 16, y * 16, x * 16 + 16, y * 16 + 16))
    if (x, y) in HOUSES or (x, y) in block(7, 8, 2, 3):
        im = clear_corners(im)
    data += bytes(index(p) for p in im.getdata())
PEOPLE = {"hero": 3, "ada": 7, "ben": 8, "cho": 11}  # characters are 4 x 4 frames of 16 x 20
people = bytearray()
for n in PEOPLE.values():
    im = Image.open(pack / f"Characters/Character {n}.png").convert("RGBA")
    for row in range(4):
        for col in range(4):
            people += bytes(index(p) for p in im.crop((col * 16, row * 20, col * 16 + 16, row * 20 + 20)).getdata())
assert len(palette) <= 256
colours = [0 if c is None else c[0] << 16 | c[1] << 8 | c[2] for c in palette]
out = pathlib.Path(__file__).parent.parent / "src/tiles.js"
out.write_text(f"""// Made by art/build-tiles.py. Art by isaiah658, CC0 (see README).
// One byte per pixel, pointing into COLOURS; 0 is transparent. Tiles are 16x16, named by
// their place in the original sheet. People are 16 frames of 16x20: down, up, left, right.
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const COLOURS = {json.dumps(colours)};
const NAMES = {json.dumps(' '.join(f'{x},{y}' for x, y in WANTED))}.split(' ');
const DATA = bytes('{base64.b64encode(data).decode()}');
export const TILES = Object.fromEntries(NAMES.map((n, i) => [n, DATA.subarray(i * 256, i * 256 + 256)]));
const FOLK = bytes('{base64.b64encode(people).decode()}');
export const PEOPLE = Object.fromEntries({json.dumps(list(PEOPLE))}.map((n, i) => [n, FOLK.subarray(i * 5120, i * 5120 + 5120)]));
""", encoding="utf8", newline="\n")
print(len(WANTED), "tiles,", len(palette), "colours,", out.stat().st_size // 1024, "KB")
