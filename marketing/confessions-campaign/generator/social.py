"""Static social assets for the Confessions campaign."""
import os, functools
import numpy as np
from PIL import Image, ImageDraw
from vlib import C, font, wrap, text_w, logo, supersample, with_shadow, clamp
import ep18

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'social')
for sub in ['confession-cards', 'carousel-things-i-shouldnt-have-to-explain', 'stories', 'bingo', 'printables']:
    os.makedirs(f'{OUT}/{sub}', exist_ok=True)


@functools.lru_cache(None)
def _bg(col, w, h):
    rng = np.random.default_rng(11)
    base = np.ones((h, w, 3), np.float32) * np.array(col, np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - w / 2) / (w * 0.75)) ** 2 + ((yy - h / 2) / (h * 0.75)) ** 2)
    out = base * (1 - 0.09 * np.clip(d, 0, 1.4) ** 2)[..., None] + rng.normal(0, 3, (h, w, 1))
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')


def canvas(col, w=1080, h=1350):
    im = _bg(col, w, h).copy(); return im, ImageDraw.Draw(im)


def trk(d, x, y, s, f, fill, tr=0, anchor='m'):
    tot = sum(text_w(c, f) for c in s) + tr * (len(s) - 1)
    x = x - tot / 2 if anchor == 'm' else x
    for c in s:
        d.text((x, y), c, font=f, fill=fill); x += text_w(c, f) + tr
    return tot


def centred(d, txt, f, fill, y, w=1080, maxw=900, lh=1.22):
    lines = wrap(txt, f, maxw); a, de = f.getmetrics(); st = (a + de) * lh
    for i, ln in enumerate(lines):
        d.text((w / 2 - text_w(ln, f) / 2, y + i * st), ln, font=f, fill=fill)
    return y + len(lines) * st


def fit(txt, fname, maxw, maxh, start, lh=1.22, minsize=40):
    s = start
    while s > minsize:
        f = font(fname, s); a, de = f.getmetrics()
        if len(wrap(txt, f, maxw)) * (a + de) * lh <= maxh: return f
        s -= 2
    return font(fname, minsize)


def paste_logo(im, kind, width, cx, cy):
    lg = logo(kind, width); im.paste(lg, (int(cx - lg.width / 2), int(cy - lg.height / 2)), lg)


def badge(d, cx, y, label, bg, fg, size=30):
    f = font('sans_xbold', size); bw = text_w(label, f) + 4 * (len(label) - 1) + 56
    d.rounded_rectangle([cx - bw / 2, y, cx + bw / 2, y + size + 30], radius=(size + 30) / 2, fill=bg)
    trk(d, cx, y + 12, label, f, fg, 4)


# ---------------- 20 confession cards ----------------
CONFESSIONS = [
    ('I’ve got a WhatsApp group for the liveries, a WhatsApp group for staff, a Facebook group for announcements and a personal phone full of people who apparently don’t understand any of the above.', 'mild'),
    ('I’ve deliberately not replied to a message, because if I answer one question I’ll be signing up for another 45 minutes of unpaid customer service.', 'medium'),
    ('I’ve got a livery who could find a lost contact lens in a haystack but somehow can’t find the enormous noticeboard directly outside their stable.', 'medium'),
    ('I’ve considered putting a £1 charge on every time someone says ‘just a quick question’. I’d have paid off the arena by now.', 'medium'),
    ('I’ve sent the same announcement four times, in three different places, and still had someone tell me they didn’t know about it. I’m considering hiring a town crier.', 'mild'),
    ('Sometimes I move the yard furniture around just to see if anyone notices. They don’t. But they’ll notice if I move their horse’s bucket six inches.', 'mild'),
    ('I’ve spent an entire Sunday sorting next week’s rota, only to have someone message me at 10pm asking if they can swap their Tuesday.', 'medium'),
    ('I’ve got a folder called IMPORTANT, a spreadsheet called FINAL, and another called FINAL FINAL. None of them contain the information I’m currently looking for.', 'mild'),
    ('I’ve genuinely considered turning my phone off and pretending I’ve moved abroad. Unfortunately, the horses would still need feeding.', 'mild'),
    ('I’ve thought about a mandatory IQ test before anyone joins the livery WhatsApp group. Not because I’m elitist. Just because someone keeps replying ‘thanks’ to announcements sent to 30 people.', 'spicy'),
    ('I’ve got one livery who knows exactly when the hay delivery is, exactly how much everything costs and exactly what everyone else is doing wrong. I’m thinking of putting them on the payroll.', 'spicy'),
    ('I’ve stopped asking people to shut gates. I just stand there silently watching them leave and question all my life choices.', 'medium'),
    ('I’ve got a livery who can spot a speck of dust on a windowsill from 200 yards but hasn’t noticed the wheelbarrow has been on its side for three days.', 'spicy'),
    ('I’ve written a yard rule, printed it, laminated it, displayed it and explained it. I’m now considering having it tattooed on the gate.', 'medium'),
    ('I’ve occasionally wished I could invoice people for the emotional labour involved in explaining why horses need hay.', 'spicy'),
    ('I’ve got more screenshots of conversations about turnout than I have photographs of my own family.', 'medium'),
    ('I’ve had to explain that the stable isn’t a self-cleaning hotel room. More than once.', 'spicy'),
    ('I’ve considered changing the yard name to ‘I’ve Already Told You’.', 'medium'),
    ('I’ve got a livery who messages me to tell me their horse has done a poo. I’m genuinely not sure what response they’re expecting.', 'medium'),
    ('I’ve mastered the art of typing ‘No problem at all!’ while internally planning my escape.', 'mild'),
]


