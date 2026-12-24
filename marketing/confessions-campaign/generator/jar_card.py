"""The Quick Question Jar explainer card (post 1080x1350 and story 1080x1920)."""
from social import *
import ep04

RULES = [('£1', 'Every “just a quick question”'),
         ('£1', '“Sorry, just a quick one…”'),
         ('£1', 'Asking if that counts as a quick question'),
         ('£2', 'Anything after 9pm')]


def card(h):
    im, d = canvas(C['linen'], 1080, h)
    top = 0 if h == 1350 else 260
    trk(d, 540, top + 90, 'LIVERY YARD OWNER CONFESSIONS', font('sans_bold', 26), C['saddle'], 5)
    centred(d, 'The Quick Question Jar', font('serif_black', 74), C['ink'], top + 150)
    centred(d, 'It’s never a quick question. So now it costs £1.', font('serif_it', 40), C['saddle'], top + 258)
    # jar on the left, full of coins
    ep04.draw_jar(im, 270, top + 640, 99)
    # rules on the right
    fp, fr = font('sans_xbold', 44), font('sans_semi', 33)
    trk(d, 500, top + 410, 'THE RULES', font('sans_bold', 24), C['forest'], 4, anchor='l')
    y = top + 460
    for price, rule in RULES:
        d.rounded_rectangle([500, y, 596, y + 62], radius=31, fill=C['forest'])
        d.text((548 - text_w(price, fp) / 2, y + 6), price, font=fp, fill=C['cream'])
        lines = wrap(rule, fr, 380)
        ly = y + 31 - len(lines) * 21
        for ln in lines:
            d.text((618, ly), ln, font=fr, fill=C['ink']); ly += 42
        y += 112
    # running total
    d.rounded_rectangle([290, top + 915, 790, top + 1030], radius=20, fill=C['white'])
    trk(d, 540, top + 935, 'JAR TOTAL SO FAR', font('sans_bold', 22), C['muted'], 4)
    centred(d, '£214', font('sans_xbold', 44), C['saddle'], top + 968)
    centred(d, 'Free printable label in our bio. Stick it on a jar. Tag us.', font('sans_semi', 30), C['ink'], top + 1060)
    d.rectangle([480, top + 1125, 600, top + 1128], fill=C['saddle'])
    centred(d, 'Confession received. No judgement. Well, minimal judgement.', font('serif_it', 30), C['saddle'], top + 1148)
    paste_logo(im, 'forest', 150, 540, top + 1262)
    name = f'quick-question-jar-explainer-{"post" if h == 1350 else "story"}.jpg'
    os.makedirs(os.path.join(OUT, 'jar'), exist_ok=True)
    im.convert('RGB').save(os.path.join(OUT, 'jar', name), quality=92)
    return name


if __name__ == '__main__':
    for h in (1350, 1920): print(card(h))
