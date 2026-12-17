import sys, functools, random
from vlib import *

NUM = '18'
SCENES = [(0.0, 2.4, 'title'), (2.4, 5.4, 'anon'), (5.4, 9.6, 'quote'), (9.6, 20.6, 'board'),
          (20.6, 27.0, 'sign'), (27.0, 31.4, 'signoff'), (31.4, 35.0, 'end')]
TOTAL = SCENES[-1][1]
BG = {'title': 'forest', 'signoff': 'forest'}
MSGS = [
    (10.6, 'Becky (Stable 1)', 'When’s the farrier?', '07:02'),
    (12.1, 'Tom (Stable 6)', 'Is the farrier coming this week?', '09:15'),
    (13.6, 'Gemma (Stable 9)', 'Quick q – farrier day?', '12:30'),
    (15.1, 'Jules (Stable 3)', 'Sorry if I’ve missed it, when’s the farrier?', '16:44'),
    (16.6, 'Kev (Stable 2)', 'farrier??', '22:10'),
    (17.9, 'Becky (Stable 1)', 'Also, when’s the farrier?', '22:11'),
]
CIRCLE_AT = 18.9
SIGN_SH = None
SIGN_DROP = 20.6 + 0.6


@functools.lru_cache(None)
def board_sprite():
    w, h = 940, 330

    def d(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k, h * k], radius=16 * k, fill=C['saddle'])
        dr.rectangle([22 * k, 22 * k, (w - 22) * k, (h - 22) * k], fill=(199, 165, 122))
        r = random.Random(2)
        for _ in range(900):  # cork speckle
            x, y = r.uniform(24, w - 24) * k, r.uniform(24, h - 24) * k
            dr.ellipse([x, y, x + 3 * k, y + 3 * k], fill=(176, 142, 100))

        def note(cx, cy, ww, hh, rot, lines, bg, fg, sizes):
            n = Image.new('RGBA', (ww * k, hh * k), bg + (255,)); nd = ImageDraw.Draw(n)
            y = 22 * k
            for (txt, fn), sz in zip(lines, sizes):
                f = font(fn, sz * k)
                nd.text((ww * k / 2 - f.getlength(txt) / 2, y), txt, font=f, fill=fg); y += sz * k * 1.25
            n = n.rotate(rot, resample=Image.BICUBIC, expand=True)
            im.alpha_composite(n, (int(cx * k - n.width / 2), int(cy * k - n.height / 2)))
            dr.ellipse([(cx - 10) * k, (cy - hh / 2 - 2) * k, (cx + 10) * k, (cy - hh / 2 + 18) * k], fill=C['rose'])

        note(150, 175, 200, 150, 6, [('SHUT', 'sans_xbold'), ('THE GATE', 'sans_xbold')], (240, 222, 150), C['ink'], [34, 30])
        note(470, 168, 380, 230, -1.5, [('FARRIER', 'serif_black'), ('THURSDAY', 'sans_xbold'), ('8AM', 'sans_xbold')],
             (255, 255, 255), C['forest'], [64, 40, 40])
        note(790, 180, 210, 150, -5, [('HAY', 'sans_xbold'), ('FRIDAY', 'sans_xbold')], (225, 232, 220), C['ink'], [34, 30])
    return with_shadow(supersample(d, w, h), blur=18, off=(0, 10), alpha=55)


