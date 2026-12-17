import sys, functools
from vlib import *

NUM = '08'
SCENES = [(0.0, 2.4, 'title'), (2.4, 5.4, 'anon'), (5.4, 11.2, 'quote'), (11.2, 22.6, 'files'),
          (22.6, 27.2, 'none'), (27.2, 31.8, 'signoff'), (31.8, 35.4, 'end')]
TOTAL = SCENES[-1][1]
BG = {'title': 'forest', 'signoff': 'forest'}
F0 = 11.2  # files scene start

ICONS = [  # (label, kind, centre, appear_lt)
    ('IMPORTANT', 'folder', (290, 520), 0.3),
    ('Rota FINAL.xlsx', 'sheet', (790, 520), 0.4),
    ('Rota FINAL FINAL.xlsx', 'sheet', (290, 790), 0.5),
    ('Rota FINAL FINAL USE THIS ONE (2).xlsx', 'sheet', (790, 790), 9.0),
]
CLICKS = [  # (icon index, move_start, click, preview_end, preview kind, caption)
    (0, 0.8, 1.4, 3.7, 'photo', 'One photo of a horseshoe. No context.'),
    (1, 3.8, 4.4, 6.7, 'rota', 'Last year’s rota.'),
    (2, 6.8, 7.4, 8.9, 'shopping', 'A shopping list.'),
    (3, 9.2, 9.8, 11.4, 'empty', 'Empty. Completely empty.'),
]


@functools.lru_cache(None)
def icon_sprite(kind):
    def d(im, dr, k):
        if kind == 'folder':
            dr.rounded_rectangle([10 * k, 10 * k, 90 * k, 50 * k], radius=10 * k, fill=C['gold_d'])
            dr.rounded_rectangle([10 * k, 30 * k, 170 * k, 140 * k], radius=12 * k, fill=C['gold'])
        else:
            dr.rounded_rectangle([30 * k, 0, 150 * k, 150 * k], radius=10 * k, fill=C['white'], outline=C['stone'], width=3 * k)
            dr.rectangle([30 * k + 3 * k, 100 * k, 150 * k - 3 * k, 147 * k], fill=C['forest'])
            f = font('sans_xbold', 26 * k)
            dr.text((90 * k - f.getlength('XLSX') / 2, 108 * k), 'XLSX', font=f, fill=C['cream'])
            for i in range(4):
                dr.line([45 * k, (22 + i * 18) * k, 135 * k, (22 + i * 18) * k], fill=C['stone'], width=2 * k)
            dr.line([80 * k, 16 * k, 80 * k, 82 * k], fill=C['stone'], width=2 * k)
    return supersample(d, 180, 150)


@functools.lru_cache(None)
def cursor_sprite():
    pts = [(0, 0), (0, 44), (11, 34), (19, 52), (27, 48), (19, 31), (34, 31)]

    def d(im, dr, k):
        p = [(6 * k + x * k, 6 * k + y * k) for x, y in pts]
        dr.polygon(p, fill=C['white'])
        dr.polygon([(6 * k + x * k * 0.8 + 3 * k, 6 * k + y * k * 0.8 + 6 * k) for x, y in pts], fill=C['ink'])
    return supersample(d, 50, 66)


def window_sprite():
    w, h = 940, 620

    def d(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k, h * k], radius=28 * k, fill=C['paper'])
        dr.rounded_rectangle([0, 0, w * k, 70 * k], radius=28 * k, fill=C['oat'])
        dr.rectangle([0, 40 * k, w * k, 70 * k], fill=C['oat'])
        for i, col in enumerate([C['rose'], C['gold'], C['forest_soft']]):
            dr.ellipse([(30 + i * 34) * k, 24 * k, (52 + i * 34) * k, 46 * k], fill=col)
        f = font('sans_semi', 28 * k)
        s = 'Desktop  ›  YARD STUFF'
        dr.text((w * k / 2 - f.getlength(s) / 2, 18 * k), s, font=f, fill=C['muted'])
    return with_shadow(supersample(d, w, h), blur=22, off=(0, 12), alpha=55)


WINDOW = None


