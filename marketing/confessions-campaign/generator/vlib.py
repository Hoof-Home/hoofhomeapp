"""Tiny frame-by-frame video engine for the Confessions series (PIL + numpy + ffmpeg)."""
import math, random, subprocess, wave, functools, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS, SR = 1080, 1920, 30, 44100
HERE = os.path.dirname(os.path.abspath(__file__))
FD = os.path.join(HERE, 'fonts') + '/'
VIDEOS = os.path.join(HERE, '..', 'videos')
FONTS = {
    'serif': FD + 'PlayfairDisplay_700Bold.ttf',
    'serif_black': FD + 'PlayfairDisplay_900Black.ttf',
    'serif_it': FD + 'PlayfairDisplay_400Regular_Italic.ttf',
    'serif_bit': FD + 'PlayfairDisplay_700Bold_Italic.ttf',
    'sans': FD + 'Montserrat_500Medium.ttf',
    'sans_semi': FD + 'Montserrat_600SemiBold.ttf',
    'sans_bold': FD + 'Montserrat_700Bold.ttf',
    'sans_xbold': FD + 'Montserrat_800ExtraBold.ttf',
}
ASSETS = os.path.join(HERE, '..', '..', '..', 'assets') + '/'

C = dict(forest=(27, 53, 38), cream=(245, 231, 214), linen=(248, 241, 231), paper=(253, 249, 243),
         saddle=(122, 74, 52), taupe=(184, 163, 140), ink=(31, 42, 34), muted=(110, 102, 91),
         stone=(221, 208, 191), oat=(239, 228, 212), gold=(211, 179, 112), gold_d=(170, 135, 70),
         rose=(158, 74, 63), white=(255, 255, 255), forest_soft=(75, 97, 82), wood_d=(92, 58, 40))


@functools.lru_cache(None)
def font(name, size):
    return ImageFont.truetype(FONTS[name], size)


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease_out(t):
    t = clamp(t); return 1 - (1 - t) ** 3


def ease_in_out(t):
    t = clamp(t); return 3 * t * t - 2 * t * t * t


def back_out(t, s=1.7):
    t = clamp(t) - 1; return t * t * ((s + 1) * t + s) + 1


def lerp(a, b, t):
    return a + (b - a) * t


def mix(c1, c2, t):
    t = clamp(t); return tuple(int(round(lerp(a, b, t))) for a, b in zip(c1, c2))


# ---------- backgrounds (flat colour with faint grain + vignette) ----------
@functools.lru_cache(None)
def background(col):
    rng = np.random.default_rng(7)
    base = np.ones((H, W, 3), np.float32) * np.array(col, np.float32)
    grain = rng.normal(0, 3.2, (H, W, 1)).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - W / 2) / (W * 0.75)) ** 2 + ((yy - H / 2) / (H * 0.75)) ** 2)
    vig = 1 - 0.10 * np.clip(d, 0, 1.4) ** 2
    out = np.clip(base * vig[..., None] + grain, 0, 255).astype(np.uint8)
    return Image.fromarray(out, 'RGB')


def new_frame(col):
    return background(col).copy()


# ---------- text ----------
def text_w(s, f):
    return f.getlength(s)


def wrap(text, f, maxw):
    lines = []
    for para in text.split('\n'):
        words, cur = para.split(' '), ''
        for w in words:
            t = (cur + ' ' + w).strip()
            if text_w(t, f) <= maxw or not cur:
                cur = t
            else:
                lines.append(cur); cur = w
        lines.append(cur)
    return lines


def tracked(draw, xy, s, f, fill, track=0, anchor='l'):
    """Draw letter-spaced text. anchor l/m/r horizontally, y is the top of the line box."""
    total = sum(text_w(ch, f) for ch in s) + track * (len(s) - 1)
    x, y = xy
    if anchor == 'm': x -= total / 2
    elif anchor == 'r': x -= total
    for ch in s:
        draw.text((x, y), ch, font=f, fill=fill)
        x += text_w(ch, f) + track
    return total


def text_block(draw, text, f, fill, y, maxw=880, lh=1.25, align='m', x=None, chars=None):
    """Wrapped text centred on the frame (or left at x). chars limits characters shown (typewriter)."""
    lines = wrap(text, f, maxw)
    asc, desc = f.getmetrics(); step = (asc + desc) * lh
    left = chars if chars is not None else 10 ** 9
    for i, ln in enumerate(lines):
        if left <= 0: break
        shown = ln[:left]; left -= len(ln) + 1
        if align == 'm':
            draw.text((W / 2 - text_w(ln, f) / 2, y + i * step), shown, font=f, fill=fill)
        else:
            draw.text((x, y + i * step), shown, font=f, fill=fill)
    return y + len(lines) * step


