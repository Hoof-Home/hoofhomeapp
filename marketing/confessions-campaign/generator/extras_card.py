"""The Forgotten Extras confession card (1080x1350)."""
from social import *

ITEMS = [('Full livery', '£420.00', False), ('Rug changes ×3', '£0.00', True),
         ('Held for the vet', '£0.00', True), ('Fly spray ×2', '£0.00', True)]


def invoice():
    w, h = 820, 480

    def dr_(im, dr, k):
        dr.rounded_rectangle([0, 0, w * k, h * k], radius=18 * k, fill=C['white'])
        f_t, f_i, f_a, f_n = font('sans_bold', 24 * k), font('sans_semi', 32 * k), font('sans_bold', 32 * k), font('serif_it', 26 * k)
        x0, x1 = 50 * k, (w - 50) * k
        dr.text((x0, 40 * k), 'INVOICE · THIS MONTH', font=f_t, fill=C['forest'])
        dr.line([x0, 86 * k, x1, 86 * k], fill=C['stone'], width=2 * k)
        for i, (name, amt, forgot) in enumerate(ITEMS):
            y = (112 + i * 68) * k
            col = C['muted'] if forgot else C['ink']
            dr.text((x0, y), name, font=f_i, fill=col)
            dr.text((x1 - f_a.getlength(amt), y), amt, font=f_a, fill=C['rose'] if forgot else C['ink'])
            if forgot:
                nx = x0 + f_i.getlength(name) + 18 * k
                dr.text((nx, y + 4 * k), '(forgot)', font=f_n, fill=C['rose'])
        yt = 112 * k + len(ITEMS) * 68 * k + 6 * k
        dr.line([x0, yt, x1, yt], fill=C['ink'], width=3 * k)
        dr.text((x0, yt + 22 * k), 'TOTAL', font=f_t, fill=C['forest'])
        tot = '£420.00'
        dr.text((x1 - f_a.getlength(tot), yt + 16 * k), tot, font=f_a, fill=C['ink'])
    sp = supersample(dr_, w, h)
    # rubber stamp
    st = Image.new('RGBA', (290, 96), (0, 0, 0, 0)); sd = ImageDraw.Draw(st)
    sd.rounded_rectangle([5, 5, 285, 91], radius=12, outline=C['rose'] + (210,), width=7)
    fs = font('sans_xbold', 38)
    sd.text((145 - text_w('UNBILLED', fs) / 2, 23), 'UNBILLED', font=fs, fill=C['rose'] + (210,))
    st = st.rotate(8, resample=Image.BICUBIC, expand=True)
    sp.alpha_composite(st, (318, h - st.height - 6))
    sp = sp.rotate(-2, resample=Image.BICUBIC, expand=True)
    return with_shadow(sp, blur=16, off=(0, 10), alpha=55)[0]


def card():
    im, d = canvas(C['oat'])
    trk(d, 540, 100, 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 26), C['saddle'], 5)
    badge(d, 540, 150, 'THE FORGOTTEN EXTRAS', C['saddle'], C['cream'])
    text = 'I changed three rugs, held the horse for the vet and fly sprayed twice. Then I invoiced for none of it.'
    f = fit(text, 'serif', 900, 300, 66)
    centred(d, text, f, C['ink'], 250, maxw=900)
    inv = invoice()
    im.paste(inv, (540 - inv.width // 2, 565), inv)
    centred(d, 'What’s the biggest extra you forgot to charge for?', font('serif_it', 40), C['saddle'], 1130, maxw=880)
    paste_logo(im, 'forest', 150, 540, 1268)
    path = os.path.join(OUT, 'confession-cards', 'confession-forgotten-extras.jpg')
    im.save(path, quality=92)
    return path


if __name__ == '__main__':
    print(card())