@functools.lru_cache(None)
def sign_sprite():
    w, h = 900, 560

    def d(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k, h * k], radius=18 * k, fill=C['saddle'])
        r = random.Random(5)
        for y in range(6, h, 9):  # grain
            dr.line([0, y * k, w * k, (y + r.uniform(-3, 3)) * k], fill=(112, 66, 45), width=2 * k)
        for y in (h // 3, 2 * h // 3):
            dr.line([0, y * k, w * k, y * k], fill=C['wood_d'], width=5 * k)
        for x, y in [(30, 30), (w - 30, 30), (30, h - 30), (w - 30, h - 30)]:
            dr.ellipse([(x - 8) * k, (y - 8) * k, (x + 8) * k, (y + 8) * k], fill=C['wood_d'])
        cream = C['cream']
        f1, f2 = font('serif_black', 96 * k), font('serif_black', 158 * k)
        f3, f4 = font('sans_xbold', 40 * k), font('sans_bold', 24 * k)
        for txt, f, y in [('I’VE ALREADY', f1, 50), ('TOLD YOU', f2, 150)]:
            dr.text((w * k / 2 - f.getlength(txt) / 2, y * k), txt, font=f, fill=cream)

        def trk(txt, f, y, tr):
            tot = sum(f.getlength(c) for c in txt) + tr * k * (len(txt) - 1); x = w * k / 2 - tot / 2
            for c in txt:
                dr.text((x, y * k), c, font=f, fill=cream); x += f.getlength(c) + tr * k
        trk('LIVERY YARD', f3, 400, 14)
        trk('EST. THE FIRST TIME I SAID IT', f4, 468, 5)
    return supersample(d, w, h)


def frame(i, t):
    global SIGN_SH
    if SIGN_SH is None: SIGN_SH = with_shadow(sign_sprite(), blur=22, off=(0, 16), alpha=80)
    for s, e, kind in SCENES:
        if s <= t < e: break
    lt, dur = t - s, e - s
    fr = new_frame(C[BG.get(kind, 'linen')])
    d = ImageDraw.Draw(fr)
    out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
    if kind == 'title':
        scene_title(fr, lt, dur, NUM, 'I’ve Already Told You')
    elif kind == 'anon':
        scene_anon(fr, lt, dur, NUM)
    elif kind == 'quote':
        scene_quote(fr, lt, dur, NUM, toks('I’ve considered changing the *yard *name.'), size=96, y=720)
    elif kind == 'board':
        chat_stack(fr, t, MSGS, top=720, bottom=1400)
        bs, bp = board_sprite()
        a = ease_out(lt / 0.4)
        paste(fr, bs, W / 2, 330 + 165 + (1 - a) * 30, alpha=a)
        if t >= CIRCLE_AT:  # hand-drawn ring around the farrier note
            p = clamp((t - CIRCLE_AT) / 0.6)
            ring = Image.new('RGBA', (900, 600), (0, 0, 0, 0)); rd = ImageDraw.Draw(ring)
            rd.arc([150, 120, 750, 480], -100, -100 + 380 * p, fill=C['rose'], width=16)
            ring = ring.resize((450, 300), Image.LANCZOS)
            paste(fr, ring, 470 + 70, 495)
        header(d, NUM)
        asked = sum(1 for at, *_ in MSGS if t >= at)
        fc = font('sans_bold', 30)
        tracked(d, (300, 1450), f'TIMES ASKED: {asked}', fc, C['saddle'], track=3, anchor='m')
        tracked(d, (780, 1450), 'TIMES ON THE BOARD: 1', fc, C['forest'], track=3, anchor='m')
        if out < 1: fr = Image.blend(new_frame(C['linen']), fr, out)
    elif kind == 'sign':
        header(d, NUM)
        a = ease_out((lt - 0.05) / 0.4) * out
        text_block(d, 'New yard sign. Ordered.', font('serif_it', 64), mix(C['linen'], C['ink'], a), 330)
        st = t - (SIGN_DROP - 0.45)
        if st > 0:
            p = clamp(st / 0.45)
            y = lerp(-400, 900, p * p)  # falls
            rot = 0.0
            if st > 0.45:
                tt = st - 0.45
                y = 900 - 30 * math.exp(-tt * 6) * abs(math.sin(tt * 14))
                rot = 4 * math.exp(-tt * 2.2) * math.sin(tt * 7)
            sg = SIGN_SH[0]
            paste(fr, sg, W / 2, y + 8, rot=rot, alpha=out)
        b = ease_out((lt - 3.3) / 0.5) * out
        fq = font('sans_xbold', 40)
        tracked(d, (W / 2, 1330), 'WHAT WOULD YOUR YARD BE CALLED?', fq, mix(C['linen'], C['saddle'], b), track=2, anchor='m')
        text_block(d, 'Comments. Best one gets a real sign.', font('serif_it', 46), mix(C['linen'], C['muted'], b), 1400)
    elif kind == 'signoff':
        scene_signoff(fr, lt, dur, [('Confession received.', 'serif', 92, 'cream', 0.1),
                                    ('No judgement.', 'serif', 92, 'cream', 0.9),
                                    ('Well, minimal judgement.', 'serif_it', 64, 'taupe', 2.0)])
    elif kind == 'end':
        scene_end(fr, lt, dur, 'RENAME YOUR YARD · COMMENTS')
    return fr


def events():
    ev = []
    s = 'An anonymous yard owner has confessed…'
    for j in range(len(s)):
        if s[j] != ' ': ev.append((2.6 + 1.7 * j / len(s), sfx_tick(j)))
    for at, *_ in MSGS: ev.append((at, sfx_pop()))
    ev.append((CIRCLE_AT, sfx_whoosh() * 0.5))
    ev.append((SIGN_DROP - 0.45, sfx_whoosh()))
    ev.append((SIGN_DROP, sfx_thud()))
    ev.append((27.0, sfx_whoosh()))
    return ev


if __name__ == '__main__':
    if len(sys.argv) > 1:
        for tt in sys.argv[1:]:
            frame(0, float(tt)).save(f'prev18_{tt}.png')
    else:
        print(render('/tmp/claude-0/s/558631035221/scratchpad/video/out/confessions-no18-already-told-you.mp4', TOTAL, frame, events()))