def rich_block(draw, tokens, f, y, maxw, lh, n_words, colors, bg, word_fade=0.0, underline=True):
    """tokens: list of (word, style). Reveal first n_words (float, partial = fade). Centred lines."""
    sp = text_w(' ', f)
    lines, cur, cw = [], [], 0
    for w, st in tokens:
        ww = text_w(w, f)
        if cur and cw + sp + ww > maxw:
            lines.append((cur, cw)); cur, cw = [], 0
        cw = cw + (sp if cur else 0) + ww; cur.append((w, st, ww))
    if cur: lines.append((cur, cw))
    asc, desc = f.getmetrics(); step = (asc + desc) * lh
    idx = 0
    for li, (ln, lw) in enumerate(lines):
        x = W / 2 - lw / 2; yy = y + li * step
        for w, st, ww in ln:
            a = clamp(n_words - idx)
            if a > 0:
                col = mix(bg, colors[st], a)
                dy = (1 - ease_out(a)) * 18
                draw.text((x, yy + dy), w, font=f, fill=col)
                if st == 'hi' and underline and a >= 1:
                    draw.rectangle([x, yy + asc + 8, x + ww, yy + asc + 14], fill=colors['hi'])
            x += ww + sp; idx += 1
    return y + len(lines) * step


def header(draw, num, dark=False):
    col = C['taupe'] if dark else C['saddle']
    f = font('sans_bold', 26)
    tracked(draw, (W / 2, 230), f'LIVERY YARD OWNER CONFESSIONS  ·  NO. {num}', f, col, track=3, anchor='m')


# ---------- sprites ----------
def supersample(fn, w, h, k=2):
    """Draw at k× then downsample for smooth edges. fn(img, draw, k)."""
    im = Image.new('RGBA', (w * k, h * k), (0, 0, 0, 0))
    fn(im, ImageDraw.Draw(im), k)
    return im.resize((w, h), Image.LANCZOS)