@functools.lru_cache(None)
def preview_sprite(kind, title):
    w, h = 860, 470

    def d(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k, h * k], radius=24 * k, fill=C['white'])
        dr.rounded_rectangle([0, 0, w * k, 64 * k], radius=24 * k, fill=C['forest'])
        dr.rectangle([0, 40 * k, w * k, 64 * k], fill=C['forest'])
        f = font('sans_semi', 26 * k)
        dr.text((28 * k, 16 * k), title, font=f, fill=C['cream'])
        top = 64 * k
        if kind == 'photo':
            dr.rectangle([0, top, w * k, h * k - 24 * k], fill=(196, 190, 176))
            dr.rounded_rectangle([0, h * k - 48 * k, w * k, h * k], radius=24 * k, fill=(196, 190, 176))
            cx, cy, r = w * k / 2, (h * k + top) / 2 + 40 * k, 150 * k
            dr.arc([cx - r, cy - r, cx + r, cy + r], 150, 390, fill=(120, 122, 126), width=60 * k)
            for ang in [165, 195, 225, 315, 345, 375]:
                a = math.radians(ang); rr = r - 30 * k
                x, y = cx + rr * math.cos(a), cy + rr * math.sin(a)
                dr.rounded_rectangle([x - 7 * k, y - 10 * k, x + 7 * k, y + 10 * k], radius=4 * k, fill=(80, 82, 86))
        else:
            cols = [140, 240, 240, 240]; rows = 7; rh = 54 * k
            fc = font('sans', 28 * k); fb = font('sans_bold', 26 * k)
            content = {
                'rota': [['', 'AM', 'PM', 'Haynets'], ['Mon', 'Jo', 'Sam', 'Jo'], ['Tue', 'Sam', 'Jo', 'Kev?'],
                         ['Wed', 'Kev', 'Kev', 'Kev'], ['Thu', 'Jo', '???', 'Jo'], ['Fri', 'ASK SAM', '', ''],
                         ['', 'JANUARY 2024', '', '']],
                'shopping': [['', 'A', 'B', 'C'], ['1', 'Hay', '', ''], ['2', 'More hay', '', ''], ['3', 'Wine', '', ''],
                             ['4', 'Wine (backup)', '', ''], ['5', 'Hay again', '', ''], ['6', '', '', '']],
                'empty': [['', 'A', 'B', 'C'], ['1', '', '', ''], ['2', '', '', ''], ['3', '', '', ''],
                          ['4', '', '', ''], ['5', '', '', ''], ['6', '', '', '']],
            }[kind]
            x0, y0 = 20 * k, top + 20 * k
            for ri in range(rows):
                x = x0
                for ci, cw in enumerate(cols):
                    cw *= k
                    hdr = ri == 0 or ci == 0
                    dr.rectangle([x, y0 + ri * rh, x + cw, y0 + (ri + 1) * rh], fill=C['oat'] if hdr else C['white'],
                                 outline=C['stone'], width=2 * k)
                    txt = content[ri][ci]
                    if txt:
                        ff = fb if hdr else fc
                        col = C['rose'] if txt in ('???', 'ASK SAM', 'Kev?') else (C['muted'] if hdr else C['ink'])
                        dr.text((x + 14 * k, y0 + ri * rh + 11 * k), txt, font=ff, fill=col)
                    x += cw
    return with_shadow(supersample(d, w, h), blur=22, off=(0, 12), alpha=60)


