"""Story episodes 01-06. Usage: python3 episodes.py 03 [preview times...]  (no times = render the MP4)."""
import sys, functools
from vlib import *


def pill(d, cx, y, label, bg, fg, size=26, track=3):
    f = font('sans_xbold', size)
    bw = text_w(label, f) + track * (len(label) - 1) + 48
    d.rounded_rectangle([cx - bw / 2, y, cx + bw / 2, y + size + 26], radius=(size + 26) / 2, fill=bg)
    tracked(d, (cx, y + 11), label, f, fg, track=track, anchor='m')


def counter(d, y, label, value, col='saddle'):
    tracked(d, (W / 2, y), f'{label}: {value}', font('sans_bold', 30), C[col], track=3, anchor='m')


def notif(d, cx, cy, n, a=1.0):
    r = 30 * a
    if r < 2: return
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=C['rose'])
    f = font('sans_xbold', int(26 * a) + 1); s = str(n)
    d.text((cx - text_w(s, f) / 2, cy - 17 * a), s, font=f, fill=C['white'])


# ============ EP 01 – The WhatsApp Situation ============
CH = [('WHATSAPP · LIVERIES', C['forest']), ('WHATSAPP · STAFF', C['forest_soft']),
      ('FACEBOOK · YARD NEWS', C['saddle']), ('NOTICEBOARD', C['wood_d']), ('THE NOTEBOOK', C['taupe'])]
CH_POS = [(290, 440), (790, 440), (290, 720), (790, 720), (540, 1000)]
CH_BADGE = [31, 12, 8, 0, 0]


@functools.lru_cache(None)
def channel_card(i):
    label, col = CH[i]; w, h = 450, 230

    def dr_(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k, h * k], radius=26 * k, fill=C['white'])
        dr.rounded_rectangle([0, 0, w * k, 62 * k], radius=26 * k, fill=col)
        dr.rectangle([0, 36 * k, w * k, 62 * k], fill=col)
        f = font('sans_xbold', 22 * k)
        x = w * k / 2 - (sum(f.getlength(c) for c in label) + 3 * k * (len(label) - 1)) / 2
        for c in label:
            dr.text((x, 18 * k), c, font=f, fill=C['cream']); x += f.getlength(c) + 3 * k
        f2, f3 = font('serif', 44 * k), font('serif_it', 34 * k)
        dr.text((w * k / 2 - f2.getlength('Farrier: Thursday') / 2, 92 * k), 'Farrier: Thursday', font=f2, fill=C['ink'])
        dr.text((w * k / 2 - f3.getlength('8am. Horses in, please.') / 2, 152 * k), '8am. Horses in, please.', font=f3, fill=C['muted'])
    return with_shadow(supersample(dr_, w, h), blur=16, off=(0, 8), alpha=45)


EP01_MSG = [(6.0, 'Kev (Stable 2)', 'Is the farrier coming this week?', 'Wed 21:40')]


def ep01_main(fr, lt, dur):
    d = ImageDraw.Draw(fr)
    buzz = 3.6 <= lt < 5.4
    for i, (cx, cy) in enumerate(CH_POS):
        at = 0.3 + i * 0.6
        if lt < at: continue
        a = back_out((lt - at) / 0.35)
        jx = math.sin(lt * 90 + i) * 7 if buzz else 0
        sp, pad = channel_card(i)
        paste(fr, sp, cx + jx, cy, scale=0.8 + 0.2 * a, alpha=clamp(a))
        if CH_BADGE[i] and lt >= 3.6:
            notif(d, cx + 205 + jx, cy - 105, CH_BADGE[i], back_out((lt - 3.6) / 0.3))
    if lt >= 5.6:
        a = ease_out((lt - 5.6) / 0.4)
        fr.paste(Image.blend(new_frame(C['linen']), fr, 1 - 0.55 * a))
        d = ImageDraw.Draw(fr)
    if lt >= 6.0:
        sp, pad = bubble(*EP01_MSG[0][1:])
        a = back_out((lt - 6.0) / 0.35)
        paste(fr, sp, W / 2, 1290, scale=0.85 + 0.15 * a, alpha=clamp(a))
    d = ImageDraw.Draw(fr)
    header(d, '01')
    thanks = int(clamp((lt - 3.6) / 5.0) * 23)
    counter(d, 1470, '‘THANKS’ REPLIES', thanks)
    return fr


