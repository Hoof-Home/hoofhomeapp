"""Seasonal horse-owner reels (winter, end of January, Valentine's). 1080x1920, 30fps.
Usage: python3 reels_season.py <slug|winter|january|valentines|all> [preview times...]
"""
import sys, os, functools
from vlib import *
from reels_data import REELS

SEASON = {'winter': ('WINTER', 'forest', 'winter'),
          'january': ('END OF JANUARY', 'forest', 'end-of-january'),
          'valentines': ('VALENTINE’S', 'rose', 'valentines')}
T_TITLE, T_PUNCH, T_APP, T_END = 2.8, 4.6, 4.0, 3.4


def body_dur(r):
    f = r['fmt']; n = len(r['items'])
    per = {'list': 1.35, 'counter': 1.7, 'timeline': 1.45, 'chat': 1.5, 'vs': 2.2, 'receipt': 1.0, 'quote': 0}[f]
    if f == 'quote': return 2.0 + len(r['items'][0].split()) / 3.2
    return 1.0 + n * per + (1.6 if f == 'receipt' else 1.0)


def scenes(r):
    out, t = [], 0.0
    for k, d in [('title', T_TITLE), ('body', body_dur(r)), ('punch', T_PUNCH if r.get('punch2') else 3.4),
                 ('app', T_APP), ('end', T_END)]:
        out.append((t, t + d, k)); t += d
    return out


def L(col, k, bg='linen'):
    return mix(C[bg], C[col], clamp(k))


def tick(d, x, y, s, col, w=7):
    d.line([(x, y + s * 0.55), (x + s * 0.38, y + s * 0.9), (x + s, y + s * 0.1)], fill=col, width=w, joint='curve')


def cross(d, x, y, s, col, w=7):
    d.line([(x, y), (x + s, y + s)], fill=col, width=w); d.line([(x + s, y), (x, y + s)], fill=col, width=w)


def eyebrow(d, txt, a, y=230):
    tracked(d, (W / 2, y), txt, font('sans_bold', 30), L('saddle', a), track=6, anchor='m')


# ---------------- app card ----------------
@functools.lru_cache(None)
def app_card(kind, title, lines, status):
    w = 900
    ft, fl = font('serif', 50), font('sans', 38)
    tl = wrap(title, ft, w - 100); ll = []
    for ln in lines: ll += wrap(ln, fl, w - 100)
    h = int(96 + 30 + len(tl) * 64 + 16 + len(ll) * 52 + (140 if status else 40))

    def dr_(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k, h * k], radius=34 * k, fill=C['white'])
        dr.rounded_rectangle([0, 0, w * k, 96 * k], radius=34 * k, fill=C['forest'])
        dr.rectangle([0, 60 * k, w * k, 96 * k], fill=C['forest'])
        f = font('sans_xbold', 24 * k); s = f'HOOF & HOME  ·  {kind}'
        x = 50 * k
        for c in s:
            dr.text((x, 34 * k), c, font=f, fill=C['cream']); x += f.getlength(c) + 3 * k
        y = (96 + 30) * k
        for ln in tl:
            dr.text((50 * k, y), ln, font=font('serif', 50 * k), fill=C['ink']); y += 64 * k
        y += 16 * k
        for ln in ll:
            dr.text((50 * k, y), ln, font=font('sans', 38 * k), fill=C['muted']); y += 52 * k
    return with_shadow(supersample(dr_, w, h), blur=22, off=(0, 12), alpha=55), h


def status_pill(fr, cx, cy, label, a):
    if a <= 0: return
    d = ImageDraw.Draw(fr)
    f = font('sans_xbold', 32); tw = text_w(label, f) + 3 * len(label)
    bw = tw + 120; s = 0.8 + 0.2 * back_out(a)
    x0, y0, x1, y1 = cx - bw / 2 * s, cy - 36 * s, cx + bw / 2 * s, cy + 36 * s
    col = mix(C['white'], C['forest'], clamp(a * 2))
    d.rounded_rectangle([x0, y0, x1, y1], radius=36 * s, fill=col)
    tick(d, x0 + 34 * s, cy - 14 * s, 28 * s, mix(C['forest'], C['cream'], clamp(a * 2)), w=6)
    tracked(d, (x0 + 80 * s + tw / 2, cy - 20 * s), label, font('sans_xbold', int(32 * s)), mix(C['forest'], C['cream'], clamp(a * 2)), track=3, anchor='m')


