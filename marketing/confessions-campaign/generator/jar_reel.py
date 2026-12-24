"""Reel: The Quick Question Jar explained + free printable label (1080x1920, 30fps)."""
import sys, os
from vlib import *
import ep04, printable_jar

RULES = [('£1', 'Every “just a quick question”', 1), ('£1', '“Sorry, just a quick one…”', 1),
         ('£1', 'Asking if that counts as a quick question', 1), ('£2', 'Anything after 9pm', 2)]
SCENES = [(0.0, 2.6, 'title'), (2.6, 6.0, 'intro'), (6.0, 13.4, 'rules'), (13.4, 17.0, 'total'),
          (17.0, 23.4, 'printable'), (23.4, 27.8, 'signoff'), (27.8, 31.4, 'end')]
TOTAL = SCENES[-1][1]
R0, RGAP = 6.5, 1.7
TOT0, TOT1, FINAL = 13.9, 15.6, 214

coins = []
for i, (_, _, n) in enumerate(RULES):
    for j in range(n): coins.append(R0 + i * RGAP + 0.55 + j * 0.28)
NR = len(coins)
for i in range(40): coins.append(TOT0 + (TOT1 - TOT0) * (i / 40) ** 0.8)
ep04.COINS = coins

SHEET = printable_jar.sheet()
PREVIEW = SHEET.resize((1240, 1754), Image.LANCZOS).convert('RGBA')
LABEL = SHEET.crop((120, 260, 1180, 1020)).convert('RGBA')


def jar_sprite(t):
    im = Image.new('RGBA', (440, 560), (0, 0, 0, 0))
    ep04.draw_jar(im, 220, 300, t)
    return im


def falling_coins(fr, t, cx, top, bottom, scale):
    d = ImageDraw.Draw(fr)
    for c in coins[:NR]:
        k = (t - (c - 0.35)) / 0.35
        if 0 <= k < 1:
            y = lerp(top, bottom, k * k); r = 30 * scale
            d.ellipse([cx - r, y - 13 * scale, cx + r, y + 13 * scale], fill=C['gold_d'])
            d.ellipse([cx - r, y - 17 * scale, cx + r, y + 9 * scale], fill=C['gold'])


def total_at(t):
    if t < TOT0: return NR
    return int(round(lerp(NR, FINAL, ease_in_out((t - TOT0) / (TOT1 - TOT0)))))