def with_shadow(sprite, blur=18, off=(0, 10), alpha=60):
    pad = blur * 2
    w, h = sprite.size
    out = Image.new('RGBA', (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    sh = Image.new('RGBA', out.size, (0, 0, 0, 0))
    a = sprite.split()[3].point(lambda v: v * alpha // 255)
    blk = Image.new('RGBA', sprite.size, (20, 30, 20, 255)); blk.putalpha(a)
    sh.paste(blk, (pad + off[0], pad + off[1]))
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    out = Image.alpha_composite(out, sh)
    out.alpha_composite(sprite, (pad, pad))
    return out, pad


def paste(frame, sprite, cx, cy, scale=1.0, alpha=1.0, rot=0.0):
    """Paste RGBA sprite centred at (cx, cy)."""
    if alpha <= 0.001 or scale <= 0.01: return
    s = sprite
    if abs(scale - 1) > 1e-3:
        s = s.resize((max(1, int(s.width * scale)), max(1, int(s.height * scale))), Image.BILINEAR)
    if abs(rot) > 0.05:
        s = s.rotate(rot, resample=Image.BICUBIC, expand=True)
    if alpha < 0.999:
        s = s.copy(); s.putalpha(s.split()[3].point(lambda v: int(v * alpha)))
    frame.paste(s, (int(cx - s.width / 2), int(cy - s.height / 2)), s)


@functools.lru_cache(None)
def bubble(name, msg, time, maxw=880, name_col='saddle', out=False):
    """Chat bubble sprite. out=True: the yard owner's own message (green, right side)."""
    fm = font('sans', 42); fn = font('sans_semi', 30)
    lines = wrap(msg, fm, maxw - 80)
    asc, desc = fm.getmetrics(); lh = (asc + desc) * 1.15
    has_name = bool(name)
    tw = max([text_w(l, fm) for l in lines] + [text_w(name, fn) + 20 if has_name else 0])
    w = int(min(maxw, tw + 80 + 110)); h = int(30 + (44 if has_name else 0) + len(lines) * lh + 34)
    bg = C['forest'] if out else C['white']; fg = C['cream'] if out else C['ink']
    sub = C['taupe'] if out else C['muted']

    def d(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k - 1, h * k - 1], radius=34 * k, fill=bg)
        y = 26 * k
        if has_name:
            dr.text((40 * k, 26 * k), name, font=font('sans_semi', 30 * k), fill=sub if out else C[name_col]); y += 44 * k
        for ln in lines:
            dr.text((40 * k, y), ln, font=font('sans', 42 * k), fill=fg); y += lh * k
        tws = text_w(time, font('sans', 26 * k))
        dr.text((w * k - 30 * k - tws, h * k - 46 * k), time, font=font('sans', 26 * k), fill=sub)
    sp = supersample(d, w, h)
    return with_shadow(sp, blur=16, off=(0, 8), alpha=45)


@functools.lru_cache(None)
def logo(kind, width):
    im = Image.open(ASSETS + f'logo-{kind}.png').convert('RGBA')
    return im.resize((width, int(im.height * width / im.width)), Image.LANCZOS)


# ---------- shared scenes ----------
def scene_title(fr, t, dur, num, subtitle):
    d = ImageDraw.Draw(fr)
    a = ease_out(t / 0.5); out = 1 - ease_out((t - (dur - 0.25)) / 0.25)
    k = a * out
    bg = C['forest']
    f1 = font('sans_bold', 34)
    tracked(d, (W / 2, 640 - (1 - a) * 30), 'LIVERY YARD OWNER', f1, mix(bg, C['taupe'], k), track=10, anchor='m')
    f2 = font('serif_black', 150)
    s = 'Confessions'
    d.text((W / 2 - text_w(s, f2) / 2, 700 - (1 - a) * 20), s, font=f2, fill=mix(bg, C['cream'], k))
    b = ease_out((t - 0.35) / 0.5) * out
    # number badge
    f3 = font('sans_xbold', 40)
    lab = f'NO. {num}'
    bw = text_w(lab, f3) + 80
    x0, y0 = W / 2 - bw / 2, 930
    d.rounded_rectangle([x0, y0, x0 + bw, y0 + 76], radius=38, fill=mix(bg, C['saddle'], b))
    tracked(d, (W / 2, y0 + 14), lab, f3, mix(bg, C['cream'], b), track=4, anchor='m')
    c = ease_out((t - 0.6) / 0.5) * out
    f4 = font('serif_it', 64)
    d.text((W / 2 - text_w(subtitle, f4) / 2, 1060), subtitle, font=f4, fill=mix(bg, C['cream'], c))


def scene_anon(fr, t, dur, num, sfx=None, t0=0):
    d = ImageDraw.Draw(fr); header(d, num)
    s = 'An anonymous yard owner has confessed…'
    f = font('serif_it', 74)
    n = int(clamp((t - 0.2) / 1.7) * len(s))
    out = 1 - ease_out((t - (dur - 0.3)) / 0.3)
    text_block(d, s, f, mix(C['linen'], C['ink'], out), 760, maxw=860, lh=1.3, chars=n)


def scene_quote(fr, t, dur, num, tokens, size=82, y=None, wps=6.0):
    d = ImageDraw.Draw(fr); header(d, num)
    f = font('serif', size)
    out = 1 - ease_out((t - (dur - 0.3)) / 0.3)
    colors = {'n': mix(C['linen'], C['ink'], out), 'hi': mix(C['linen'], C['saddle'], out)}
    fq = font('serif_black', 260)
    d.text((W / 2 - text_w('“', fq) / 2, 330), '“', font=fq, fill=mix(C['linen'], C['taupe'], ease_out(t / 0.4) * out))
    rich_block(d, tokens, f, y or 680, 880, 1.22, (t - 0.15) * wps, colors, C['linen'])


def toks(s):
    """Words starting with * are highlighted: 'say *just *a *quick *question' """
    return [(w[1:], 'hi') if w.startswith('*') else (w, 'n') for w in s.split(' ')]


def scene_signoff(fr, t, dur, lines):
    """lines: list of (text, fontname, size, colour, appear_at)."""
    d = ImageDraw.Draw(fr)
    out = 1 - ease_out((t - (dur - 0.3)) / 0.3)
    y = 760 - (len(lines) - 3) * 40
    for text, fn, size, col, at in lines:
        f = font(fn, size)
        a = ease_out((t - at) / 0.45) * out
        yy = y + (1 - a) * 24
        y = text_block(d, text, f, mix(C['forest'], C[col], a), yy, maxw=900, lh=1.2) - (1 - a) * 24 + 24


def scene_end(fr, t, dur, extra=None):
    d = ImageDraw.Draw(fr)
    a = ease_out(t / 0.5)
    lg = logo('forest', 520)
    paste(fr, lg, W / 2, 640, scale=0.94 + 0.06 * a, alpha=a)
    b = ease_out((t - 0.4) / 0.5)
    f = font('serif_it', 56)
    y = text_block(d, 'You didn’t become a yard owner to spend your life doing admin.', f,
                   mix(C['linen'], C['forest'], b), 930, maxw=820, lh=1.3)
    c = ease_out((t - 0.9) / 0.5)
    d.rectangle([W / 2 - 60, y + 50, W / 2 + 60, y + 54], fill=mix(C['linen'], C['taupe'], c))
    fs = font('sans_bold', 32)
    tracked(d, (W / 2, y + 100), extra or 'CONFESS ANONYMOUSLY · LINK IN BIO', fs, mix(C['linen'], C['saddle'], c), track=4, anchor='m')


# ---------- audio ----------
def _env(n, decay):
    t = np.arange(n) / SR; return np.exp(-t / decay)


def sfx_clink(seed=0):
    r = np.random.default_rng(seed); n = int(SR * 0.6); t = np.arange(n) / SR
    fr = [2650, 4120, 5480, 7010]; s = np.zeros(n)
    for i, f in enumerate(fr):
        f2 = f * (1 + r.uniform(-0.03, 0.03))
        s += np.sin(2 * np.pi * f2 * t) * _env(n, 0.18 / (i + 1)) / (i + 1)
    s += r.normal(0, 1, n) * _env(n, 0.004) * 0.6
    return s * 0.35


def sfx_pop():
    n = int(SR * 0.09); t = np.arange(n) / SR
    f = 520 + 700 * t / t[-1]
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(n, 0.025) * 0.4


def sfx_tick(seed=0):
    r = np.random.default_rng(seed); n = int(SR * 0.025)
    s = r.normal(0, 1, n) * _env(n, 0.003)
    s = np.convolve(s, np.ones(4) / 4, 'same')
    return s * 0.12


def sfx_thud():
    n = int(SR * 0.7); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * (70 + 40 * np.exp(-t / 0.05)) * t) * _env(n, 0.18)
    s += np.random.default_rng(3).normal(0, 1, n) * _env(n, 0.02) * 0.3
    return s * 0.8


def sfx_whoosh():
    n = int(SR * 0.45); r = np.random.default_rng(5); s = r.normal(0, 1, n)
    k = np.ones(40) / 40; s = np.convolve(s, k, 'same')
    env = np.sin(np.pi * np.arange(n) / n) ** 2
    return s * env * 0.5


def sfx_click():
    n = int(SR * 0.04); r = np.random.default_rng(9)
    return r.normal(0, 1, n) * _env(n, 0.002) * 0.35


def sfx_ding():
    n = int(SR * 1.2); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 880 * t) + 0.4 * np.sin(2 * np.pi * 1320 * t)) * _env(n, 0.35) * 0.18


