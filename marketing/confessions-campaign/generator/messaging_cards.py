"""Three cards (feed 1080x1350 and story 1080x1920): social media messaging apps weren't created to run your business."""
from social import *
from PIL import ImageFilter

DIR = os.path.join(OUT, 'messaging-apps')
SHOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'docs', 'screenshots', 'yard-today.png')


def lines_at(d, lines, f, y, step, fill, x=None):
    for i, ln in enumerate(lines):
        col = fill[i] if isinstance(fill, list) else fill
        d.text((540 - text_w(ln, f) / 2 if x is None else x, y + i * step), ln, font=f, fill=col)


def offsets(h):
    """How far down the headline, the picture and the logo sit. Stories keep clear of the app's own buttons, top and bottom."""
    return (0, 0, 0) if h == 1350 else (200, 250, 300)


def save(im, name):
    os.makedirs(DIR, exist_ok=True)
    im.convert('RGB').save(os.path.join(DIR, f'{name}-story.jpg' if im.height > 1350 else f'{name}.jpg'), quality=94)


CHAT = [('Sophie', 'Is the farrier today or tomorrow?', '07:02'),
        (None, 'Thursday, 9am. It’s on the board.', '07:04'),
        ('Tom', 'Thanks', '07:05'),
        ('Mia', 'Could you change Dolly’s rug tonight?', '07:09'),
        ('Jess', 'Paid you £45. Not sure what for', '07:11'),
        ('Sophie', 'So is that today?', '07:12')]