def confession_card(n, text, heat):
    dark = heat == 'spicy'
    bgc = C['forest'] if dark else (C['linen'] if heat == 'mild' else C['oat'])
    im, d = canvas(bgc)
    fg = C['cream'] if dark else C['ink']
    acc = C['taupe'] if dark else C['saddle']
    trk(d, 540, 110, 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 26), acc, 5)
    badge(d, 540, 160, f'NO. {n:02d}', C['saddle'], C['cream'])
    centred(d, 'An anonymous yard owner has confessed…', font('serif_it', 40), acc, 270)
    fq = font('serif_black', 200)
    d.text((540 - text_w('“', fq) / 2, 300), '“', font=fq, fill=C['forest_soft'] if dark else C['taupe'])
    f = fit(text, 'serif', 900, 560, 80)
    a, de = f.getmetrics(); h = len(wrap(text, f, 900)) * (a + de) * 1.22
    centred(d, text, f, fg, 520 + (560 - h) / 2 - 20)
    d.rectangle([480, 1120, 600, 1123], fill=acc)
    centred(d, 'Confession received. No judgement. Well, minimal judgement.', font('serif_it', 32), acc, 1145)
    paste_logo(im, 'cream' if dark else 'forest', 150, 540, 1265)
    im.save(f'{OUT}/confession-cards/confession-{n:02d}.jpg', quality=92)


# ---------------- Confession Bingo ----------------
BINGO = ['Asked a question the sign answers', 'Gate left open', '‘Thanks’ to a group message', 'Mystery £45, no reference',
         '10pm request to swap Tuesday', 'Wheelbarrow on its side. Day 3.', '‘While I’ve got you…’', 'Rug abandoned in the field',
         'Told in 3 places. Still didn’t know.', 'Turnout cancelled. Then questioned.', 'Haynet left on the yard floor',
         'The feed scoop has vanished', 'Bucket moved 6 inches. Uproar.', 'Tea went cold. Again.',
         'Asked when the farrier is. On farrier day.', 'Noticeboard: apparently invisible', '‘That’s not my horse’s poo’',
         'Laminated the same rule twice', '‘FYI, horse has done a poo’', 'Checked the weather 14 times',
         'Invoice? ‘Must have missed it’', 'Typed ‘No problem at all!’ through gritted teeth', 'Googled houses abroad',
         'Someone ‘borrowed’ your hose']


def bingo(scale=1):
    S = scale; w, h = 1080 * S, 1350 * S
    im, d = canvas(C['linen'], w, h)
    trk(d, w / 2, 70 * S, 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 24 * S), C['saddle'], 5 * S)
    fT = font('serif_black', 96 * S)
    d.text((w / 2 - text_w('Confession Bingo', fT) / 2, 100 * S), 'Confession Bingo', font=fT, fill=C['forest'])
    centred(d, 'Yard owner edition. Circle what happened this week.', font('serif_it', 34 * S), C['saddle'], 240 * S, w=w, maxw=900 * S)
    cell, gap = 172 * S, 6 * S
    gx = w / 2 - (5 * cell + 4 * gap) / 2; gy = 300 * S
    items = BINGO[:12] + ['FREE'] + BINGO[12:24]
    for i, it in enumerate(items):
        r, c = divmod(i, 5)
        x, y = gx + c * (cell + gap), gy + r * (cell + gap)
        free = it == 'FREE'
        d.rounded_rectangle([x, y, x + cell, y + cell], radius=14 * S, fill=C['forest'] if free else C['white'],
                            outline=None if free else C['stone'], width=2 * S)
        if free:
            f1 = font('sans_xbold', 26 * S); f2 = font('serif_it', 26 * S)
            trk(d, x + cell / 2, y + 44 * S, 'FREE', f1, C['taupe'], 4 * S)
            yy = y + 84 * S
            for ln in wrap('‘Just a quick question’', f2, cell - 24 * S):
                d.text((x + cell / 2 - text_w(ln, f2) / 2, yy), ln, font=f2, fill=C['cream']); yy += 32 * S
        else:
            f = font('sans_semi', 22 * S)
            lines = wrap(it, f, cell - 28 * S)
            while len(lines) > 5:
                f = font('sans_semi', f.size - 2); lines = wrap(it, f, cell - 28 * S)
            a, de = f.getmetrics(); st = (a + de) * 1.12
            yy = y + cell / 2 - len(lines) * st / 2
            for ln in lines:
                d.text((x + cell / 2 - text_w(ln, f) / 2, yy), ln, font=f, fill=C['ink']); yy += st
    fy = gy + 5 * cell + 4 * gap + 34 * S
    centred(d, 'Screenshot it. Circle yours. Full house = you need a holiday.', font('sans_semi', 26 * S),
            C['ink'], fy, w=w, maxw=1000 * S)
    paste_logo(im, 'forest', 110 * S, w / 2, fy + 88 * S)
    return im