# ---------------- receipt ----------------
@functools.lru_cache(None)
def receipt(rid, title, rows, total, foot):
    w = 820; rh = 74
    h = 150 + len(rows) * rh + 150 + (70 if foot else 0)

    def dr_(im, dr, k):
        dr.rectangle([0, 0, w * k, h * k], fill=(252, 250, 244))
        for x in range(0, w, 40):  # zigzag bottom
            dr.polygon([(x * k, h * k), ((x + 20) * k, (h - 16) * k), ((x + 40) * k, h * k)], fill=C['linen'])
        f = font('sans_xbold', 30 * k)
        dr.text((w * k / 2 - f.getlength(title) / 2, 50 * k), title, font=f, fill=C['ink'])
        for x in range(50, w - 50, 22): dr.line([x * k, 112 * k, (x + 11) * k, 112 * k], fill=C['stone'], width=3 * k)
    sp = supersample(dr_, w, h)
    return sp


# ---------------- formats ----------------
def draw_body(fr, r, lt, dur, out):
    d = ImageDraw.Draw(fr)
    f = r['fmt']; items = r['items']
    a0 = ease_out(lt / 0.5) * out
    if r.get('heading') and f != 'chat':
        text_block(d, r['heading'], font('serif_black', 70), L('ink', a0), 400, maxw=920, lh=1.15)
    hy = 400 + (len(wrap(r['heading'], font('serif_black', 70), 920)) * 92 if r.get('heading') else 0)
    at = lambda i, per: 0.8 + i * per

    if f == 'list':
        fi, fn = font('sans_semi', 48), font('serif_it', 40)
        y = hy + 70; mark = r.get('mark', 'tick')
        for i, it in enumerate(items):
            txt, note = (it if isinstance(it, tuple) else (it, None))
            b = ease_out((lt - at(i, 1.35)) / 0.35) * out
            lines = wrap(txt, fi, 800)
            hh = len(lines) * 60 + (50 if note and mark != 'stat' else 0)
            if b > 0:
                xo = (1 - b) * 40
                if mark == 'tick': tick(d, 90 + xo, y + 8, 42, L('forest', b))
                elif mark == 'cross': cross(d, 92 + xo, y + 10, 36, L('rose', b))
                elif mark == 'heart':
                    hx, hy2 = 112 + xo, y + 30
                    d.ellipse([hx - 22, hy2 - 22, hx, hy2], fill=L('rose', b)); d.ellipse([hx - 2, hy2 - 22, hx + 20, hy2], fill=L('rose', b))
                    d.polygon([(hx - 22, hy2 - 8), (hx + 20, hy2 - 8), (hx - 1, hy2 + 22)], fill=L('rose', b))
                else:
                    d.ellipse([88 + xo, y + 2, 140 + xo, y + 54], fill=L('forest', b))
                    s = str(i + 1); d.text((114 + xo - text_w(s, font('sans_xbold', 30)) / 2, y + 9), s, font=font('sans_xbold', 30), fill=L('cream', b))
                yy = y
                for ln in lines: d.text((170 + xo, yy), ln, font=fi, fill=L('ink', b)); yy += 60
                if note and mark == 'stat':
                    fs_ = font('sans_xbold', 64); d.text((990 - text_w(note, fs_), y - 8), note, font=fs_, fill=L('saddle', b))
                elif note: d.text((170 + xo, yy + 2), note, font=fn, fill=L('saddle', b))
            y += hh + 44

    elif f == 'counter':
        tracked(d, (W / 2, 520), r['title'].upper(), font('sans_bold', 28), L('saddle', a0), track=5, anchor='m')
        fv, fc = font('sans_xbold', 210), font('serif_it', 62)
        cur = -1
        for i in range(len(items)):
            if lt >= at(i, 1.7): cur = i
        if cur >= 0:
            v, cap = items[cur]
            k = clamp((lt - at(cur, 1.7)) / 0.3); pop = 1 + 0.12 * (1 - k)
            sz = 210
            while text_w(v, font('sans_xbold', sz)) > 900: sz -= 6
            fvv = font('sans_xbold', int(sz * pop))
            d.text((W / 2 - text_w(v, fvv) / 2, 700 - (pop - 1) * 120), v, font=fvv, fill=L('saddle', out))
            text_block(d, cap, fc, L('ink', ease_out(k * 1.5) * out), 980, maxw=900)
            # dots
            n = len(items)
            for j in range(n):
                cx = W / 2 + (j - (n - 1) / 2) * 44
                d.ellipse([cx - 10, 1300 - 10, cx + 10, 1300 + 10], fill=L('saddle' if j <= cur else 'stone', out))

    elif f == 'timeline':
        fc, ft = font('sans_xbold', 34), font('sans_semi', 46)
        y = hy + 70
        d.line([155, y + 20, 155, y + 20 + (len(items) - 1) * 150 * clamp((lt - 0.6) / (len(items) * 1.45))], fill=L('stone', out), width=4)
        for i, (clock, txt) in enumerate(items):
            b = ease_out((lt - at(i, 1.45)) / 0.35) * out
            if b <= 0: continue
            d.rounded_rectangle([70, y, 240, y + 58], radius=29, fill=L('forest', b))
            d.text((155 - text_w(clock, fc) / 2, y + 9), clock, font=fc, fill=L('cream', b))
            yy = y + 4
            for ln in wrap(txt, ft, 740): d.text((276 + (1 - b) * 30, yy), ln, font=ft, fill=L('ink', b)); yy += 56
            y += 150

    elif f == 'chat':
        msgs = tuple((at(i, 1.5),) + tuple(m) for i, m in enumerate(items))
        chat_stack(fr, lt, msgs, top=380, bottom=1650, out=out)
        d = ImageDraw.Draw(fr)
        lab = r.get('heading', 'YARD WHATSAPP')
        fp = font('sans_xbold', 28); bw = text_w(lab, fp) + 3 * len(lab) + 60
        d.rounded_rectangle([W / 2 - bw / 2, 250, W / 2 + bw / 2, 310], radius=30, fill=L('forest', a0))
        tracked(d, (W / 2, 264), lab, fp, L('cream', a0), track=3, anchor='m')

    elif f == 'vs':
        lh_, rh_ = r.get('cols', ('PLANNED', 'ACTUALLY'))
        fh, fi = font('sans_xbold', 30), font('sans_semi', 42)
        tracked(d, (290, hy + 40), lh_, fh, L('forest', a0), track=5, anchor='m')
        tracked(d, (790, hy + 40), rh_, fh, L('rose', a0), track=5, anchor='m')
        d.line([540, hy + 30, 540, hy + 30 + len(items) * 190 * a0], fill=L('stone', a0), width=3)
        y = hy + 120
        for i, (lt_, rt_) in enumerate(items):
            b = ease_out((lt - at(i, 2.2)) / 0.35) * out
            c = ease_out((lt - at(i, 2.2) - 0.9) / 0.35) * out
            if b > 0:
                yy = y
                lines = wrap(lt_, fi, 420)
                for ln in lines:
                    tw = text_w(ln, fi); d.text((290 - tw / 2, yy), ln, font=fi, fill=L('ink', b * (1 - 0.45 * c)))
                    if c > 0: d.line([290 - tw / 2 - 6, yy + 30, 290 - tw / 2 - 6 + (tw + 12) * c, yy + 30], fill=L('rose', c), width=5)
                    yy += 54
            if c > 0:
                yy = y
                for ln in wrap(rt_, fi, 420):
                    tw = text_w(ln, fi); d.text((790 - tw / 2, yy + (1 - c) * 20), ln, font=fi, fill=L('saddle', c)); yy += 54
            y += 190

    elif f == 'receipt':
        title, total, foot = r.get('rtitle', 'RECEIPT'), r['total'], r.get('foot')
        sp = receipt(r['slug'], title, tuple(items), total, foot)
        a = ease_out(lt / 0.5)
        top = hy + 40 + (1 - a) * 200
        x0 = W / 2 - sp.width / 2
        fr.paste(sp.convert('RGB'), (int(x0), int(top)), sp)
        d = ImageDraw.Draw(fr)
        fi, fa = font('sans_semi', 40), font('sans_bold', 40)
        y = top + 140
        for i, (name, amt) in enumerate(items):
            b = clamp((lt - at(i, 1.0)) / 0.2)
            if b <= 0: break
            col = mix((252, 250, 244), C['ink'], b)
            d.text((x0 + 50, y), name, font=fi, fill=col)
            d.text((x0 + sp.width - 50 - text_w(amt, fa), y), amt, font=fa, fill=col)
            y += 74
        tb = clamp((lt - at(len(items), 1.0)) / 0.3)
        if tb > 0:
            yl = top + 140 + len(items) * 74 + 10
            d.line([x0 + 50, yl, x0 + sp.width - 50, yl], fill=C['ink'], width=4)
            ft = font('sans_xbold', int(50 * (1 + 0.15 * (1 - tb))))
            d.text((x0 + 50, yl + 30), total[0], font=font('sans_xbold', 40), fill=C['ink'])
            d.text((x0 + sp.width - 50 - text_w(total[1], ft), yl + 24), total[1], font=ft, fill=C['saddle'])
            if foot:
                fc = clamp((lt - at(len(items), 1.0) - 0.8) / 0.3)
                if fc > 0:
                    d.text((W / 2 - text_w(foot, font('serif_it', 38)) / 2, yl + 110), foot, font=font('serif_it', 38),
                           fill=mix((252, 250, 244), C['rose'], fc))

    elif f == 'quote':
        fq = font('serif_black', 260)
        d.text((W / 2 - text_w('“', fq) / 2, 330), '“', font=fq, fill=L('taupe', a0))
        colors = {'n': L('ink', out), 'hi': L('saddle', out)}
        rich_block(d, toks(items[0]), font('serif', 80), 680, 900, 1.22, (lt - 0.3) * 3.2, colors, C['linen'])