def render(path, total, draw_frame, events):
    """draw_frame(i, t) -> PIL RGB frame. events: list of (time, ndarray)."""
    nframes = int(round(total * FPS))
    n = int(total * SR) + SR
    audio = np.zeros(n)
    for at, snd in events:
        i = int(at * SR)
        if i < 0 or i >= n: continue
        m = min(len(snd), n - i); audio[i:i + m] += snd[:m]
    peak = np.max(np.abs(audio)) or 1
    if peak > 0.95: audio *= 0.95 / peak
    pcm = (audio[: int(total * SR)] * 32767).astype(np.int16)
    wav = path.replace('.mp4', '.wav')
    with wave.open(wav, 'wb') as wv:
        wv.setnchannels(1); wv.setsampwidth(2); wv.setframerate(SR); wv.writeframes(pcm.tobytes())
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
           '-i', '-', '-i', wav, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
           '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-shortest', '-movflags', '+faststart', path]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(nframes):
        p.stdin.write(draw_frame(i, i / FPS).convert('RGB').tobytes())
    p.stdin.close(); p.wait()
    return p.returncode


def chat_stack(fr, t, msgs, top=300, bottom=1000, x=70, out=1.0, gap=18, name_col='saddle', bg='linen'):
    """msgs: (at, name, msg, clock). Stacks bubbles, scrolling up when they overflow [top, bottom]."""
    items = []
    y = 0
    for m in msgs:
        at, name, msg, clock = m[:4]; is_out = len(m) > 4 and m[4]
        sp, pad = bubble(name, msg, clock, name_col=name_col, out=is_out)
        hh = sp.height - pad * 2
        items.append((at, sp, pad, y, hh, is_out)); y += hh + gap
    # scroll offset
    off, prev = 0.0, 0.0
    for at, sp, pad, yy, hh, _ in items:
        need = max(0.0, top + yy + hh - bottom)
        if t >= at:
            off = lerp(prev, need, ease_out((t - at) / 0.35)); prev = need
    for at, sp, pad, yy, hh, is_out in items:
        if t < at: continue
        a = back_out((t - at) / 0.35)
        cy = top + yy - off
        vis = clamp((cy + hh - top + 40) / 120)
        cx = (W - x - (sp.width / 2 - pad)) if is_out else (x + sp.width / 2 - pad)
        paste(fr, sp, cx, cy + sp.height / 2 - pad, scale=0.85 + 0.15 * a, alpha=clamp(a) * out * vis)

    # fade bubbles out under the header
    band = background(C[bg]).crop((0, 0, W, top))
    m = Image.new('L', (1, top), 0)
    for yy in range(top):
        m.putpixel((0, yy), int(255 * clamp((top - yy) / 50)))
    fr.paste(band, (0, 0), m.resize((W, top)))