# ---------------- carousel ----------------
RULES = [
    ('The gate goes back the way you found it.', 'Shut. It was shut.'),
    ('The noticeboard is the board with the notices on it.', 'It’s been there since 2014.'),
    ('Horses need hay. Every day. Including Sundays.', 'Yes, bank holidays too.'),
    ('The stable is not a self-cleaning hotel room.', 'There is no turndown service.'),
    ('‘Just a quick question’ is never a quick question.', '£1 in the jar, please.'),
    ('An announcement to 30 people does not need 30 ‘thanks’.', 'Nothing is also a lovely reply.'),
    ('The farrier is on Thursday.', 'It was on Thursday last week, too.'),
    ('I can see you’ve read it.', 'The little ticks don’t lie.'),
]


def carousel():
    P = f'{OUT}/carousel-things-i-shouldnt-have-to-explain'
    im, d = canvas(C['forest'])
    trk(d, 540, 200, 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 26), C['taupe'], 5)
    y = centred(d, 'Things I shouldn’t have to explain', font('serif_black', 120), C['cream'], 380, maxw=880, lh=1.1)
    centred(d, 'A list, from an anonymous yard owner. Swipe if you’ve ever laminated something twice.',
            font('serif_it', 40), C['taupe'], y + 50, maxw=800)
    trk(d, 540, 1180, 'SWIPE  ›', font('sans_xbold', 30), C['cream'], 6)
    im.save(f'{P}/01-cover.jpg', quality=92)
    for i, (rule, foot) in enumerate(RULES, 1):
        im, d = canvas(C['linen'] if i % 2 else C['oat'])
        trk(d, 540, 110, 'THINGS I SHOULDN’T HAVE TO EXPLAIN', font('sans_bold', 24), C['saddle'], 5)
        fn = font('serif_black', 260)
        s = f'{i:02d}'
        d.text((540 - text_w(s, fn) / 2, 170), s, font=fn, fill=C['taupe'])
        f = fit(rule, 'serif', 880, 380, 92)
        y = centred(d, rule, f, C['ink'], 600)
        centred(d, foot, font('serif_it', 46), C['saddle'], y + 50)
        trk(d, 540, 1250, f'{i} / {len(RULES)}', font('sans_semi', 24), C['muted'], 3)
        im.save(f'{P}/{i + 1:02d}-rule.jpg', quality=92)
    im, d = canvas(C['linen'])
    paste_logo(im, 'forest', 460, 540, 400)
    y = centred(d, 'You didn’t become a yard owner to spend your life doing admin.', font('serif_it', 56), C['forest'], 640, maxw=820)
    d.rectangle([480, y + 50, 600, y + 53], fill=C['taupe'])
    centred(d, 'Which one did we miss? Tell us in the comments.', font('sans_bold', 34), C['saddle'], y + 100, maxw=800)
    im.save(f'{P}/{len(RULES) + 2:02d}-end.jpg', quality=92)