def files_scene(fr, lt, dur):
    global WINDOW
    if WINDOW is None: WINDOW = window_sprite()
    out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
    sp, pad = WINDOW
    a = ease_out(lt / 0.4)
    paste(fr, sp, W / 2, 330 + 310 + (1 - a) * 40, alpha=a)
    d = ImageDraw.Draw(fr)
    fl = font('sans_semi', 28)
    for label, kind, (cx, cy), at in ICONS:
        if lt < at: continue
        b = back_out((lt - at) / 0.35)
        paste(fr, icon_sprite(kind), cx, cy, scale=0.6 + 0.4 * b, alpha=clamp(b))
        lines = wrap(label, fl, 400)
        for j, ln in enumerate(lines):
            d.text((cx - text_w(ln, fl) / 2, cy + 90 + j * 36), ln, font=fl, fill=mix(C['paper'], C['ink'], clamp(b)))
    # cursor path
    pos = (560, 1150)
    for idx, ms, ck, pe, *_ in CLICKS:
        tgt = ICONS[idx][2]
        if lt >= ms:
            k = ease_in_out((lt - ms) / (ck - ms))
            pos = (lerp(pos[0], tgt[0] + 30, k), lerp(pos[1], tgt[1] + 20, k))
    # previews
    for idx, ms, ck, pe, kind, cap in CLICKS:
        if ck <= lt < pe + 0.25:
            pa = back_out((lt - ck) / 0.35) * (1 - ease_out((lt - pe) / 0.25))
            title = ICONS[idx][0] if kind != 'photo' else 'IMPORTANT  ›  IMG_4471.jpg'
            ps, ppad = preview_sprite(kind, title)
            paste(fr, ps, W / 2, 1255, scale=0.9 + 0.1 * pa, alpha=clamp(pa))
            fc = font('serif_it', 52)
            ca = clamp(ease_out((lt - ck - 0.5) / 0.35)) * (1 - ease_out((lt - pe) / 0.25))
            d.text((W / 2 - text_w(cap, fc) / 2, 1530), cap, font=fc, fill=mix(C['linen'], C['saddle'], ca))
    clicking = any(abs(lt - ck) < 0.08 for _, _, ck, *_ in CLICKS)
    paste(fr, cursor_sprite(), pos[0] + 20, pos[1] + 30, scale=0.88 if clicking else 1.0)
    header(d, NUM)
    if out < 1: fr = Image.blend(new_frame(C['linen']), fr, out)
    return fr


def frame(i, t):
    for s, e, kind in SCENES:
        if s <= t < e: break
    lt, dur = t - s, e - s
    fr = new_frame(C[BG.get(kind, 'linen')])
    d = ImageDraw.Draw(fr)
    if kind == 'title':
        scene_title(fr, lt, dur, NUM, 'FINAL FINAL')
    elif kind == 'anon':
        scene_anon(fr, lt, dur, NUM)
    elif kind == 'quote':
        scene_quote(fr, lt, dur, NUM, toks('I’ve got a folder called *IMPORTANT, a spreadsheet called *FINAL, '
                                           'and another one called *FINAL *FINAL.'), size=78)
    elif kind == 'files':
        fr = files_scene(fr, lt, dur)
    elif kind == 'none':
        header(d, NUM)
        out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
        a = ease_out((lt - 0.1) / 0.5) * out
        text_block(d, 'None of them contain the information I’m currently looking for.', font('serif', 86),
                   mix(C['linen'], C['ink'], a), 640, maxw=880, lh=1.2)
        b = ease_out((lt - 2.4) / 0.5) * out
        text_block(d, '(It’s in a WhatsApp from March. Probably.)', font('serif_it', 52), mix(C['linen'], C['saddle'], b), 1120)
    elif kind == 'signoff':
        scene_signoff(fr, lt, dur, [('Hoof & Home.', 'serif', 100, 'cream', 0.1),
                                    ('Because clearly we need some', 'serif_it', 66, 'taupe', 1.0),
                                    ('bloody organisation.', 'serif_bit', 84, 'cream', 1.7)])
    elif kind == 'end':
        scene_end(fr, lt, dur, 'SHOW US YOUR FINAL FINAL · COMMENTS')
    return fr


def events():
    ev = []
    s = 'An anonymous yard owner has confessed…'
    for j in range(len(s)):
        if s[j] != ' ': ev.append((2.6 + 1.7 * j / len(s), sfx_tick(j)))
    for _, _, _, at in ICONS[:3]: ev.append((F0 + at, sfx_pop()))
    ev.append((F0 + ICONS[3][3], sfx_whoosh())); ev.append((F0 + ICONS[3][3] + 0.1, sfx_pop()))
    for *_, ck, pe, kind, cap in CLICKS:
        ev.append((F0 + ck, sfx_click()))
    ev.append((27.2, sfx_whoosh()))
    return ev


if __name__ == '__main__':
    if len(sys.argv) > 1:
        for tt in sys.argv[1:]:
            frame(0, float(tt)).save(f'prev08_{tt}.png')
    else:
        print(render('/tmp/claude-0/s/558631035221/scratchpad/video/out/confessions-no08-final-final.mp4', TOTAL, frame, events()))