def chat(H=1350):
    im, d = canvas(C['oat'], 1080, H); a, b_, c = offsets(H)
    f = font('serif_black', 70)
    lines_at(d, ['Social media messaging', 'apps weren’t created', 'to run your business.'], f, 82 + a, 90, C['ink'])
    k, w, h = 2, 860, 716
    sp = Image.new('RGBA', (w * k, h * k), (0, 0, 0, 0)); q = ImageDraw.Draw(sp)
    q.rounded_rectangle([0, 0, w * k - 1, h * k - 1], radius=34 * k, fill=C['paper'])
    q.rounded_rectangle([0, 0, w * k - 1, 100 * k], radius=34 * k, fill=C['forest'])
    q.rectangle([0, 60 * k, w * k, 100 * k], fill=C['forest'])
    q.text((36 * k, 16 * k), 'Yard group', font=font('sans_bold', 32 * k), fill=C['cream'])
    q.text((36 * k, 57 * k), '31 people', font=font('sans', 22 * k), fill=C['taupe'])
    unread = '47 unread'; fu = font('sans_bold', 24 * k); uw = text_w(unread, fu)
    q.rounded_rectangle([w * k - 36 * k - uw - 36 * k, 26 * k, w * k - 36 * k, 74 * k], radius=24 * k, fill=C['gold'])
    q.text((w * k - 54 * k - uw, 34 * k), unread, font=fu, fill=C['ink'])
    fn, fm, ft = font('sans_bold', 22 * k), font('sans', 29 * k), font('sans', 20 * k)
    y = 120 * k
    for name, msg, time in CHAT:
        ls = wrap(msg, fm, 620 * k); tw = text_w(time, ft)
        bw = max(max(text_w(l, fm) for l in ls[:-1] + ['']), text_w(ls[-1], fm) + 20 * k + tw, text_w(name or '', fn)) + 44 * k
        bh = (22 + (28 if name else 0) + 38 * len(ls)) * k
        x = 30 * k if name else (w - 30) * k - bw
        q.rounded_rectangle([x, y, x + bw, y + bh], radius=18 * k, fill=C['oat'] if name else (214, 226, 212))
        ty = y + 8 * k
        if name: q.text((x + 22 * k, ty), name, font=fn, fill=C['saddle']); ty += 28 * k
        for l in ls: q.text((x + 22 * k, ty), l, font=fm, fill=C['ink']); ty += 38 * k
        q.text((x + bw - 22 * k - tw, ty - 29 * k), time, font=ft, fill=C['muted'])
        y += bh + 12 * k
    assert y / k <= h, 'chat runs off its card'
    sp = sp.resize((w, h), Image.LANCZOS)
    sh, _ = with_shadow(sp, blur=18, off=(0, 10), alpha=55)
    im.paste(sh, (540 - sh.width // 2, 400 + b_ + h // 2 - sh.height // 2), sh)
    paste_logo(im, 'forest', 170, 540, 1250 + c)
    save(im, '01-group-chat')


def answer(H=1350):
    im, d = canvas(C['linen'], 1080, H); a, b_, c = offsets(H)
    lines_at(d, ['Social media messaging', 'apps weren’t created', 'to run your business.'], font('serif_black', 70), 82 + a, 90, C['ink'])
    f = font('serif_bit', 76)
    lines_at(d, ['Hoof & Home was.'], f, 368 + a, 90, C['saddle'])
    centred(d, 'One dedicated platform for your yard. Safe and secure.', font('sans_semi', 31), C['ink'], 484 + a, maxw=1000)
    # the real app, running off the bottom of the card
    k = 2; pw = 560; b = 14
    shot = Image.open(SHOT).convert('RGB'); ph = round(shot.height * pw / shot.width)
    big = Image.new('RGBA', ((pw + 2 * b) * k, (ph + 2 * b) * k), (0, 0, 0, 0)); q = ImageDraw.Draw(big)
    q.rounded_rectangle([0, 0, big.width - 1, big.height - 1], radius=66 * k, fill=C['ink'])
    m = Image.new('L', (pw * k, ph * k), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, pw * k - 1, ph * k - 1], radius=52 * k, fill=255)
    big.paste(shot.resize((pw * k, ph * k), Image.LANCZOS), (b * k, b * k), m)
    big = big.resize((pw + 2 * b, ph + 2 * b), Image.LANCZOS)
    x, y = 540 - big.width // 2, 570 + a
    s = Image.new('L', im.size, 0); ImageDraw.Draw(s).rounded_rectangle([x, y + 14, x + big.width, H + 150], radius=66, fill=80)
    im.paste(Image.new('RGB', im.size, C['wood_d']), (0, 0), s.filter(ImageFilter.GaussianBlur(26)))
    im.paste(big, (x, y), big)
    # footer band carries the logo
    d = ImageDraw.Draw(im); d.rectangle([0, 1178 + c, 1080, H], fill=C['forest'])
    paste_logo(im, 'cream', 210, 540, 1264 + c)
    save(im, '02-hoof-and-home-was')


ITEMS = [('Full livery', '£420.00'), ('Rug changes ×6', '£12.00'), ('Held for the farrier', '£10.00'), ('Clipping', '£45.00')]


def invoice():
    w, h = 840, 500

    def dr_(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k - 1, h * k - 1], radius=24 * k, fill=C['paper'])
        ft, fi, fa = font('sans_bold', 24 * k), font('sans_semi', 34 * k), font('sans_bold', 34 * k)
        x0, x1 = 48 * k, (w - 48) * k
        dr.text((x0, 38 * k), 'INVOICE · THIS MONTH', font=ft, fill=C['saddle'])
        dr.line([x0, 88 * k, x1, 88 * k], fill=C['stone'], width=2 * k)
        for i, (name, amt) in enumerate(ITEMS):
            y = (112 + i * 70) * k
            dr.ellipse([x0, y + 1 * k, x0 + 42 * k, y + 43 * k], fill=C['forest'])
            dr.line([x0 + 12 * k, y + 23 * k, x0 + 19 * k, y + 30 * k, x0 + 31 * k, y + 15 * k], fill=C['cream'], width=4 * k, joint='curve')
            dr.text((x0 + 62 * k, y), name, font=fi, fill=C['ink'])
            dr.text((x1 - text_w(amt, fa), y), amt, font=fa, fill=C['ink'])
        dr.line([x0, 400 * k, x1, 400 * k], fill=C['ink'], width=3 * k)
        tot = '£%.2f' % sum(float(a[1:]) for _, a in ITEMS); fb = font('sans_xbold', 44 * k)
        dr.text((x0, 431 * k), 'TOTAL', font=ft, fill=C['saddle'])
        dr.text((x1 - text_w(tot, fb), 418 * k), tot, font=fb, fill=C['forest'])
    return with_shadow(supersample(dr_, w, h), blur=20, off=(0, 12), alpha=110)[0]


def extras(H=1350):
    im, d = canvas(C['forest'], 1080, H); a, b_, c = offsets(H)
    lines_at(d, ['How many rug changes', 'did you forget to', 'invoice for this month?'], font('serif_black', 76), 82 + a, 98, C['cream'])
    lines_at(d, ['Hoof & Home won’t forget.'], font('serif_bit', 66), 396 + a, 90, C['gold'])
    inv = invoice(); im.paste(inv, (540 - inv.width // 2, 780 + b_ - inv.height // 2), inv)
    centred(d, 'Tick an extra done and it goes on the owner’s next invoice.', font('sans_semi', 30), C['cream'], 1080 + b_, maxw=1000)
    paste_logo(im, 'cream', 190, 540, 1236 + c)
    save(im, '03-forgotten-extras')


if __name__ == '__main__':
    for H in (1350, 1920):
        chat(H); answer(H); extras(H)