def ep01():
    ev = [(0.3 + i * 0.6, sfx_pop()) for i in range(5)]
    ev += [(3.6 + j * 0.12, sfx_tick(j) * 2.5) for j in range(15)]
    ev += [(6.0, sfx_pop())]
    return make_episode('01', 'The WhatsApp Situation',
                        'I’ve got three *WhatsApp *groups, two *Facebook *groups, a *noticeboard and a *notebook. '
                        'And somehow nobody knows when the farrier is coming.', ep01_main, 11.0,
                        'I didn’t open a livery yard to become a full-time communications manager.',
                        main_events=ev, quote_size=72, end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


# ============ EP 02 – The People Who Don't Read Messages ============
EP02_MSG = [
    (0.4, '', 'Hay delivery Friday 9am. Please move cars off the yard.', 'Mon 09:02 · Read by 24', True),
    (3.4, '', 'Reminder: hay. Friday. 9am. Cars.', 'Wed 17:30 · Read by 24', True),
    (6.6, 'Tom (Stable 6)', 'Hi! Is there a hay delivery this week? Do I need to move my car?', 'Thu 21:14'),
]


def ep02_main(fr, lt, dur):
    chat_stack(fr, lt, EP02_MSG, top=420, bottom=1380)
    d = ImageDraw.Draw(fr)
    d.rounded_rectangle([70, 300, W - 70, 380], radius=24, fill=C['oat'])
    tracked(d, (W / 2, 326), 'YARD ANNOUNCEMENTS · 24 MEMBERS', font('sans_bold', 26), C['forest'], track=3, anchor='m')
    header(d, '02')
    if 1.0 < lt < 3.3 or 4.0 < lt < 6.5:
        dots = '.' * (1 + int(lt * 2) % 3)
        text_block(d, f'(silence{dots})', font('serif_it', 52), C['muted'], 860 if lt > 4 else 720)
    replies = 0 if lt < 6.6 else 1
    counter(d, 1470, 'REPLIES', '0' if replies == 0 else '1 (a question we already answered)', 'saddle')
    return fr


def ep02():
    ev = [(0.4, sfx_pop()), (3.4, sfx_pop()), (6.6, sfx_pop()), (6.7, sfx_ding())]
    return make_episode('02', 'The People Who Don’t Read Messages',
                        'I send a message. *Nobody *reads *it. I send another message. *Nobody *reads *that *either.',
                        ep02_main, 10.0, 'I’m beginning to think I need to send everything by carrier pigeon.',
                        'The pigeon also didn’t read it.', main_events=ev, end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


# ============ EP 03 – The Water's Off Tomorrow ============
EP03_TEXT = 'Water off tomorrow 8am–12pm for pipe repairs. Please fill your buckets before you go home tonight.'
EP03_MSG = [(6.4, '', 'Reminder: water OFF tomorrow 8am–12pm. Buckets!', 'Tue 15:00 · Read by 24', True),
            (10.0, 'Jules (Stable 3)', 'Morning! Is the water off today?', 'Wed 08:02')]
EP03_TIMES = [(0.0, '08:00', 'Tuesday. The day before.'), (6.0, '15:00', 'Same day. The reminder.'),
              (9.6, '08:02', 'Wednesday. The water is off.')]


def ep03_main(fr, lt, dur):
    chat_stack(fr, lt, EP03_MSG, top=1090, bottom=1480)
    d = ImageDraw.Draw(fr)
    at, clock, sub = [x for x in EP03_TIMES if lt >= x[0]][-1]
    a = ease_out((lt - at) / 0.3) if at else 1.0
    fc = font('serif_black', 190)
    d.text((W / 2 - text_w(clock, fc) / 2, 270), clock, font=fc, fill=mix(C['linen'], C['forest'], a))
    text_block(d, sub, font('serif_it', 48), mix(C['linen'], C['saddle'], a), 515)
    # compose box
    d.rounded_rectangle([70, 610, W - 70, 860], radius=30, fill=C['white'], outline=C['stone'], width=3)
    n = int(clamp((lt - 0.6) / 3.4) * len(EP03_TEXT))
    text_block(d, EP03_TEXT + ('|' if (int(lt * 3) % 2 and n < len(EP03_TEXT)) else ''), font('sans', 40), C['ink'], 645,
               maxw=860, lh=1.3, align='l', x=110, chars=n + 1)
    for i, lab in enumerate(['SENT: LIVERIES GROUP', 'SENT: STAFF GROUP', 'SENT: FACEBOOK']):
        at = 4.3 + i * 0.35
        if lt >= at:
            a = clamp(back_out((lt - at) / 0.3))
            pill(d, W / 2, 890 + i * 58, lab, mix(C['linen'], C['saddle'], a), mix(C['linen'], C['cream'], a), size=22)
    thanks = 0 if lt < 4.8 else 1 + int(clamp((lt - 4.8) / 4.6) * 21)
    counter(d, 1520, '‘THANKS’ REPLIES', thanks)
    header(d, '03')
    return fr


def ep03():
    ev = [(0.6 + 3.4 * j / len(EP03_TEXT), sfx_tick(j)) for j in range(len(EP03_TEXT)) if EP03_TEXT[j] != ' ']
    ev += [(4.3 + i * 0.35, sfx_pop()) for i in range(3)]
    ev += [(6.0, sfx_whoosh() * 0.5), (6.4, sfx_pop()), (9.6, sfx_whoosh() * 0.5), (10.0, sfx_pop()), (10.1, sfx_ding())]
    ev += [(4.8 + j * 0.22, sfx_tick(j) * 2) for j in range(21)]
    return make_episode('03', 'The Water’s Off Tomorrow',
                        'I told everyone the *day *before. I *reminded them that afternoon. '
                        'And the next morning, someone still asked if the water was off.',
                        ep03_main, 13.4, 'I told them twice, in three places, in writing.',
                        'Next time I’m just turning it off and seeing who notices.',
                        main_events=ev, end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


# ============ EP 04 – The Payment Detective ============
ROWS = [('01 JAN', 'S JONES LIVERY JAN', '£420.00'), ('01 JAN', 'G HARRIS STABLE 9', '£385.00'),
        ('02 JAN', 'DOLLY', '£385.00'), ('02 JAN', 'MUM', '£420.00'), ('03 JAN', 'REF: x', '£45.00'),
        ('03 JAN', 'K PATEL JAN+DEC+SORRY', '£840.00'), ('04 JAN', 'HORSE', '£385.00')]
MYSTERY = 4


@functools.lru_cache(None)
def magnifier():
    s = 260

    def dr_(im, dr, k):
        dr.line([(s * 0.62) * k, (s * 0.62) * k, (s - 12) * k, (s - 12) * k], fill=C['wood_d'], width=26 * k)
        dr.ellipse([12 * k, 12 * k, (s * 0.72) * k, (s * 0.72) * k], fill=(255, 255, 255, 70), outline=C['saddle'], width=16 * k)
    return supersample(dr_, s, s)


def ep04_main(fr, lt, dur):
    d = ImageDraw.Draw(fr)
    x0, x1, y0, rh = 70, W - 70, 310, 108
    d.rounded_rectangle([x0, y0, x1, y0 + 90 + len(ROWS) * rh + 20], radius=28, fill=C['white'])
    tracked(d, (x0 + 40, y0 + 32), 'INCOMING PAYMENTS · JANUARY', font('sans_bold', 26), C['forest'], track=3)
    for i, (dt, desc, amt) in enumerate(ROWS):
        at = 0.2 + i * 0.25
        if lt < at: continue
        a = clamp(ease_out((lt - at) / 0.3))
        y = y0 + 90 + i * rh
        if i == MYSTERY and lt >= 4.2:
            d.rectangle([x0 + 12, y + 6, x1 - 12, y + rh - 6], fill=mix(C['white'], (245, 228, 180), ease_out((lt - 4.2) / 0.4)))
        d.line([x0 + 30, y, x1 - 30, y], fill=C['stone'], width=2)
        d.text((x0 + 40, y + 34), dt, font=font('sans_semi', 30), fill=mix(C['white'], C['muted'], a))
        d.text((x0 + 200, y + 32), desc, font=font('sans_semi', 34), fill=mix(C['white'], C['ink'], a))
        fa = font('sans_bold', 36)
        d.text((x1 - 40 - text_w(amt, fa), y + 30), amt, font=fa, fill=mix(C['white'], C['forest'], a))
    # magnifier path
    path = [(2.2, (420, 560)), (3.0, (760, 780)), (4.0, (900, y0 + 90 + MYSTERY * rh + 54))]
    if lt >= 2.0:
        pos = path[0][1]
        for j in range(1, len(path)):
            t0, p0 = path[j - 1]; t1, p1 = path[j]
            if lt >= t0:
                k = ease_in_out((lt - t0) / (t1 - t0)); pos = (lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k))
        paste(fr, magnifier(), pos[0] + 34, pos[1] + 34, alpha=clamp((lt - 2.0) / 0.3))
    caps = [(4.6, 'Reference: x'), (6.4, 'Who is x?'), (8.2, 'Nobody knows. Nobody will ever know.')]
    cur = None
    for at, c in caps:
        if lt >= at: cur = (at, c)
    if cur:
        a = ease_out((lt - cur[0]) / 0.35)
        text_block(d, cur[1], font('serif_it', 60), mix(C['linen'], C['saddle'], a), 1290, maxw=960)
    header(d, '04')
    return fr


def ep04():
    ev = [(0.2 + i * 0.25, sfx_pop() * 0.6) for i in range(len(ROWS))]
    ev += [(2.0, sfx_whoosh() * 0.6), (4.2, sfx_ding())]
    return make_episode('04', 'The Payment Detective',
                        'I spend more time checking *who’s *paid than I do checking whether the horses have actually got hay.',
                        ep04_main, 10.6, 'Just £45, appearing mysteriously in my bank account.',
                        'Like a very small, very confusing miracle.', signoff='organisation', main_events=ev,
                        end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


# ============ EP 05 – The Arena Board ============
SLOTS = [('9AM', 'Becky – flatwork', 0.3), ('10AM', 'Jules – lesson', 0.6), ('11AM', 'Tom – jumping', 0.9),
         ('12PM', '', 0), ('5PM', 'Sarah – lunging', 1.2)]
SIX = [(1.8, 'Gemma', 44), (3.0, 'Kev', 40), (4.2, 'Jules', 34), (5.4, 'Dan’s mum?', 30)]
EP05_MSG = [(5.6, 'Kev (Stable 2)', 'Who’s left the poles up in the arena?', '17:58'),
            (7.0, 'Gemma (Stable 9)', 'I’d booked 6pm!!', '18:01'),
            (8.4, 'Dan (Stable 7)', 'Didn’t know we had to book?', '18:02'),
            (9.8, 'Becky (Stable 1)', 'Quick question, can I lunge at 6?', '18:03')]


def ep05_main(fr, lt, dur):
    chat_stack(fr, lt, EP05_MSG, top=910, bottom=1430)
    d = ImageDraw.Draw(fr)
    x0, x1, y0, y1 = 70, W - 70, 290, 880
    d.rounded_rectangle([x0, y0, x1, y1], radius=26, fill=C['white'], outline=C['stone'], width=4)
    tracked(d, (W / 2, y0 + 30), 'ARENA BOOKINGS · SATURDAY', font('sans_bold', 28), C['forest'], track=3, anchor='m')
    text_block(d, 'Please book. Yes, you. (Up since 2019.)', font('serif_it', 34), C['muted'], y0 + 72)
    fn, ft = font('serif_it', 46), font('sans_bold', 30)
    rows = SLOTS + [('6PM', None, 0)]
    for i, (tm, who, at) in enumerate(rows):
        y = y0 + 140 + i * 72
        d.line([x0 + 30, y, x1 - 30, y], fill=C['oat'], width=2)
        d.text((x0 + 40, y + 20), tm, font=ft, fill=C['saddle'])
        if who and lt >= at:
            a = ease_out((lt - at) / 0.4)
            n = int(len(who) * a)
            d.text((x0 + 180, y + 8), who[:n], font=fn, fill=C['ink'])
        if who is None:
            if lt >= 1.6:
                d.rectangle([x0 + 14, y + 4, x1 - 14, y + 68], fill=mix(C['white'], (248, 228, 220), ease_out((lt - 1.6) / 0.4)))
                d.text((x0 + 40, y + 20), tm, font=ft, fill=C['rose'])
            x = x0 + 180
            for at6, nm, sz in SIX:
                if lt < at6: break
                f = font('serif_it', sz)
                k = len(nm) if lt - at6 > 0.4 else int(len(nm) * (lt - at6) / 0.4)
                d.text((x, y + 8 + (46 - sz) * 0.6), nm[:k], font=f, fill=C['ink'])
                x += text_w(nm, f) + 26
    booked = sum(1 for at6, *_ in SIX if lt >= at6)
    if lt >= 9.9:
        pill(d, W - 220, 1440, '+£1 IN THE JAR', C['gold_d'], C['white'], size=24)
    counter(d, 1500, 'PEOPLE BOOKED FOR 6PM', booked, 'rose' if booked > 1 else 'saddle')
    header(d, '05')
    return fr


def ep05():
    ev = []
    for at, *_ in [(x[2],) for x in SLOTS if x[2]] + [(x[0],) for x in SIX]:
        ev += [(at + j * 0.06, sfx_tick(j) * 1.5) for j in range(6)]
    ev += [(1.6, sfx_ding())]
    ev += [(at, sfx_pop()) for at, *_ in EP05_MSG]
    ev += [(9.9, sfx_clink(1))]
    return make_episode('05', 'The Arena Board',
                        'We have an *arena *booking *board. It’s been on the wall since *2019. Apparently it’s *decorative.',
                        ep05_main, 11.6, 'I didn’t open a livery yard to referee a whiteboard.',
                        'Four people. One arena. One set of poles nobody put away.',
                        main_events=ev, end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


# ============ EP 06 – The Feed Room ============
BINS = [('DOLLY', 'Chaff + balancer'), ('BISCUIT', 'Conditioning mix'), ('MONTY', 'Beet. Soaked. NOT dry.'),
        ('PIP', 'Hay cubes, ½ scoop'), ('ROLO', 'Low-sugar chaff'), ('TED', 'Ask Sarah')]
EP06_MSG = [(3.0, 'Sarah (Stable 4)', 'Has anyone seen MY scoop?', '08:10'),
            (4.4, 'Kev (Stable 2)', 'That’s my scoop', '08:11'),
            (5.8, 'Gemma (Stable 9)', 'It’s actually mine, I bought it in 2022', '08:11'),
            (7.2, 'Tom (Stable 6)', 'I thought it was the yard’s?', '08:12'),
            (8.6, 'Becky (Stable 1)', 'Can I borrow it?', '08:12')]


@functools.lru_cache(None)
def bin_sprite(i):
    name, feed = BINS[i]; w, h = 290, 230

    def dr_(im, dr, k):
        dr.rounded_rectangle([0, 30 * k, w * k, h * k], radius=22 * k, fill=C['oat'], outline=C['stone'], width=3 * k)
        dr.rounded_rectangle([-1, 0, w * k, 46 * k], radius=14 * k, fill=C['forest_soft'])
        dr.rounded_rectangle([30 * k, 80 * k, (w - 30) * k, 200 * k], radius=10 * k, fill=C['white'])
        f1, f2 = font('sans_xbold', 34 * k), font('serif_it', 26 * k)
        dr.text((w * k / 2 - f1.getlength(name) / 2, 96 * k), name, font=f1, fill=C['forest'])
        for j, ln in enumerate(wrap(feed, f2, (w - 80) * k)[:2]):
            dr.text((w * k / 2 - f2.getlength(ln) / 2, (142 + j * 28) * k), ln, font=f2, fill=C['muted'])
    return with_shadow(supersample(dr_, w, h), blur=12, off=(0, 6), alpha=40)


@functools.lru_cache(None)
def scoop_sprite():
    w, h = 300, 140

    def dr_(im, dr, k):
        dr.rounded_rectangle([170 * k, 50 * k, 295 * k, 80 * k], radius=14 * k, fill=C['wood_d'])
        dr.rounded_rectangle([10 * k, 20 * k, 190 * k, 130 * k], radius=40 * k, fill=C['forest_soft'])
        dr.rounded_rectangle([10 * k, 20 * k, 190 * k, 50 * k], radius=14 * k, fill=C['forest'])
    return with_shadow(supersample(dr_, w, h), blur=12, off=(0, 8), alpha=50)


def ep06_main(fr, lt, dur):
    chat_stack(fr, lt, EP06_MSG, top=1050, bottom=1420)
    d = ImageDraw.Draw(fr)
    for i in range(6):
        at = 0.2 + i * 0.2
        if lt < at: continue
        a = back_out((lt - at) / 0.35)
        cx, cy = 225 + (i % 3) * 315, 430 + (i // 3) * 260
        paste(fr, bin_sprite(i)[0], cx, cy, scale=0.8 + 0.2 * a, alpha=clamp(a))
    if lt >= 1.6:
        a = back_out((lt - 1.6) / 0.4)
        paste(fr, scoop_sprite()[0], W / 2, 900, scale=0.7 + 0.3 * a, alpha=clamp(a))
    if lt >= 2.3:
        p = clamp((lt - 2.3) / 0.5)
        ring = Image.new('RGBA', (840, 400), (0, 0, 0, 0)); rd = ImageDraw.Draw(ring)
        rd.arc([20, 20, 820, 380], -100, -100 + 380 * p, fill=C['rose'], width=14)
        paste(fr, ring.resize((420, 200), Image.LANCZOS), W / 2, 900)
        f = font('sans_xbold', 26)
        tracked(d, (W / 2 + 310, 885), 'NO LABEL', f, mix(C['linen'], C['rose'], p), track=3, anchor='m')
    header(d, '06')
    owners = sum(1 for at, *_ in EP06_MSG[:3] if lt >= at)
    counter(d, 1470, 'PEOPLE WHO OWN THE SCOOP', owners)
    return fr


def ep06():
    ev = [(0.2 + i * 0.2, sfx_pop() * 0.6) for i in range(6)]
    ev += [(1.6, sfx_click()), (2.3, sfx_whoosh() * 0.5)]
    ev += [(at, sfx_pop()) for at, *_ in EP06_MSG]
    return make_episode('06', 'The Feed Room',
                        'I’ve *labelled everything. I’ve *organised everything. I’ve put up *signs. I’ve *explained everything.',
                        ep06_main, 10.8, 'And yet, somehow, the one thing that belongs to everyone belongs to absolutely nobody.',
                        main_events=ev, end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


# ============ No. 16 – The Camera Roll ============
SNIPS = ['Who put Dolly in field 3??', 'He is NOT going out with Monty', 'Mud is over his knees',
         'Electric fence is off AGAIN', 'Can mine go out on his own?', 'Field 2 is for mares',
         'Why is my horse still in?', 'Rugs ON. It’s 4 degrees', 'Who left the field gate open',
         'He was out 9 hours yesterday', 'Winter turnout starts WHEN?', 'My horse needs more grass',
         'My horse needs LESS grass', 'Who moved the water trough', 'Can we talk about field 3',
         'She kicked him. Again.', 'Is he in or out today?', 'Not that field, the OTHER one']
TW, TG, GROWS, FAM = 300, 14, 15, (12, 1)
GTOP, GBOT = 340, 1400


@functools.lru_cache(None)
def gallery_strip():
    im = Image.new('RGB', (3 * TW + 2 * TG, GROWS * (TW + TG)), C['linen'])
    d = ImageDraw.Draw(im)
    fs, fn = font('sans_semi', 25), font('sans_bold', 19)
    k = 0; rng = random.Random(16)
    for r in range(GROWS):
        for c in range(3):
            x, y = c * (TW + TG), r * (TW + TG)
            if (r, c) == FAM:
                ph = Image.new('RGB', (TW, TW), (176, 196, 214)); pd = ImageDraw.Draw(ph)
                pd.rectangle([0, 200, TW, TW], fill=(120, 110, 96))
                pd.ellipse([95, 60, 185, 150], fill=(228, 196, 170)); pd.rounded_rectangle([70, 140, 210, 290], radius=40, fill=(178, 52, 48))
                pd.ellipse([180, 110, 240, 170], fill=(236, 206, 180)); pd.rounded_rectangle([165, 165, 255, 280], radius=30, fill=(60, 90, 150))
                im.paste(ph.filter(ImageFilter.GaussianBlur(11)), (x, y))
                continue
            bg = C['white'] if (r + c) % 2 else C['paper']
            d.rectangle([x, y, x + TW, y + TW], fill=bg)
            d.rectangle([x, y, x + TW, y + 34], fill=C['forest'] if k % 3 else C['forest_soft'])
            d.text((x + 14, y + 8), 'LIVERIES GROUP', font=fn, fill=C['cream'])
            picks = rng.sample(SNIPS, 3)
            for j in range(3):
                sn = picks[j]
                by = y + 52 + j * 82
                lines = wrap(sn, fs, TW - 56)[:2]
                bw = max(text_w(l, fs) for l in lines) + 28
                bx = x + 14 if j != 1 else x + TW - 14 - bw
                d.rounded_rectangle([bx, by, bx + bw, by + 18 + 30 * len(lines)], radius=12,
                                    fill=C['oat'] if j != 1 else C['forest'])
                for li, l in enumerate(lines):
                    d.text((bx + 14, by + 8 + li * 30), l, font=fs, fill=C['ink'] if j != 1 else C['cream'])
            k += 1
    return im


def ep16_main(fr, lt, dur):
    strip = gallery_strip()
    fam_y = FAM[0] * (TW + TG)
    maxoff = fam_y + TW / 2 - (860 - GTOP)
    off = maxoff * ease_in_out((lt - 0.8) / 6.6)
    gx = (W - strip.width) // 2
    win = strip.crop((0, int(off), strip.width, int(off) + GBOT - GTOP))
    fr.paste(win, (gx, GTOP))
    d = ImageDraw.Draw(fr)
    # fade edges
    for yy in range(60):
        a = 1 - yy / 60
        d.line([0, GTOP + yy, W, GTOP + yy], fill=mix(C['linen'], C['linen'], 0), width=1) if False else None
    band = new_frame(C['linen'])
    m = Image.new('L', (1, GBOT - GTOP), 0)
    for yy in range(GBOT - GTOP):
        m.putpixel((0, yy), int(255 * max(clamp(1 - yy / 70), clamp((yy - (GBOT - GTOP - 70)) / 70))))
    fr.paste(band.crop((0, GTOP, W, GBOT)), (0, GTOP), m.resize((W, GBOT - GTOP)))
    d = ImageDraw.Draw(fr)
    tracked(d, (W / 2, 290), 'RECENTS · 1,284 ITEMS', font('sans_bold', 26), C['forest'], track=3, anchor='m')
    if lt >= 7.6:
        p = ease_out((lt - 7.6) / 0.5)
        cx = gx + FAM[1] * (TW + TG) + TW / 2; cy = GTOP + fam_y - off + TW / 2
        d.rounded_rectangle([cx - TW / 2 - 12, cy - TW / 2 - 12, cx + TW / 2 + 12, cy + TW / 2 + 12], radius=18,
                            outline=mix(C['linen'], C['rose'], p), width=10)
        band2 = new_frame(C['linen']).crop((0, 1020, W, GBOT))
        m2 = Image.new('L', (1, GBOT - 1020), 0)
        for yy in range(GBOT - 1020): m2.putpixel((0, yy), int(255 * p * clamp(yy / 40)))
        fr.paste(band2, (0, 1020), m2.resize((W, GBOT - 1020)))
        d = ImageDraw.Draw(fr)
        text_block(d, 'One blurry child. Probably mine.', font('serif_it', 56), mix(C['linen'], C['saddle'], p), 1080)
    shots = int(1283 * ease_out((lt - 0.8) / 6.6))
    counter(d, 1450, 'TURNOUT SCREENSHOTS', f'{shots:,}')
    counter(d, 1500, 'FAMILY PHOTOS', 1 if lt >= 7.6 else 0, 'rose')
    header(d, '16')
    return fr


def ep16():
    ev = [(0.8 + 6.6 * (j / 40) ** 0.7, sfx_tick(j) * 1.5) for j in range(40)]
    ev += [(7.6, sfx_ding())]
    return make_episode('16', 'The Camera Roll',
                        'I have more *screenshots of *turnout *arguments than photos of my own *family.',
                        ep16_main, 11.0, 'My camera roll is basically evidence.',
                        'In case anyone asks who moved Dolly into field 3.',
                        main_events=ev, end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


# ============ No. 21 – 400 Opinions ============
OPINIONS = ['Too muddy', 'It’s not THAT muddy', 'He needs a friend', 'Not with HER', 'Rugs on!', 'Rugs off!',
            'Out earlier', 'Out later', 'Field 2 is ours', 'Strip graze it', 'Rest field 3', 'Who checked the electric?',
            'He’s lonely', 'She’s a bully', 'In by 4', 'Out overnight?', 'Too much grass', 'Not enough grass',
            'Mares only!', 'He’s fine, honestly', 'Muzzle on', 'It’s going to rain', 'Shut the gate!', 'Hay in the field?',
            'Mine’s not going out', 'Why’s mine in?', 'Swap fields?', 'Geldings together', 'He hates field 1', 'Fly rug!']
FX0, FX1, FY0, FY1 = 90, W - 90, 330, 1180


def _ops():
    rng = random.Random(21); out = []
    t, k = 0.6, 0
    while t < 9.0:
        out.append((t, OPINIONS[k % len(OPINIONS)], rng.uniform(FX0 + 150, FX1 - 150), rng.uniform(FY0 + 70, FY1 - 40)))
        t += max(0.09, 0.55 * (1 - (t - 0.6) / 6.0)); k += 1
    return out


OPS = _ops()
HORSES = [(random.Random(i).uniform(FX0 + 50, FX1 - 50), random.Random(i + 99).uniform(FY0 + 60, FY1 - 40),
           [C['saddle'], C['ink'], C['taupe'], C['wood_d']][i % 4]) for i in range(20)]


def ep21_main(fr, lt, dur):
    d = ImageDraw.Draw(fr)
    field = mix(C['forest_soft'], C['linen'], 0.55)
    d.rounded_rectangle([FX0, FY0, FX1, FY1], radius=30, fill=field)
    for fx in (FX0 + (FX1 - FX0) / 3, FX0 + 2 * (FX1 - FX0) / 3):
        for yy in range(FY0 + 10, FY1 - 10, 34):
            d.line([fx, yy, fx, yy + 18], fill=C['cream'], width=6)
    for i in range(3):
        tracked(d, (FX0 + (i + 0.5) * (FX1 - FX0) / 3, FY0 + 22), f'FIELD {i + 1}', font('sans_bold', 24), C['forest'], track=3, anchor='m')
    for i, (hx, hy, col) in enumerate(HORSES):
        if lt < 0.1 + i * 0.03: continue
        for lx in (-16, -8, 10, 18):
            d.line([hx + lx, hy + 6, hx + lx, hy + 30], fill=col, width=5)
        d.ellipse([hx - 26, hy - 12, hx + 26, hy + 14], fill=col)
        d.line([hx + 18, hy - 2, hx + 30, hy - 26], fill=col, width=11)
        d.polygon([(hx + 24, hy - 34), (hx + 46, hy - 24), (hx + 42, hy - 16), (hx + 24, hy - 20)], fill=col)
        d.line([hx - 26, hy - 4, hx - 36, hy + 18], fill=col, width=5)
    fo = font('sans_bold', 28)
    for at, txt, x, y in OPS:
        if not (at <= lt < at + 1.4): continue
        a = back_out((lt - at) / 0.25) * (1 - clamp((lt - at - 1.1) / 0.3))
        if a <= 0.02: continue
        tw = text_w(txt, fo) + 36
        sp = Image.new('RGBA', (int(tw) + 4, 80), (0, 0, 0, 0)); sd = ImageDraw.Draw(sp)
        sd.rounded_rectangle([0, 0, tw, 56], radius=28, fill=C['white'])
        sd.polygon([(24, 50), (44, 50), (22, 74)], fill=C['white'])
        sd.text((18, 12), txt, font=fo, fill=C['ink'])
        paste(fr, sp, x, y - 30, scale=0.7 + 0.3 * clamp(a), alpha=clamp(a))
    d = ImageDraw.Draw(fr)
    n = int(400 * clamp((lt - 0.6) / 8.6) ** 1.6)
    tracked(d, (W / 2, 1260), f'{n}', font('serif_black', 150), C['forest'], anchor='m')
    tracked(d, (W / 2, 1450), 'OPINIONS ABOUT TURNOUT', font('sans_bold', 30), C['saddle'], track=3, anchor='m')
    header(d, '21')
    return fr


def ep21():
    ev = [(at, sfx_pop() * 0.45) for at, *_ in OPS]
    ev += [(9.2, sfx_ding())]
    return make_episode('21', '400 Opinions',
                        '*20 horses. *20 owners. Roughly *400 opinions about turnout.',
                        ep21_main, 11.0, 'Everyone has an opinion about turnout.',
                        'Nobody has an opinion about poo picking.',
                        main_events=ev, end_extra='CONFESS ANONYMOUSLY · LINK IN BIO')


EPISODES = {'01': (ep01, 'confessions-ep01-whatsapp-situation.mp4'),
            '02': (ep02, 'confessions-ep02-nobody-reads-messages.mp4'),
            '03': (ep03, 'confessions-ep03-water-off-tomorrow.mp4'),
            '04': (ep04, 'confessions-ep04-payment-detective.mp4'),
            '05': (ep05, 'confessions-ep05-arena-board.mp4'),
            '06': (ep06, 'confessions-ep06-feed-room.mp4'),
            '16': (ep16, 'confessions-no16-camera-roll.mp4'),
            '21': (ep21, 'confessions-no21-400-opinions.mp4')}

if __name__ == '__main__':
    num = sys.argv[1]
    build, name = EPISODES[num]
    frame, ev, total, mstart = build()
    if len(sys.argv) > 2:
        for tt in sys.argv[2:]:
            frame(0, mstart + float(tt)).save(f'/tmp/claude-0/s/558631035221/scratchpad/video/prev_ep{num}_{tt}.png')
        print('mainstart', mstart, 'total', total)
    else:
        os.makedirs(VIDEOS, exist_ok=True)
        print(render(os.path.join(VIDEOS, name), total, frame, ev))
