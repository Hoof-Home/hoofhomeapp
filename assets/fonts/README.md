# Fonts

Montserrat (text) and Playfair Display (headings), cut down to Latin letters, numbers and punctuation. That's about a
quarter of the full files, and the app can't show anything until they've arrived, so it matters on a slow signal.

- `Montserrat_*.ttf`: [Montserrat](https://github.com/JulietaUla/Montserrat), licence in `Montserrat-OFL.txt`.
- `HoofHomeSerif_*.ttf`: [Playfair Display](https://github.com/clauseggers/Playfair-Display), licence in
  `PlayfairDisplay-OFL.txt`. Its licence says a changed copy can't keep the name, so this one has its own.

To add letters, cut the full font down again with [fonttools](https://github.com/fonttools/fonttools)' `pyftsubset`, keeping
these features: `kern,liga,lnum,tnum,pnum,onum,ccmp,locl,mark,mkmk,calt,frac,numr,dnom`.

## Icons

`HoofHomeIcons.ttf` is the app's icons, as one small font. Most are from [Phosphor](https://phosphoricons.com) (licence in
`Phosphor-LICENSE.txt`). The horse is the one in the logo, and the horseshoe and the jump are drawn for the app.
`src/components/icons.ts` lists what each one is called. Both files are made by `make-icons.py`, so don't change them by hand.

To add an icon, put its name in the app and Phosphor's name for it in `ICONS`, near the top of `make-icons.py`, and run that
again. The first few lines of it say what it needs.
