import sys, random
from vlib import *

NUM = '04'
MSGS = [  # (appear time, name, message, clock)
    (11.0, 'Sarah (Stable 4)', 'Just a quick question – is the farrier still coming Thursday?', '08:12'),
    (13.2, 'Gemma (Stable 9)', 'Just a quick question – can Dolly come in early?', '11:40'),
    (15.4, 'Kev (Stable 2)', 'Just a quick question – whose wheelbarrow is this?', '15:03'),
    (17.6, 'Sarah (Stable 4)', 'Sorry, just a quick one…', '21:48'),
]
ROLL_START, ROLL_END = 19.0, 21.0
FINAL_TOTAL = 14600  # ~40 quick questions a day for a year

SCENES = [  # (start, end, kind)
    (0.0, 2.4, 'title'), (2.4, 5.4, 'anon'), (5.4, 10.8, 'quote'), (10.8, 22.6, 'jar'),
    (22.6, 27.4, 'arena'), (27.4, 31.4, 'signoff'), (31.4, 35.0, 'end')]
TOTAL = SCENES[-1][1]
BG = {'title': 'forest', 'signoff': 'forest'}

random.seed(4)
COIN_POS = []
for row in range(14):
    for c in range(5):
        COIN_POS.append((-100 + c * 44 + random.uniform(-10, 10) + (row % 2) * 20, -row * 26 + random.uniform(-4, 4),
                         random.uniform(-15, 15)))


def coin_times():
    ts = []
    for at, *_ in MSGS[:3]: ts.append(at + 0.35)
    last = MSGS[3][0]
    ts += [last + 0.35, last + 0.6, last + 0.85]
    # roll-up: coins pour in
    for i in range(36):
        ts.append(ROLL_START + (ROLL_END - ROLL_START) * (i / 36) ** 0.8)
    return ts


COINS = coin_times()


def jar_total(t):
    base = sum(1 for c in COINS[:6] if c <= t)
    if t < ROLL_START: return base
    k = ease_in_out((t - ROLL_START) / (ROLL_END - ROLL_START))
    return int(round(lerp(6, FINAL_TOTAL, k)))


def draw_jar(fr, cx, cy, t):
    w, h = 310, 400

    def d(im, dr, k):
        ox, oy = 30 * k, 40 * k  # padding
        # body
        dr.rounded_rectangle([ox, oy + 40 * k, ox + w * k, oy + h * k], radius=60 * k, fill=(236, 230, 218, 255),
                             outline=C['stone'] + (255,), width=6 * k)
        # coins
        bx, by = ox + w * k / 2, oy + (h - 40) * k
        n = sum(1 for c in COINS if c <= t)
        for i in range(min(n, len(COIN_POS))):
            px, py, _ = COIN_POS[i]
            landed = COINS[i]
            fall = clamp((t - landed + 0.3) / 0.3)
            yy = by + py * k - (1 - fall) * (h - 60) * k * (1 if i < 6 else 0.6)
            xx = bx + px * k
            dr.ellipse([xx - 30 * k, yy - 13 * k, xx + 30 * k, yy + 13 * k], fill=C['gold_d'])
            dr.ellipse([xx - 30 * k, yy - 17 * k, xx + 30 * k, yy + 9 * k], fill=C['gold'])
        # glass shine
        dr.rounded_rectangle([ox + 34 * k, oy + 90 * k, ox + 52 * k, oy + (h - 70) * k], radius=9 * k, fill=(255, 255, 255, 150))
        # lid
        dr.rounded_rectangle([ox + 30 * k, oy, ox + (w - 30) * k, oy + 52 * k], radius=12 * k, fill=C['saddle'])
        dr.rectangle([ox + 30 * k, oy + 18 * k, ox + (w - 30) * k, oy + 22 * k], fill=C['wood_d'])
        # tape label
        lab = Image.new('RGBA', (270 * k, 110 * k), (0, 0, 0, 0)); ld = ImageDraw.Draw(lab)
        ld.rectangle([0, 0, 270 * k, 110 * k], fill=(232, 214, 170, 245))
        f1 = font('sans_xbold', 34 * k); f2 = font('sans_bold', 22 * k)
        s1, s2 = '£1 PER', 'QUICK QUESTION'
        ld.text((135 * k - f1.getlength(s1) / 2, 14 * k), s1, font=f1, fill=C['saddle'])
        ld.text((135 * k - f2.getlength(s2) / 2, 62 * k), s2, font=f2, fill=C['saddle'])
        lab = lab.rotate(-4, resample=Image.BICUBIC, expand=True)
        im.alpha_composite(lab, (int(ox + w * k / 2 - lab.width / 2), int(oy + 120 * k)))
    sp = supersample(d, w + 60, h + 80)
    paste(fr, sp, cx, cy)


