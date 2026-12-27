# The site's mark, light and dark, as SVG: python3 scripts/draw/logo.py public
# A parasite in a round field, its diagnostic features cut out large. b field, w body, h accent.
import sys
LIGHT, DARK = ('#1E4D57', '#FFF3DC', '#F3B24C'), ('#2F7480', '#FFF3DC', '#F3B24C')

def circ(x, y, r, fill): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"/>'
def path(d, fill='none', line=None, width=0, extra=''):
    return f'<path d="{d}" fill="{fill}"' + (f' stroke="{line}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"' if line else '') + f' {extra}/>'
def badge(b, inner): return f'<clipPath id="c"><circle cx="50" cy="50" r="48"/></clipPath><g clip-path="url(#c)">{circ(50, 50, 48, b)}{inner}</g>'

# Giardia trophozoite: pear shape, two nuclei, four pairs of flagella
def giardia(b, w, h):
    s = '<g transform="translate(50 47) rotate(12) scale(.88)">'
    for k in (-1, 1):
        for d in ('M14 -24C22 -31 27 -28 33 -34', 'M20 0C30 -2 33 8 42 5', 'M12 19C21 22 22 31 32 33', 'M1 37C8 39 7 46 13 50'): s += path(d, 'none', w, 4, f'transform="scale({k} 1)"')
    s += path('M-3 39C-8 29 -26 12 -26 -10C-26 -28 -13 -37 0 -37S26 -28 26 -10C26 12 8 29 3 39Z', w, w, 2)
    for x in (-10.8, 10.8): s += f'<ellipse cx="{x}" cy="-12.5" rx="8.2" ry="10.8" fill="{b}"/>' + circ(x, -11.5, 4.2, h)
    return badge(b, s + path('M-8.5 7.5C-3.5 12.5 3.5 12.5 8.5 7.5', 'none', b, 3.8) + path('M0 18V28', 'none', b, 3.2) + '</g>')

for tone, colours in (('', LIGHT), ('-dark', DARK)):
    open(f'{sys.argv[1]}/logo{tone}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{giardia(*colours)}</svg>')
