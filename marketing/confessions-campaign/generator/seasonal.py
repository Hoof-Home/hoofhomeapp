"""New Year's Eve and New Year's Day cards (feed 1080x1350 and story 1080x1920)."""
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
}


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
    im, d = canvas(C['forest'] if dark else C['linen'], 1080, h)
    fg = C['cream'] if dark else C['ink']
    acc = C['taupe'] if dark else C['saddle']
    top = 0 if h == 1350 else 220
    if dark:
        burst(d, 130, top + 120, 80, C['gold'], seed=1)
        burst(d, 960, top + 180, 62, C['gold_d'], rays=12, seed=2)
        burst(d, 150, top + 1010, 55, C['gold_d'], rays=10, seed=3)
    else:
        rng = random.Random(9)
        for _ in range(220):
            x, y = rng.uniform(60, 1020), rng.uniform(top + 60, top + 1080)
            if 110 < x < 970 and top + 60 < y < top + 1110: continue
            s = rng.uniform(6, 13)
            d.rounded_rectangle([x, y, x + s * 2, y + s], radius=3, fill=rng.choice([C['gold'], C['saddle'], C['forest_soft']]))
    trk(d, 540, top + 110, c['eyebrow'], font('sans_bold', 26), acc, 5)
    badge(d, 540, top + 160, c['date'], C['gold_d'] if dark else C['saddle'], C['white'] if dark else C['cream'])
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
    name = f'{"new-years-eve" if key == "nye" else "new-years-day"}-{"post" if h == 1350 else "story"}.jpg'
    im.save(os.path.join(DIR, name), quality=92)
    return name


if __name__ == '__main__':
    os.makedirs(DIR, exist_ok=True)
    for k in CARDS:
        for h in (1350, 1920):
            print(card(k, h))