# ---------- episode template ----------
def make_episode(num, subtitle, quote, main, main_dur, closing, closing2=None, signoff='confession',
                 end_extra=None, main_events=(), quote_size=78, quote_dur=None, main_bg='linen'):
    """Builds frame() and events for a standard episode. main(fr, lt, dur) -> fr, drawn on main_bg."""
    qd = quote_dur or clamp(2.2 + len(quote.split()) / 5.5, 4.2, 6.4)
    parts = [('title', 2.4), ('anon', 3.0), ('quote', qd), ('main', main_dur), ('closing', 5.0 if closing2 else 3.6),
             ('signoff', 4.4), ('end', 3.6)]
    scenes, t0 = [], 0.0
    for k, d in parts:
        scenes.append((t0, t0 + d, k)); t0 += d
    total = t0
    bgs = {'title': 'forest', 'signoff': 'forest', 'main': main_bg}
    mstart = scenes[3][0]

    def frame(i, t):
        for s, e, kind in scenes:
            if s <= t < e: break
        lt, dur = t - s, e - s
        fr = new_frame(C[bgs.get(kind, 'linen')])
        d = ImageDraw.Draw(fr)
        out = 1 - ease_out((lt - (dur - 0.3)) / 0.3)
        if kind == 'title':
            scene_title(fr, lt, dur, num, subtitle)
        elif kind == 'anon':
            scene_anon(fr, lt, dur, num)
        elif kind == 'quote':
            scene_quote(fr, lt, dur, num, toks(quote), size=quote_size)
        elif kind == 'main':
            fr = main(fr, lt, dur)
            if out < 1: fr = Image.blend(new_frame(C[main_bg]), fr, out)
        elif kind == 'closing':
            header(d, num)
            a = ease_out((lt - 0.1) / 0.5) * out
            y = text_block(d, closing, font('serif', 86), mix(C['linen'], C['ink'], a), 620, maxw=880, lh=1.2)
            if closing2:
                b = ease_out((lt - 2.3) / 0.5) * out
                text_block(d, closing2, font('serif_it', 56), mix(C['linen'], C['saddle'], b), y + 60, maxw=860)
        elif kind == 'signoff':
            if signoff == 'organisation':
                scene_signoff(fr, lt, dur, [('Hoof & Home.', 'serif', 100, 'cream', 0.1),
                                            ('Because clearly we need some', 'serif_it', 66, 'taupe', 1.0),
                                            ('bloody organisation.', 'serif_bit', 84, 'cream', 1.7)])
            else:
                scene_signoff(fr, lt, dur, [('Confession received.', 'serif', 92, 'cream', 0.1),
                                            ('No judgement.', 'serif', 92, 'cream', 0.9),
                                            ('Well, minimal judgement.', 'serif_it', 64, 'taupe', 2.0)])
        elif kind == 'end':
            scene_end(fr, lt, dur, end_extra)
        return fr

    ev = []
    s = 'An anonymous yard owner has confessed…'
    for j in range(len(s)):
        if s[j] != ' ': ev.append((2.6 + 1.7 * j / len(s), sfx_tick(j)))
    for at, snd in main_events: ev.append((mstart + at, snd))
    ev.append((scenes[5][0], sfx_whoosh()))
    return frame, ev, total, mstart