def frame(i, t):
    for s, e, kind in SCENES:
        if s <= t < e: break
    lt, dur = t - s, e - s
    fr = new_frame(C[BG.get(kind, 'linen')])
    d = ImageDraw.Draw(fr)
    if kind == 'title':
        scene_title(fr, lt, dur, NUM, 'The £1 Quick Question')
    elif kind == 'anon':
        scene_anon(fr, lt, dur, NUM)
    elif kind == 'quote':
        scene_quote(fr, lt, dur, NUM, toks('I’ve considered putting a £1 charge on every time someone says '
                                           '*‘just *a *quick *question’.'), size=78)
    elif kind == 'jar':
        out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
        chat_stack(fr, t, MSGS, top=340, bottom=1010)
        header(d, NUM)
        draw_jar(fr, 330, 1275, t)
        # counter
        tot = jar_total(t)
        fl = font('sans_bold', 28); fn_ = font('serif_black', 120 if tot < 1000 else 100)
        tracked(d, (790, 1130), 'JAR TOTAL', fl, mix(C['linen'], C['saddle'], out), track=4, anchor='m')
        s = f'£{tot:,}'
        d.text((790 - text_w(s, fn_) / 2, 1170), s, font=fn_, fill=mix(C['linen'], C['forest'], out))
        if t >= ROLL_START - 0.1:
            a = ease_out((t - ROLL_START) / 0.4) * out
            fsm = font('sans_semi', 28)
            for j, ln in enumerate(['Projected, one year.', 'About 40 a day.']):
                d.text((790 - text_w(ln, fsm) / 2, 1330 + j * 40), ln, font=fsm, fill=mix(C['linen'], C['muted'], a))
        if out < 1: fr = Image.blend(new_frame(C['linen']), fr, out)
    elif kind == 'arena':
        header(d, NUM)
        out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
        a = ease_out((lt - 0.1) / 0.5) * out
        y = text_block(d, 'I’d have paid off the arena by now.', font('serif', 92), mix(C['linen'], C['ink'], a), 700,
                       maxw=880, lh=1.2)
        b = ease_out((lt - 2.3) / 0.5) * out
        text_block(d, 'Possibly a second arena.', font('serif_it', 64), mix(C['linen'], C['saddle'], b), y + 60)
    elif kind == 'signoff':
        scene_signoff(fr, lt, dur, [('Confession received.', 'serif', 92, 'cream', 0.1),
                                    ('No judgement.', 'serif', 92, 'cream', 0.9),
                                    ('Well, minimal judgement.', 'serif_it', 64, 'taupe', 2.0)])
    elif kind == 'end':
        scene_end(fr, lt, dur)
    return fr


def events():
    ev = []
    s = 'An anonymous yard owner has confessed…'
    for j in range(len(s)):
        if s[j] != ' ': ev.append((2.4 + 0.2 + 1.7 * j / len(s), sfx_tick(j)))
    for at, *_ in MSGS: ev.append((at, sfx_pop()))
    for j, c in enumerate(COINS):
        snd = sfx_clink(j)
        if j >= 6: snd = snd * 0.55
        ev.append((c, snd))
    ev.append((ROLL_END + 0.05, sfx_ding()))
    ev.append((27.4, sfx_whoosh()))
    return ev


if __name__ == '__main__':
    if len(sys.argv) > 1:  # preview stills
        for tt in sys.argv[1:]:
            frame(0, float(tt)).save(f'prev04_{tt}.png')
    else:
        print(render('/tmp/claude-0/s/558631035221/scratchpad/video/out/confessions-no04-quick-question.mp4', TOTAL, frame, events()))
