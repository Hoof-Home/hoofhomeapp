"""New Year cards (feed 1080x1350 and story 1080x1920)."""
import math, random
from social import *

DIR = os.path.join(OUT, 'seasonal')

CARDS = {
    'nye': dict(dark=True, date='31 DEC', eyebrow='NEW YEAR’S EVE CONFESSION',
                main='My New Year’s Eve plans: fireworks at midnight. Me in the yard in a head torch until 2am.',
                sub='Happy New Year to the horses. They won’t say it back.'),
    'nyd': dict(dark=False, date='1 JAN', eyebrow='NEW YEAR’S DAY CONFESSION',
                main='My New Year’s resolution: no more answering messages after 9pm.',
                sub='Lasted until 9.04pm. “Quick question…”'),
    'first-question': dict(dark=True, date='1 JAN · 00:03', eyebrow='FIRST CONFESSION OF 2027',
                main='The first “quick question” of 2027 arrived at 00:03.',
                sub='The fireworks hadn’t finished. +£1 in the jar.'),
    'resolutions': dict(dark=False, date='JANUARY', eyebrow='YARD OWNER RESOLUTIONS 2027',
                main='This year I will:',
                items=['Drink a cup of tea while it’s still hot', 'Take an actual day off',
                       'Stop typing “No problem at all!”', 'Invoice for every single extra',
                       'Not read the yard WhatsApp in bed'],
                sub='Progress so far: 0 out of 5.'),
    'dry-january': dict(dark=False, bg='oat', deco='frost', date='JANUARY', eyebrow='JANUARY CONFESSION',
                main='Everyone’s doing Dry January. So am I. The water troughs froze on the 2nd.',
                sub='Breaking the ice at 6am. Every. Single. Morning.'),
}
NAMES = {'nye': 'new-years-eve', 'nyd': 'new-years-day'}


def flake(d, cx, cy, r, col):
    for i in range(3):
        a = math.pi * i / 3
        d.line([cx - r * math.cos(a), cy - r * math.sin(a), cx + r * math.cos(a), cy + r * math.sin(a)], fill=col, width=4)


def burst(d, cx, cy, r, col, rays=14, seed=0):
    rng = random.Random(seed)
    for i in range(rays):
        a = 2 * math.pi * i / rays + rng.uniform(-0.08, 0.08)
        r0, r1 = r * 0.35, r * rng.uniform(0.85, 1.0)
        d.line([cx + r0 * math.cos(a), cy + r0 * math.sin(a), cx + r1 * math.cos(a), cy + r1 * math.sin(a)], fill=col, width=5)
        e = r1 + 14
        d.ellipse([cx + e * math.cos(a) - 5, cy + e * math.sin(a) - 5, cx + e * math.cos(a) + 5, cy + e * math.sin(a) + 5], fill=col)


def card(key, h):
    c = CARDS[key]; dark = c['dark']
    im, d = canvas(C['forest'] if dark else C[c.get('bg', 'linen')], 1080, h)
    fg = C['cream'] if dark else C['ink']
    acc = C['taupe'] if dark else C['saddle']
    top = 0 if h == 1350 else 220
    if dark:
        burst(d, 130, top + 120, 80, C['gold'], seed=1)
        burst(d, 960, top + 180, 62, C['gold_d'], rays=12, seed=2)
        burst(d, 150, top + 1010, 55, C['gold_d'], rays=10, seed=3)
    elif c.get('deco') == 'frost':
        rng = random.Random(4)
        for _ in range(400):
            x, y = rng.uniform(50, 1030), rng.uniform(top + 50, top + 1090)
            if 110 < x < 970 and top + 60 < y < top + 1110: continue
            flake(d, x, y, rng.uniform(10, 22), rng.choice([C['white'], C['stone'], C['taupe']]))
    else:
        rng = random.Random(9)
        for _ in range(220):
            x, y = rng.uniform(60, 1020), rng.uniform(top + 60, top + 1080)
            if 110 < x < 970 and top + 60 < y < top + 1110: continue
            s = rng.uniform(6, 13)
            d.rounded_rectangle([x, y, x + s * 2, y + s], radius=3, fill=rng.choice([C['gold'], C['saddle'], C['forest_soft']]))
    trk(d, 540, top + 110, c['eyebrow'], font('sans_bold', 26), acc, 5)
    badge(d, 540, top + 160, c['date'], C['gold_d'] if dark else C['saddle'], C['white'] if dark else C['cream'])
    if 'items' in c:
        fh, fi = font('serif_black', 76), font('sans_semi', 38)
        centred(d, c['main'], fh, fg, top + 260)
        for i, it in enumerate(c['items']):
            y = top + 410 + i * 104
            d.rounded_rectangle([150, y, 202, y + 52], radius=10, outline=C['saddle'], width=5)
            for j, ln in enumerate(wrap(it, fi, 720)[:2]):
                d.text((236, y + 2 + j * 46), ln, font=fi, fill=fg)
        y0, mh = top + 410 + len(c['items']) * 104 - 40, 0
    else:
        f = fit(c['main'], 'serif', 880, 470, 86)
        a, de = f.getmetrics(); mh = len(wrap(c['main'], f, 880)) * (a + de) * 1.22
        y0 = top + 300 + (470 - mh) / 2
        centred(d, c['main'], f, fg, y0, maxw=880)
    centred(d, c['sub'], font('serif_it', 46), C['gold'] if dark else C['saddle'], y0 + mh + 50, maxw=860)
    d.rectangle([480, top + 1120, 600, top + 1123], fill=acc)
    centred(d, 'Confession received. No judgement. Well, minimal judgement.', font('serif_it', 32), acc, top + 1145)
    paste_logo(im, 'cream' if dark else 'forest', 150, 540, top + 1265)
    if h > 1350:
        trk(d, 540, top + 1360, 'CONFESS ANONYMOUSLY · LINK IN BIO', font('sans_bold', 24), acc, 4)
    name = f'{NAMES.get(key, "new-year-" + key)}-{"post" if h == 1350 else "story"}.jpg'
    im.save(os.path.join(DIR, name), quality=92)
    return name


if __name__ == '__main__':
    os.makedirs(DIR, exist_ok=True)
    for k in CARDS:
        for h in (1350, 1920):
            print(card(k, h))
