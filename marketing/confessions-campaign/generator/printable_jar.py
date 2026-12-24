"""Printable Quick Question Jar labels: A4 at 300dpi (PDF + preview JPG)."""
from social import *
import math

A4 = (2480, 3508)
TAPE, INK, SOFT = (238, 222, 180), C['saddle'], C['wood_d']


def dashed_rect(d, x0, y0, x1, y1, col, dash=26, gap=16, w=4):
    for x in range(int(x0), int(x1), dash + gap):
        d.line([x, y0, min(x + dash, x1), y0], fill=col, width=w); d.line([x, y1, min(x + dash, x1), y1], fill=col, width=w)
    for y in range(int(y0), int(y1), dash + gap):
        d.line([x0, y, x0, min(y + dash, y1)], fill=col, width=w); d.line([x1, y, x1, min(y + dash, y1)], fill=col, width=w)


def scissors(d, x, y, col):
    d.ellipse([x - 22, y - 30, x + 2, y - 6], outline=col, width=5)
    d.ellipse([x - 22, y + 6, x + 2, y + 30], outline=col, width=5)
    d.line([x, y - 10, x + 46, y + 14], fill=col, width=5); d.line([x, y + 10, x + 46, y - 14], fill=col, width=5)


def label(pg, d, x, y, w, h):
    d.rectangle([x, y, x + w, y + h], fill=TAPE)
    d.rectangle([x + 22, y + 22, x + w - 22, y + h - 22], outline=INK, width=5)
    cx = x + w / 2
    f1 = font('sans_xbold', 170)
    d.text((cx - text_w('£1 PER', f1) / 2, y + 60), '£1 PER', font=f1, fill=INK)
    trk(d, cx, y + 265, 'QUICK QUESTION', font('sans_xbold', 64), INK, 6)
    d.line([x + 120, y + 375, x + w - 120, y + 375], fill=INK, width=3)
    fr = font('sans_semi', 40)
    for i, s in enumerate(['£2 after 9pm', '£1 for asking if it counts']):
        d.text((cx - text_w(s, fr) / 2, y + 400 + i * 58), s, font=fr, fill=SOFT)
    s = 'Payable on asking. No exceptions.'
    d.text((cx - text_w(s, font('serif_it', 40)) / 2, y + 540), s, font=font('serif_it', 40), fill=SOFT)
    lg = logo('forest', 150); pg.paste(lg, (int(cx - lg.width / 2), int(y + h - lg.height - 50)), lg)


def topper(pg, d, cx, cy, r):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=TAPE)
    d.ellipse([cx - r + 22, cy - r + 22, cx + r - 22, cy + r - 22], outline=INK, width=5)
    f = font('sans_xbold', 150); d.text((cx - text_w('£1', f) / 2, cy - 150), '£1', font=f, fill=INK)
    trk(d, cx, cy + 40, 'PER QUICK', font('sans_xbold', 46), INK, 5)
    trk(d, cx, cy + 98, 'QUESTION', font('sans_xbold', 46), INK, 5)
    trk(d, cx, cy + 175, 'PAY HERE', font('sans_bold', 30), SOFT, 5)


def sheet():
    pg = Image.new('RGB', A4, C['white']); d = ImageDraw.Draw(pg)
    guide = C['stone']
    trk(d, 1240, 140, 'THE QUICK QUESTION JAR · PRINTABLE LABELS', font('sans_bold', 40), C['forest'], 5)
    w, h, gx = 1060, 760, 120
    for r in range(2):
        for c in range(2):
            x, y = 120 + c * (w + gx), 260 + r * (h + 110)
            dashed_rect(d, x - 30, y - 30, x + w + 30, y + h + 30, guide)
            label(pg, d, x, y, w, h)
    scissors(d, 60, 230, guide)
    trk(d, 1240, 2010, 'LID TOPPERS', font('sans_bold', 34), C['forest'], 5)
    rr = 340
    for i in range(3):
        cx, cy = 450 + i * 790, 2440
        for k in range(0, 360, 6):  # dashed circle cut guide
            a0, a1 = math.radians(k), math.radians(k + 3.5)
            d.arc([cx - rr - 26, cy - rr - 26, cx + rr + 26, cy + rr + 26], k, k + 3.5, fill=guide, width=4)
        topper(pg, d, cx, cy, rr)
    steps = ['1. Print at 100% (no “fit to page”) on sticker paper or plain paper.',
             '2. Cut along the dashed lines. Tape a label to any clean jam jar.',
             '3. Put it somewhere the liveries can see it. Point at it a lot.',
             '4. Post a photo and tag us. We’ll share the best jars.']
    fs = font('sans_semi', 40)
    for i, s in enumerate(steps): d.text((160, 2930 + i * 62), s, font=fs, fill=C['ink'])
    s = 'Livery Yard Owner Confessions, by Hoof & Home.'
    d.text((1240 - text_w(s, font('serif_it', 38)) / 2, 3330), s, font=font('serif_it', 38), fill=C['muted'])
    return pg


if __name__ == '__main__':
    import math  # noqa
    os.makedirs(f'{OUT}/printables', exist_ok=True)
    pg = sheet()
    pg.save(f'{OUT}/printables/jar-label-quick-question-A4.pdf', resolution=300)
    pg.resize((1240, 1754), Image.LANCZOS).save(f'{OUT}/printables/jar-label-quick-question-preview.jpg', quality=92)
    print('ok')