def frame(i, t):
    for s, e, kind in SCENES:
        if s <= t < e: break
    lt, dur = t - s, e - s
    out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
    bg = 'forest' if kind in ('title', 'signoff') else 'linen'
    fr = new_frame(C[bg]); d = ImageDraw.Draw(fr)
    L = lambda col, k: mix(C['linen'], C[col], k)
    if kind == 'title':
        a = ease_out(lt / 0.5) * out
        tracked(d, (W / 2, 700), 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 32), mix(C['forest'], C['taupe'], a), track=8, anchor='m')
        text_block(d, 'Allow us to explain the jar.', font('serif_black', 110), mix(C['forest'], C['cream'], a), 790, maxw=900, lh=1.15)
    elif kind == 'intro':
        drop = back_out(clamp(lt / 0.6))
        paste(fr, jar_sprite(t), W / 2, lerp(-300, 1180, drop), scale=1.25, alpha=out)
        a = ease_out((lt - 0.5) / 0.5) * out
        y = text_block(d, 'It’s never a quick question.', font('serif', 80), L('ink', a), 300, maxw=900, lh=1.2)
        b = ease_out((lt - 1.6) / 0.5) * out
        text_block(d, 'So now it costs £1.', font('serif_bit', 80), L('saddle', b), y + 40, maxw=900)
    elif kind == 'rules':
        a = ease_out(lt / 0.5)
        tracked(d, (W / 2, 220), 'THE RULES', font('sans_bold', 34), L('forest', a * out), track=8, anchor='m')
        fp, fr_ = font('sans_xbold', 54), font('sans_semi', 46)
        for k, (price, rule, n) in enumerate(RULES):
            at = R0 + k * RGAP - s
            b = ease_out((lt - at) / 0.4) * out
            if b <= 0: continue
            y = 330 + k * 165 + (1 - b) * 30
            d.rounded_rectangle([90, y, 220, y + 84], radius=42, fill=L('forest', b))
            d.text((155 - text_w(price, fp) / 2, y + 10), price, font=fp, fill=L('cream', b))
            lines = wrap(rule, fr_, 740); ly = y + 42 - len(lines) * 28
            for ln in lines: d.text((250, ly), ln, font=fr_, fill=L('ink', b)); ly += 56
        falling_coins(fr, t, W / 2, 1020, 1400, 1.25)
        paste(fr, jar_sprite(t), W / 2, 1480, scale=1.25, alpha=out)
    elif kind == 'total':
        a = ease_out(lt / 0.4) * out
        paste(fr, jar_sprite(t), W / 2, 1150, scale=1.5, alpha=out)
        tracked(d, (W / 2, 300), 'JAR TOTAL SO FAR', font('sans_bold', 38), L('muted', a), track=8, anchor='m')
        v = total_at(t); pop = 1 + 0.08 * (1 - clamp((t - TOT1) / 0.3)) * (t >= TOT1)
        f = font('sans_xbold', int(170 * pop)); s_ = f'£{v}'
        d.text((W / 2 - text_w(s_, f) / 2, 380 - (pop - 1) * 80), s_, font=f, fill=L('saddle', a))
        c = ease_out((t - TOT1 - 0.3) / 0.5) * out
        text_block(d, 'And it’s only January.', font('serif_it', 58), L('ink', c), 600, maxw=900)
    elif kind == 'printable':
        a = ease_out(lt / 0.6)
        tracked(d, (W / 2, 170), 'FREE PRINTABLE', font('sans_bold', 38), L('forest', a * out), track=8, anchor='m')
        sh = PREVIEW.resize((744, 1052), Image.LANCZOS)
        sx, sy = W / 2, lerp(2600, 900, a)
        lift = ease_out((lt - 2.2) / 0.7)
        paste(fr, with_shadow(sh, blur=20, off=(0, 12), alpha=50)[0], sx, sy, rot=-3 * (1 - lift * 0.4), alpha=out * (1 - lift))
        # cut line tracing around the top-left label
        tr = clamp((lt - 1.0) / 1.1)
        if 0 < tr and lift < 1:
            x0, y0 = sx - 372 + 120 * 0.3, sy - 526 + 260 * 0.3
            x1, y1 = x0 + 1060 * 0.3, y0 + 760 * 0.3
            pts = [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
            per = 2 * (x1 - x0) + 2 * (y1 - y0); left = per * tr
            for p, q in zip(pts, pts[1:]):
                seg = abs(q[0] - p[0]) + abs(q[1] - p[1])
                if left <= 0: break
                f_ = min(1, left / seg)
                d.line([p, (lerp(p[0], q[0], f_), lerp(p[1], q[1], f_))], fill=C['rose'], width=6); left -= seg
        if lift > 0:
            paste(fr, with_shadow(LABEL, blur=22, off=(0, 14), alpha=60)[0], lerp(sx - 372 + 195, W / 2, lift),
                  lerp(sy - 526 + 192, 820, lift), scale=lerp(0.3, 0.82, lift), rot=lerp(-3, 2, lift), alpha=out)
        c = ease_out((lt - 3.2) / 0.5) * out
        if c > 0: text_block(d, 'Print it. Stick it on a jar.', font('serif', 70), L('ink', c), 1300, maxw=900)
        e2 = ease_out((lt - 3.9) / 0.5) * out
        if e2 > 0: text_block(d, 'Point at it a lot.', font('serif_it', 62), L('saddle', e2), 1410, maxw=900)
        g = ease_out((lt - 4.6) / 0.5) * out
        if g > 0: tracked(d, (W / 2, 1580), 'LINK IN BIO · TAG US', font('sans_bold', 36), L('forest', g), track=6, anchor='m')
    elif kind == 'signoff':
        scene_signoff(fr, lt, dur, [('Confession received.', 'serif', 92, 'cream', 0.1),
                                    ('No judgement.', 'serif', 92, 'cream', 0.9),
                                    ('Well, minimal judgement.', 'serif_it', 64, 'taupe', 2.0)])
    elif kind == 'end':
        scene_end(fr, lt, dur, 'FREE JAR LABEL · LINK IN BIO')
    return fr


def events():
    ev = [(2.6, sfx_whoosh()), (3.0, sfx_thud())]
    for k in range(len(RULES)): ev.append((R0 + k * RGAP, sfx_pop()))
    for j, c in enumerate(coins): ev.append((c, sfx_clink(j) * (1 if j < NR else 0.5)))
    ev += [(TOT1 + 0.05, sfx_ding()), (17.0, sfx_whoosh()), (19.2, sfx_click()), (23.4, sfx_whoosh())]
    return ev


if __name__ == '__main__':
    if len(sys.argv) > 1:
        for tt in sys.argv[1:]:
            frame(0, float(tt)).save(f'/tmp/claude-0/s/558631035221/scratchpad/reel_{tt}.png')
    else:
        p = os.path.join(VIDEOS, 'confessions-jar-explained-reel.mp4')
        print(render(p, TOTAL, frame, events())); os.remove(p.replace('.mp4', '.wav'))
