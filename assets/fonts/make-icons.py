#!/usr/bin/env python3
"""Makes HoofHomeIcons.ttf, the app's icons, and src/components/icons.ts, their names.

Most are from Phosphor (https://phosphoricons.com, MIT licence in Phosphor-LICENSE.txt), cut down to the ones the app uses.
The horse is the one in the logo, and the horseshoe and the jump are drawn here.

To add one, put it in ICONS and run this again:

    npm pack @phosphor-icons/web@2.1.2 && tar xzf phosphor-icons-web-2.1.2.tgz   # somewhere outside this folder
    pip install fonttools numpy scipy pillow potracer
    python3 assets/fonts/make-icons.py path/to/package/src
"""
import re
import sys
from pathlib import Path

import numpy as np
import potrace
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from PIL import Image
from scipy import ndimage as nd

HERE = Path(__file__).resolve().parent
PHOSPHOR = Path(sys.argv[1])

# The app's name for it, and Phosphor's. A name with a star is drawn below.
ICONS = {
    'activity': 'pulse',
    'alert-circle': 'warning-circle',
    'alert-triangle': 'warning',
    'arena': '*jump',
    'arrow-down': 'arrow-down',
    'arrow-right': 'arrow-right',
    'arrow-up': 'arrow-up',
    'award': 'medal',
    'bar-chart-2': 'chart-bar',
    'barn': 'barn',
    'bell': 'bell-simple',
    'book-open': 'book-open',
    'calendar': 'calendar-blank',
    'camera': 'camera',
    'check': 'check',
    'check-circle': 'check-circle',
    'check-square': 'list-checks',
    'champagne': 'champagne',
    'chevron-down': 'caret-down',
    'chevron-left': 'caret-left',
    'chevron-right': 'caret-right',
    'chevron-up': 'caret-up',
    'clipboard': 'clipboard-text',
    'clock': 'clock',
    'coins': 'coins',
    'copy': 'copy',
    'credit-card': 'credit-card',
    'door': 'door-open',
    'download': 'download-simple',
    'droplet': 'drop',
    'edit-2': 'pencil-simple',
    'edit-3': 'note-pencil',
    'extras': 'basket',
    'eye': 'eye',
    'eye-off': 'eye-slash',
    'farrier': '*horseshoe',
    'feed': 'grains',
    'field': 'tree',
    'file': 'file',
    'file-plus': 'file-plus',
    'file-text': 'file-text',
    'flag': 'flag-pennant',
    'gift': 'gift',
    'help-circle': 'question',
    'home': 'house-simple',
    'horse': '*mark',
    'id-card': 'identification-card',
    'image': 'image',
    'inbox': 'tray',
    'info': 'info',
    'key': 'key',
    'layers': 'stack',
    'lesson': 'graduation-cap',
    'link': 'link-simple',
    'list': 'list-bullets',
    'lock': 'lock-simple',
    'log-out': 'sign-out',
    'mail': 'envelope-simple',
    'map-pin': 'map-pin',
    'megaphone': 'megaphone-simple',
    'menu': 'list',
    'message-circle': 'chat-circle',
    'minus': 'minus',
    'minus-circle': 'minus-circle',
    'moon': 'moon',
    'more-horizontal': 'dots-three',
    'more-vertical': 'dots-three-vertical',
    'move': 'arrows-out-cardinal',
    'palette': 'palette',
    'phone': 'phone',
    'pin': 'push-pin',
    'plus': 'plus',
    'plus-circle': 'plus-circle',
    'plus-square': 'plus-square',
    'printer': 'printer',
    'receipt': 'receipt',
    'refresh-cw': 'arrows-clockwise',
    'repeat': 'repeat',
    'rotate-ccw': 'arrow-counter-clockwise',
    'rug': 'coat-hanger',
    'scissors': 'scissors',
    'search': 'magnifying-glass',
    'send': 'paper-plane-tilt',
    'service-bell': 'call-bell',
    'settings': 'gear-six',
    'share': 'export',
    'shield': 'shield-check',
    'slash': 'prohibit',
    'sliders': 'sliders-horizontal',
    'smartphone': 'device-mobile',
    'smile': 'smiley',
    'snowflake': 'snowflake',
    'star': 'star',
    'sun': 'sun',
    'sunrise': 'sun-horizon',
    'sunset': 'moon-stars',
    'syringe': 'syringe',
    'tag': 'tag',
    'trash-2': 'trash-simple',
    'unlock': 'lock-simple-open',
    'upload': 'upload-simple',
    'user': 'user',
    'user-plus': 'user-plus',
    'user-x': 'user-minus',
    'users': 'users',
    'vet': 'first-aid',
    'wifi': 'wifi-high',
    'wifi-off': 'wifi-slash',
    'wrench': 'wrench',
    'x': 'x',
    'x-circle': 'x-circle',
    'x-square': 'x-square',
}
# These also come solid, for the page you're on in the menu.
SOLID = ['sun', 'home', 'horse', 'calendar', 'message-circle', 'receipt', 'user', 'star', 'credit-card']
# Fine lines when they're big, and firmer ones when they're small, so they can still be made out.
LIGHT, REGULAR, FILL, HORSE = 0xE000, 0xE200, 0xE400, 0xE600