def make(r):
    sc = scenes(r); total = sc[-1][1]
    stag, tbg, _ = SEASON[r['season']]

    def frame(i, t):
        for s, e, kind in sc:
            if s <= t < e: break
        lt, dur = t - s, e - s
        out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
        bg = tbg if kind == 'title' else 'linen'
        fr = new_frame(C[bg]); d = ImageDraw.Draw(fr)
        if kind == 'title':
            a = ease_out(lt / 0.5) * out; b = ease_out((lt - 0.35) / 0.5) * out
            M = lambda col, k: mix(C[tbg], C[col], clamp(k))
            tracked(d, (W / 2, 560), 'HORSE OWNER CONFESSIONS', font('sans_bold', 32), M('taupe' if tbg == 'forest' else 'cream', a), track=8, anchor='m')
            fp = font('sans_xbold', 34); bw = text_w(stag, fp) + 4 * len(stag) + 70
            d.rounded_rectangle([W / 2 - bw / 2, 630, W / 2 + bw / 2, 700], radius=35, fill=M('gold_d' if tbg == 'forest' else 'cream', b))
            tracked(d, (W / 2, 645), stag, fp, M('white' if tbg == 'forest' else 'rose', b), track=4, anchor='m')
            c = ease_out((lt - 0.6) / 0.5) * out
            text_block(d, r['title'], font('serif_black', 104), M('cream', c), 780 + (1 - c) * 20, maxw=920, lh=1.12)
        elif kind == 'body':
            draw_body(fr, r, lt, dur, out)
        elif kind == 'punch':
            a = ease_out((lt - 0.1) / 0.5) * out
            y = text_block(d, r['punch'], font('serif', 82), L('ink', a), 600, maxw=900, lh=1.2)
            if r.get('punch2'):
                b = ease_out((lt - 1.9) / 0.5) * out
                text_block(d, r['punch2'], font('serif_it', 58), L('saddle', b), y + 60, maxw=880, lh=1.25)
        elif kind == 'app':
            kind_, title, lines, status = r['app']
            a = ease_out(lt / 0.4) * out
            tracked(d, (W / 2, 470), 'MEANWHILE, ON HOOF & HOME', font('sans_bold', 30), L('saddle', a), track=6, anchor='m')
            (sp, pad), h = app_card(kind_, title, tuple(lines), status)
            k = back_out(clamp((lt - 0.2) / 0.45))
            cy = 960
            paste(fr, sp, W / 2, cy + (1 - k) * 80, scale=0.9 + 0.1 * k, alpha=clamp(k) * out)
            if status:
                status_pill(fr, W / 2 + 450 - 50 - 140, cy + h / 2 - 66 + (1 - k) * 80, status, clamp((lt - 1.3) / 0.35) * out)
        elif kind == 'end':
            a = ease_out(lt / 0.5)
            paste(fr, logo('forest', 440), W / 2, 640, scale=0.94 + 0.06 * a, alpha=a)
            b = ease_out((lt - 0.4) / 0.5)
            y = text_block(d, r.get('end', 'You’ve got horses to look after. Not another WhatsApp group.'), font('serif_it', 56),
                           L('forest', b), 900, maxw=820, lh=1.3)
            c = ease_out((lt - 0.9) / 0.5)
            d.rectangle([W / 2 - 60, y + 50, W / 2 + 60, y + 54], fill=L('taupe', c))
            tracked(d, (W / 2, y + 100), 'HOOF & HOME · LINK IN BIO', font('sans_bold', 32), L('saddle', c), track=4, anchor='m')
        return fr

    ev = [(sc[1][0], sfx_whoosh()), (sc[2][0], sfx_whoosh()), (sc[3][0] + 0.2, sfx_pop()), (sc[3][0] + 1.3, sfx_ding())]
    b0 = sc[1][0]; f = r['fmt']; n = len(r['items'])
    if f == 'quote':
        for j, _ in enumerate(r['items'][0].split()): ev.append((b0 + 0.3 + j / 3.2, sfx_tick(j)))
    else:
        per = {'list': 1.35, 'counter': 1.7, 'timeline': 1.45, 'chat': 1.5, 'vs': 2.2, 'receipt': 1.0}[f]
        for j in range(n):
            ev.append((b0 + 0.8 + j * per, sfx_pop() if f in ('list', 'chat', 'timeline', 'vs') else sfx_tick(j) if f == 'receipt' else sfx_thud()))
            if f == 'vs': ev.append((b0 + 0.8 + j * per + 0.9, sfx_click()))
        if f == 'receipt': ev.append((b0 + 0.8 + n, sfx_ding()))
    return frame, ev, total


def out_path(r):
    folder = os.path.join(VIDEOS, SEASON[r['season']][2]); os.makedirs(folder, exist_ok=True)
    return os.path.join(folder, f"{r['n']:02d}-{r['slug']}.mp4")


if __name__ == '__main__':
    key = sys.argv[1]; times = sys.argv[2:]
    sel = [r for r in REELS if key in ('all', r['season'], r['slug'])]
    for r in sel:
        frame, ev, total = make(r)
        if times:
            for tt in times: frame(0, float(tt)).save(f"/tmp/claude-0/s/558631035221/scratchpad/rs_{r['slug']}_{tt}.png")
        else:
            p = out_path(r); render(p, total, frame, ev); os.remove(p.replace('.mp4', '.wav')); print(p, round(total, 1))