# ---------------- stories ----------------
def stories():
    P = f'{OUT}/stories'
    # Confession box
    im, d = canvas(C['forest'], 1080, 1920)
    trk(d, 540, 300, 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 28), C['taupe'], 5)
    d.text((540 - text_w('Confess.', font('serif_black', 190)) / 2, 560), 'Confess.', font=font('serif_black', 190), fill=C['cream'])
    centred(d, 'We won’t tell. Much.', font('serif_it', 80), C['taupe'], 800)
    centred(d, 'Yard owners and liveries: send us your anonymous confession. The best ones get read out on camera.',
            font('sans_semi', 40), C['cream'], 1020, maxw=820, lh=1.35)
    badge(d, 540, 1330, 'LINK IN BIO', C['saddle'], C['cream'], 34)
    paste_logo(im, 'cream', 200, 540, 1600)
    im.save(f'{P}/story-confession-box.jpg', quality=92)
    # Rename your yard
    im, d = canvas(C['linen'], 1080, 1920)
    trk(d, 540, 300, 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 28), C['saddle'], 5)
    centred(d, 'Rename your yard. Honestly.', font('serif_black', 104), C['forest'], 370, maxw=900, lh=1.1)
    sg, pad = with_shadow(ep18.sign_sprite(), blur=22, off=(0, 16), alpha=80)
    sg = sg.rotate(-3, resample=Image.BICUBIC, expand=True)
    sg = sg.resize((int(sg.width * 0.95), int(sg.height * 0.95)), Image.LANCZOS)
    im.paste(sg, (int(540 - sg.width / 2), int(1010 - sg.height / 2)), sg)
    centred(d, 'Comment your yard’s real name. The best one each month gets a real, hand-painted sign.',
            font('sans_semi', 40), C['ink'], 1380, maxw=820, lh=1.35)
    paste_logo(im, 'forest', 200, 540, 1690)
    im.save(f'{P}/story-rename-your-yard.jpg', quality=92)
    # Teaser
    im, d = canvas(C['forest'], 1080, 1920)
    y = 400
    for line in ['New year.', 'Same horses.', 'Same muddy boots.', 'Same 47 WhatsApp notifications.']:
        y = centred(d, line, font('serif', 84), C['cream'], y, maxw=900) + 20
    centred(d, 'Something is coming for livery yard owners.', font('serif_it', 56), C['taupe'], y + 120, maxw=800)
    paste_logo(im, 'cream', 200, 540, 1700)
    im.save(f'{P}/story-teaser-something-is-coming.jpg', quality=92)


# ---------------- printable jar labels (A4, 300 dpi) ----------------
def jar_labels():
    import printable_jar
    pg = printable_jar.sheet()
    pg.save(f'{OUT}/printables/jar-label-quick-question-A4.pdf', resolution=300)
    pg.resize((1240, 1754), Image.LANCZOS).save(f'{OUT}/printables/jar-label-quick-question-preview.jpg', quality=92)
    return


def _old_jar_labels():
    A4 = (2480, 3508)
    pg = Image.new('RGB', A4, C['white']); d = ImageDraw.Draw(pg)
    lw, lh = 1000, 560
    for r in range(3):
        for c in range(2):
            x = 180 + c * (lw + 120); y = 300 + r * (lh + 360)
            d.rectangle([x, y, x + lw, y + lh], fill=(236, 220, 176), outline=C['taupe'], width=4)
            for dx in range(x, x + lw, 40):  # cut guide
                d.line([dx, y - 30, dx + 20, y - 30], fill=C['stone'], width=3)
            f1, f2, f3 = font('sans_xbold', 150), font('sans_xbold', 66), font('serif_it', 40)
            d.text((x + lw / 2 - text_w('£1 PER', f1) / 2, y + 70), '£1 PER', font=f1, fill=C['saddle'])
            trk(d, x + lw / 2, y + 260, 'QUICK QUESTION', f2, C['saddle'], 6)
            s = 'Payable on asking. No exceptions.'
            d.text((x + lw / 2 - text_w(s, f3) / 2, y + 365), s, font=f3, fill=C['wood_d'])
            lg = logo('forest', 170); pg.paste(lg, (int(x + lw / 2 - lg.width / 2), int(y + lh - lg.height - 20)), lg)
    s = 'Print, cut out and stick on a jar. Post a photo and tag us. Livery Yard Owner Confessions, by Hoof & Home.'
    d.text((1240 - text_w(s, font('sans_semi', 44)) / 2, 3320), s, font=font('sans_semi', 44), fill=C['muted'])
    pg.save(f'{OUT}/printables/jar-label-quick-question-A4.pdf', resolution=300)
    pg.resize((1240, 1754), Image.LANCZOS).save(f'{OUT}/printables/jar-label-quick-question-preview.jpg', quality=92)


if __name__ == '__main__':
    for i, (t, heat) in enumerate(CONFESSIONS, 1): confession_card(i, t, heat)
    bingo().save(f'{OUT}/bingo/confession-bingo-post.jpg', quality=92)
    b2 = bingo(2); A4 = Image.new('RGB', (2480, 3508), C['white'])
    b2 = b2.resize((2300, int(2700 * 2300 / 2160)), Image.LANCZOS); A4.paste(b2, (90, (3508 - b2.height) // 2))
    A4.save(f'{OUT}/bingo/confession-bingo-printable-A4.pdf', resolution=300)
    carousel(); stories(); jar_labels()
    print('done')