EM = 1000
N = 1024  # the drawings below are done this big, on Phosphor's 256 x 256 grid
K = N / 256
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / K + 0.5 / K


# ---------- Drawing ----------


def segment(ax, ay, bx, by):
    """How far every point is from a straight line."""
    dx, dy = bx - ax, by - ay
    t = np.clip(((xx - ax) * dx + (yy - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(xx - ax - t * dx, yy - ay - t * dy)


def edge(mask, w):
    """A line along the edge of a shape."""
    away = np.where(mask, nd.distance_transform_edt(mask), nd.distance_transform_edt(~mask)) / K
    return away <= w / 2


def arch(left, top, right, bottom):
    r, cx = (right - left) / 2, (left + right) / 2
    return ((xx >= left) & (xx <= right) & (yy >= top + r) & (yy <= bottom)) | (
        (np.hypot(xx - cx, yy - (top + r)) <= r) & (yy <= top + r)
    )


def logo_horse(s=8):
    """The horse in the logo, solid: the space inside its outline, and half the thickness of the outline."""
    a = Image.open(HERE.parent / 'mark-forest.png').split()[3]
    big = np.array(a.resize((a.width * s, a.height * s), Image.LANCZOS)) > 127
    spaces, _ = nd.label(~big)
    body = spaces == spaces[200 * s, 80 * s]
    return nd.distance_transform_edt(~body) / s <= 5, s


HORSE_SHAPE, HORSE_SCALE = logo_horse()


def horse(scale, ox, oy, smooth=0):
    k = scale * K / HORSE_SCALE
    im = Image.fromarray((HORSE_SHAPE * 255).astype('uint8'))
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out = Image.new('L', (N, N), 0)
    out.paste(im, (round(ox * K), round(oy * K)))
    f = np.array(out).astype(np.float32)
    return (nd.gaussian_filter(f, smooth * K) if smooth else f) > 127


def mark(w, solid=False):
    """The logo: a horse looking out of its stable."""
    scale, left, top = 180 / 298, 38, 36
    right, bottom = left + 180, top + 300 * scale
    ox, oy = left - 5 * scale, top - 5 * scale
    door = arch(left - w / 2, top - w / 2, right + w / 2, bottom + w / 2)
    if solid:
        return door & ~horse(scale, ox, oy)
    h = horse(scale, ox, oy) & arch(left, top, right, bottom)
    return edge(arch(left, top, right, bottom), w) | (edge(h, w) & door)


def horseshoe(w):
    cx, cy, rx, ry = 128, 122, 66, 72
    at = lambda a: (cx + rx * np.sin(a), cy - ry * np.cos(a) * (1 if np.cos(a) > 0 else 1.12))
    points = [at(a) for a in np.linspace(-2.42, 2.42, 150)]
    near = np.full((N, N), 1e9, np.float32)
    for (a, b), (c, d) in zip(points, points[1:]):
        near = np.minimum(near, segment(a, b, c, d))
    m = edge(near <= 21, w)
    for a in (-1.8, -1.05, 1.05, 1.8):
        x, y = at(a)
        m |= np.hypot(xx - x, yy - y) <= w * 0.6
    return m


def jump(w):
    m = np.zeros((N, N), bool)
    for x in (48, 208):
        m |= segment(x, 60, x, 200) <= w / 2
        m |= segment(x - 16, 200, x + 16, 200) <= w / 2
    for y in (90, 124, 158):
        m |= segment(48, y, 208, y) <= w / 2
    return m


DRAWN = {'*mark': mark, '*horseshoe': horseshoe, '*jump': jump}


# ---------- Turning them into letters ----------


def trace(mask):
    """A drawing as a letter."""
    pen = TTGlyphPen(None)
    out = Cu2QuPen(pen, max_err=0.6, reverse_direction=True)
    f = EM / N
    pt = lambda p: (p.x * f, EM - p.y * f)
    # It traces the dark parts of a picture.
    picture = Image.fromarray(np.where(mask, 0, 255).astype('uint8'))
    for curve in potrace.Bitmap(picture).trace(turdsize=12, alphamax=1.1, opttolerance=0.4):
        out.moveTo(pt(curve.start_point))
        for s in curve.segments:
            if s.is_corner:
                out.lineTo(pt(s.c))
                out.lineTo(pt(s.end_point))
            else:
                out.curveTo(pt(s.c1), pt(s.c2), pt(s.end_point))
        out.closePath()
    return pen.glyph()


def phosphor(weight):
    css = (PHOSPHOR / weight / 'style.css').read_text()
    codes = dict(re.findall(r'\.ph(?:-\w+)?\.ph-([a-z0-9-]+):before \{\s*content: "\\([0-9a-f]+)"', css))
    font = TTFont(next((PHOSPHOR / weight).glob('*.ttf')))
    letters, names = font.getGlyphSet(), font.getBestCmap()
    k = EM / font['head'].unitsPerEm
    # Theirs sit below the line a little; here every icon fills its own square.
    down = -font['hhea'].descent * k

    def get(name):
        pen = TTGlyphPen(None)
        letters[names[int(codes[name], 16)]].draw(TransformPen(pen, (k, 0, 0, k, 0, down)))
        return pen.glyph()

    return get


glyphs, cmap = {'.notdef': TTGlyphPen(None).glyph()}, {}


def add(name, code, glyph):
    glyphs[name] = glyph
    cmap[code] = name


for base, weight, line in ((LIGHT, 'light', 12), (REGULAR, 'regular', 16)):
    get = phosphor(weight)
    for i, (name, theirs) in enumerate(ICONS.items()):
        add(f'{name}.{weight}', base + i, trace(DRAWN[theirs](line)) if theirs[0] == '*' else get(theirs))
get = phosphor('fill')
for i, name in enumerate(ICONS):
    if name in SOLID:
        add(f'{name}.fill', FILL + i, trace(mark(12, solid=True)) if name == 'horse' else get(ICONS[name]))
# The horse by itself, standing on the bottom of its square: its picture until there's a photo.
add('horse', HORSE, trace(horse(236 / 300, -6, 258 - 304 * 236 / 300, smooth=0.6)))

font = FontBuilder(EM, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap(cmap)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics({n: (EM, 0) for n in glyphs})
font.setupHorizontalHeader(ascent=EM, descent=0)
font.setupNameTable({'familyName': 'HoofHomeIcons', 'styleName': 'Regular', 'psName': 'HoofHomeIcons'})
font.setupOS2(sTypoAscender=EM, sTypoDescender=0, sTypoLineGap=0, usWinAscent=EM, usWinDescent=0)
font.setupPost(keepGlyphNames=False)
font.font['hmtx'].metrics = {n: (EM, getattr(glyphs[n], 'xMin', 0) if glyphs[n].numberOfContours else 0) for n in glyphs}
font.save(HERE / 'HoofHomeIcons.ttf')

names = '\n'.join(f"  '{n}'," for n in ICONS)
solid = ', '.join(f"'{n}'" for n in ICONS if n in SOLID)
(HERE.parents[1] / 'src/components/icons.ts').write_text(f"""// Made by assets/fonts/make-icons.py, with the letters they stand for in HoofHomeIcons.ttf. To add one, change that.

export const ICONS = [
{names}
] as const;

/** These also come solid, for the page you're on in the menu. */
export const SOLID: readonly (typeof ICONS)[number][] = [{solid}];

/** Where each sort starts in the font: fine lines, firmer lines for small sizes, solid, and the horse for its picture. */
export const LIGHT = 0x{LIGHT:x};
export const REGULAR = 0x{REGULAR:x};
export const FILL = 0x{FILL:x};
export const HORSE = 0x{HORSE:x};
""")
print(len(ICONS), 'icons,', (HERE / 'HoofHomeIcons.ttf').stat().st_size, 'bytes')
