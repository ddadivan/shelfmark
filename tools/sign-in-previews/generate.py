"""Draws the muted preview pictures of the sign-in cards as SVG (480x360, 4:3). See README.md."""
import math
import os
import random
import sys

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
W, H = 480, 360


def svg(body, bg):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'
        '<defs>'
        '<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>'
        '<filter id="haze" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18"/></filter>'
        '<filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="8"/></filter>'
        '</defs>'
        f'{bg}{body}</svg>'
    )


def grad(id_, top, bottom, x2=0, y2=1):
    return (
        f'<linearGradient id="{id_}" x1="0" y1="0" x2="{x2}" y2="{y2}">'
        f'<stop offset="0" stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/></linearGradient>'
    )


def sky(top, bottom):
    return f'<defs>{grad("sky", top, bottom)}</defs><rect width="{W}" height="{H}" fill="url(#sky)"/>'


def flat(color):
    return f'<rect width="{W}" height="{H}" fill="{color}"/>'


def ground_shadow(cx, cy, rx, ry, op=0.18):
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#000" opacity="{op}" filter="url(#shadow)"/>'


IMAGES = {}

# A ten-minute morning stretch (video thumbnail): warm room, window light, mat, plant, timestamp.
IMAGES['stretching'] = svg(
    '<rect x="300" y="40" width="120" height="150" rx="6" fill="#f3ece2"/>'
    '<rect x="306" y="46" width="51" height="66" fill="#dfe6e3"/><rect x="363" y="46" width="51" height="66" fill="#dfe6e3"/>'
    '<rect x="306" y="118" width="51" height="66" fill="#e3e8e4"/><rect x="363" y="118" width="51" height="66" fill="#e3e8e4"/>'
    '<polygon points="300,190 420,190 470,360 230,360" fill="#fff" opacity="0.18"/>'
    '<rect x="0" y="250" width="480" height="110" fill="#d9c9b6"/>'
    '<polygon points="70,300 330,284 400,318 120,340" fill="#9fb3a3"/>'
    '<g stroke="#6f625a" stroke-linecap="round" fill="none"><path d="M222 246 L 196 302 M222 246 L 252 302" stroke-width="15"/><path d="M222 248 C 226 222, 222 200, 208 182" stroke-width="20"/><path d="M212 190 C 196 160, 176 144, 150 140 M206 186 C 190 168, 172 158, 156 154" stroke-width="10"/></g>'
    '<circle cx="196" cy="166" r="15" fill="#6f625a"/>'
    '<rect x="40" y="170" width="44" height="54" rx="6" fill="#b8a48f"/>'
    '<path d="M62 172 C 40 130, 30 120, 20 110 M62 172 C 70 125, 85 110, 100 100 M62 172 C 56 140, 60 120, 64 96" stroke="#8ea18c" stroke-width="10" stroke-linecap="round" fill="none"/>'
    '<rect x="404" y="318" width="58" height="26" rx="5" fill="#2f2b28" opacity="0.72"/>'
    '<text x="433" y="336" font-family="Helvetica, Arial, sans-serif" font-size="15" font-weight="600" fill="#fff" text-anchor="middle">10:04</text>',
    flat('#e9dfd2'),
)

# Watercolour for complete beginners: paper, soft washes, a brush.
_w = ''.join(
    f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" opacity="0.55" filter="url(#soft)"/>'
    for x, y, r, c in [
        (130, 130, 70, '#a9c0d2'), (210, 170, 60, '#d9b3b0'), (300, 120, 66, '#e2cf9f'),
        (360, 210, 54, '#b4c9b0'), (160, 240, 50, '#c7b6d1'), (260, 250, 44, '#a9c0d2'),
    ]
)
IMAGES['watercolour'] = svg(
    _w
    + '<g transform="rotate(-28 340 290)"><rect x="200" y="284" width="190" height="12" rx="6" fill="#b49a7c"/>'
    '<rect x="390" y="283" width="26" height="14" fill="#a6a8ab"/><path d="M416 283 L 452 290 L 416 297 Z" fill="#5a4a40"/></g>',
    flat('#f5f1ea'),
)

# Wool coat, straight cut: a camel coat on a hanger.
IMAGES['woolCoat'] = svg(
    ground_shadow(240, 330, 110, 10, 0.12)
    + '<path d="M240 40 C 228 40, 228 56, 240 58 L 170 92 L 310 92 Z" fill="none" stroke="#8c8a86" stroke-width="5"/>'
    '<path d="M184 96 L 146 112 L 114 290 L 144 296 L 170 160 Z" fill="#b39373"/><path d="M296 96 L 334 112 L 366 290 L 336 296 L 310 160 Z" fill="#b39373"/>'
    '<path d="M180 92 L 300 92 L 330 140 L 322 330 L 158 330 L 150 140 Z" fill="#c4a685"/>'
    '<path d="M214 92 L 240 170 L 266 92" fill="#b39373"/><path d="M240 170 L 240 330" stroke="#a68767" stroke-width="3"/>'
    '<circle cx="252" cy="200" r="5" fill="#8a6f55"/><circle cx="252" cy="240" r="5" fill="#8a6f55"/><circle cx="252" cy="280" r="5" fill="#8a6f55"/>'
    '<path d="M196 250 L 222 250" stroke="#a68767" stroke-width="3"/><path d="M258 250 L 284 250" stroke="#a68767" stroke-width="3"/>',
    flat('#e6e1db'),
)

# Lisbon in May: pastel houses on a hill and a yellow tram.
_houses = ''
for i, (x, h, c) in enumerate([(0, 150, '#e9c7b5'), (70, 180, '#d9dccb'), (150, 140, '#e8d9b0'), (220, 190, '#c9d6dc'), (300, 160, '#ebcfc4'), (380, 175, '#dcd2c3')]):
    y = 260 - h
    _houses += f'<rect x="{x}" y="{y}" width="80" height="{h}" fill="{c}"/><polygon points="{x - 4},{y} {x + 40},{y - 22} {x + 84},{y}" fill="#c99a85"/>'
    for wy in range(y + 20, 240, 36):
        _houses += f'<rect x="{x + 16}" y="{wy}" width="14" height="20" fill="#fff" opacity="0.7"/><rect x="{x + 48}" y="{wy}" width="14" height="20" fill="#fff" opacity="0.7"/>'
IMAGES['lisbon'] = svg(
    _houses
    + '<rect x="0" y="260" width="480" height="100" fill="#cdc6bd"/>'
    '<path d="M0 300 L 480 300" stroke="#a9a196" stroke-width="3"/>'
    '<rect x="150" y="214" width="180" height="88" rx="14" fill="#e3c26f"/>'
    '<rect x="150" y="270" width="180" height="16" fill="#d8d1c3"/>'
    + ''.join(f'<rect x="{162 + i * 42}" y="228" width="32" height="30" rx="4" fill="#f4eee2"/>' for i in range(4))
    + '<path d="M240 214 L 240 170 L 300 150" stroke="#6b645c" stroke-width="3" fill="none"/>'
    '<circle cx="190" cy="304" r="10" fill="#5f5a54"/><circle cx="290" cy="304" r="10" fill="#5f5a54"/>',
    sky('#cddce6', '#eef0ec'),
)

# Beginner sourdough: a scored loaf on a board, flour.
_flour = ''.join(
    f'<circle cx="{random.Random(i).randint(40, 440)}" cy="{random.Random(i + 99).randint(250, 340)}" r="{random.Random(i + 7).uniform(1, 2.6):.1f}" fill="#fff" opacity="0.8"/>'
    for i in range(70)
)
IMAGES['sourdough'] = svg(
    '<rect x="0" y="220" width="480" height="140" fill="#c9b49c"/>'
    '<ellipse cx="240" cy="270" rx="200" ry="56" fill="#a98d71"/>'
    + ground_shadow(240, 278, 140, 22, 0.25)
    + '<ellipse cx="240" cy="220" rx="138" ry="76" fill="#c6935f"/>'
    '<ellipse cx="226" cy="200" rx="104" ry="46" fill="#d6aa77"/>'
    '<path d="M150 214 C 200 170, 280 168, 330 206" stroke="#efe0c4" stroke-width="9" fill="none" stroke-linecap="round"/>'
    '<path d="M176 240 C 220 214, 270 214, 306 236" stroke="#e7d2ae" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.8"/>'
    + _flour,
    flat('#ebe3d8'),
)

# How to frame prints at home: three framed prints on a wall.
IMAGES['framing'] = svg(
    ground_shadow(150, 170, 70, 90, 0.12)
    + '<rect x="80" y="70" width="140" height="190" fill="#5e5853"/><rect x="92" y="82" width="116" height="166" fill="#f6f2ec"/>'
    '<rect x="112" y="104" width="76" height="110" fill="#c8d2cf"/><circle cx="150" cy="140" r="18" fill="#e3c0a6"/>'
    '<path d="M112 214 L 140 170 L 162 196 L 188 160 L 188 214 Z" fill="#93a79b"/>'
    + ground_shadow(330, 130, 60, 60, 0.12)
    + '<rect x="270" y="60" width="130" height="120" fill="#b49b80"/><rect x="280" y="70" width="110" height="100" fill="#f6f2ec"/>'
    '<rect x="296" y="86" width="78" height="68" fill="#dcc9b9"/><path d="M296 154 C 320 110, 350 110, 374 154 Z" fill="#c39a86"/>'
    '<rect x="276" y="200" width="118" height="80" fill="#5e5853"/><rect x="284" y="208" width="102" height="64" fill="#f6f2ec"/>'
    '<path d="M296 250 C 316 222, 334 238, 350 226 C 362 218, 370 230, 374 236" stroke="#8b9aa6" stroke-width="4" fill="none"/>'
    '<rect x="0" y="320" width="480" height="40" fill="#d7cdc0"/>',
    flat('#e4ddd3'),
)

# Kyoto away from the crowds: misty hills and a pagoda.
_pagoda = '<g fill="#6d625e">'
for i in range(4):
    w = 96 - i * 18
    y = 250 - i * 38
    _pagoda += f'<path d="M{330 - w / 2 - 14} {y} L {330 + w / 2 + 14} {y} L {330 + w / 2} {y - 12} L {330 - w / 2} {y - 12} Z"/>'
    _pagoda += f'<rect x="{330 - w / 2 + 8}" y="{y}" width="{w - 16}" height="26"/>'
_pagoda += '<rect x="327" y="90" width="6" height="40"/></g>'
IMAGES['kyoto'] = svg(
    '<path d="M0 210 C 80 160, 140 170, 220 200 C 300 230, 380 150, 480 170 L 480 360 L 0 360 Z" fill="#c8cfc8" opacity="0.8"/>'
    + _pagoda
    + '<path d="M0 260 C 100 230, 180 250, 260 270 C 340 290, 420 240, 480 250 L 480 360 L 0 360 Z" fill="#a8b5a6"/>'
    '<rect x="0" y="250" width="480" height="60" fill="#f1ece4" opacity="0.4" filter="url(#haze)"/>'
    '<path d="M0 310 C 120 290, 260 320, 480 300 L 480 360 L 0 360 Z" fill="#8f9f8f"/>'
    '<g fill="#c98f7c"><rect x="80" y="236" width="8" height="70"/><rect x="132" y="236" width="8" height="70"/><rect x="66" y="228" width="88" height="9" rx="3"/><rect x="74" y="246" width="72" height="6"/></g>',
    sky('#e6e4de', '#f2ede6'),
)

# Photography basics: a camera on a table.
IMAGES['photography'] = svg(
    '<rect x="0" y="250" width="480" height="110" fill="#cfc5b8"/>'
    + ground_shadow(240, 290, 150, 18, 0.22)
    + '<rect x="110" y="130" width="260" height="160" rx="22" fill="#4b4a4c"/>'
    '<rect x="110" y="170" width="260" height="90" fill="#8d7a68"/>'
    '<rect x="150" y="110" width="70" height="30" rx="8" fill="#4b4a4c"/><rect x="300" y="116" width="36" height="16" rx="4" fill="#9a9a9c"/>'
    '<circle cx="240" cy="214" r="66" fill="#3a393b"/><circle cx="240" cy="214" r="50" fill="#5d6873"/>'
    '<circle cx="240" cy="214" r="30" fill="#2c3036"/><circle cx="224" cy="198" r="9" fill="#fff" opacity="0.35"/>'
    '<circle cx="340" cy="152" r="7" fill="#c98f7c"/>',
    flat('#e7e2da'),
)

# Colour palettes from old travel posters: a poster scene with a swatch strip.
IMAGES['palettes'] = svg(
    '<circle cx="320" cy="120" r="54" fill="#e8c38f"/>'
    '<path d="M0 200 L 120 120 L 200 180 L 290 110 L 480 220 L 480 260 L 0 260 Z" fill="#a9877a"/>'
    '<rect x="0" y="230" width="480" height="60" fill="#7f9fae"/>'
    '<path d="M0 250 C 60 244, 120 256, 180 250 C 240 244, 300 256, 360 250 C 420 244, 460 254, 480 250" stroke="#dfe7e6" stroke-width="3" fill="none" opacity="0.7"/>'
    '<rect x="0" y="290" width="480" height="70" fill="#f1ebe0"/>'
    + ''.join(f'<rect x="{40 + i * 82}" y="304" width="70" height="42" rx="6" fill="{c}"/>' for i, c in enumerate(['#e8c38f', '#a9877a', '#7f9fae', '#c88d72', '#5f6f6d']))
    ,
    sky('#e9dccb', '#efe6da'),
)

# The best weeknight ramen: a bowl from above.
_noodles = ''.join(
    f'<path d="M{180 + i * 9} 180 C {200 + i * 7} 210, {170 + i * 9} 240, {200 + i * 8} 270" stroke="#ecd9a8" stroke-width="5" fill="none" stroke-linecap="round"/>'
    for i in range(10)
)
IMAGES['ramen'] = svg(
    ground_shadow(240, 192, 150, 150, 0.2)
    + '<circle cx="240" cy="180" r="150" fill="#ece7df"/><circle cx="240" cy="180" r="126" fill="#d8b98d"/>'
    + _noodles
    + '<ellipse cx="300" cy="140" rx="34" ry="26" fill="#f6efe0"/><ellipse cx="300" cy="140" rx="16" ry="13" fill="#e6b36c"/>'
    '<ellipse cx="292" cy="210" rx="30" ry="24" fill="#f6efe0"/><ellipse cx="292" cy="210" rx="14" ry="12" fill="#e6b36c"/>'
    '<rect x="150" y="100" width="34" height="80" rx="3" fill="#4e5650" transform="rotate(-14 167 140)"/>'
    '<circle cx="230" cy="130" r="22" fill="#c9a08a"/><circle cx="230" cy="130" r="10" fill="#e8d0c2"/>'
    + ''.join(f'<circle cx="{x}" cy="{y}" r="5" fill="#9fb48e"/>' for x, y in [(250, 240), (262, 252), (238, 256), (270, 236), (226, 244)]),
    flat('#c9c1b6'),
)

# Small balcony garden ideas: railing, pots, string lights.
IMAGES['balcony'] = svg(
    '<rect x="0" y="230" width="480" height="130" fill="#cfc6bb"/>'
    '<path d="M0 60 C 120 100, 360 100, 480 60" stroke="#8b847c" stroke-width="2" fill="none"/>'
    + ''.join(f'<circle cx="{x}" cy="{60 + 40 * math.sin(math.pi * x / 480):.0f}" r="6" fill="#efd9a0"/>' for x in range(30, 480, 50))
    + '<rect x="0" y="180" width="480" height="8" fill="#7d776f"/>'
    + ''.join(f'<rect x="{x}" y="188" width="5" height="100" fill="#7d776f"/>' for x in range(20, 480, 34))
    + '<path d="M60 250 L 140 250 L 130 320 L 70 320 Z" fill="#c4917a"/>'
    '<path d="M100 250 C 70 210, 60 190, 54 170 M100 250 C 110 200, 130 180, 150 170 M100 250 C 96 210, 100 190, 104 160" stroke="#8ea18c" stroke-width="12" stroke-linecap="round" fill="none"/>'
    '<path d="M200 270 L 260 270 L 254 320 L 206 320 Z" fill="#d7c6b1"/><circle cx="230" cy="246" r="30" fill="#a3b59c"/><circle cx="214" cy="236" r="6" fill="#e2b6b0"/><circle cx="244" cy="230" r="6" fill="#e2b6b0"/>'
    '<path d="M320 240 L 420 240 L 410 320 L 330 320 Z" fill="#b9a38d"/>'
    '<path d="M330 240 C 320 200, 340 190, 350 170 M370 240 C 370 190, 380 180, 390 160 M405 240 C 410 210, 430 200, 440 190" stroke="#7f9682" stroke-width="10" stroke-linecap="round" fill="none"/>',
    sky('#dfe5e6', '#ece8e1'),
)

# Minimal leather sneakers: a white sneaker in profile.
IMAGES['sneakers'] = svg(
    ground_shadow(240, 262, 160, 12, 0.2)
    + '<path d="M80 250 C 80 200, 100 170, 150 160 L 200 150 C 230 146, 250 170, 280 190 L 360 210 C 400 218, 410 236, 404 250 Z" fill="#f7f5f1"/>'
    '<path d="M76 250 L 408 250 L 404 266 L 80 266 Z" fill="#dcd6cc"/>'
    '<path d="M150 160 C 170 180, 200 196, 240 200" stroke="#d9d2c8" stroke-width="3" fill="none"/>'
    + ''.join(f'<circle cx="{200 + i * 18}" cy="{170 + i * 8}" r="3" fill="#b9b1a6"/>' for i in range(4))
    + '<path d="M90 236 C 130 236, 140 226, 150 210" stroke="#e5ded4" stroke-width="3" fill="none"/>',
    flat('#e5e2dd'),
)

# Board games for two players: a board, pieces and a die from above.
_board = ''.join(
    f'<rect x="{110 + c * 32}" y="{70 + r * 32}" width="32" height="32" fill="{"#e9dcc6" if (r + c) % 2 == 0 else "#c9b394"}"/>'
    for r in range(6)
    for c in range(8)
)
IMAGES['boardGames'] = svg(
    ground_shadow(238, 176, 140, 110, 0.18)
    + '<rect x="100" y="60" width="276" height="212" rx="6" fill="#8d6f58"/>'
    + _board
    + '<circle cx="158" cy="118" r="11" fill="#c98f7c"/><circle cx="222" cy="182" r="11" fill="#c98f7c"/>'
    '<circle cx="286" cy="150" r="11" fill="#6f7d86"/><circle cx="318" cy="214" r="11" fill="#6f7d86"/>'
    '<g transform="rotate(14 412 290)"><rect x="388" y="266" width="48" height="48" rx="8" fill="#f6f2ec"/>'
    '<circle cx="400" cy="278" r="4" fill="#5b5550"/><circle cx="412" cy="290" r="4" fill="#5b5550"/><circle cx="424" cy="302" r="4" fill="#5b5550"/></g>'
    '<path d="M60 300 a 12 12 0 1 1 0.1 0 Z" fill="#a7b49c"/><rect x="50" y="300" width="20" height="26" rx="5" fill="#a7b49c"/>',
    flat('#cfc4b5'),
)

# Linen shirt in sage green: a flat-lay shirt.
IMAGES['linenShirt'] = svg(
    ground_shadow(240, 322, 120, 10, 0.14)
    + '<path d="M196 50 L 284 50 L 360 80 L 412 160 L 370 186 L 340 150 L 340 320 L 140 320 L 140 150 L 110 186 L 68 160 L 120 80 Z" fill="#a9b8a2"/>'
    '<path d="M196 50 L 240 96 L 284 50 L 266 44 L 240 70 L 214 44 Z" fill="#96a78f"/>'
    '<path d="M240 96 L 240 320" stroke="#93a38c" stroke-width="3"/>'
    + ''.join(f'<circle cx="248" cy="{y}" r="4" fill="#eef0e8"/>' for y in (130, 170, 210, 250, 290))
    + '<path d="M160 120 L 200 120 L 200 150 L 160 150 Z" fill="none" stroke="#93a38c" stroke-width="3"/>',
    flat('#ece8e1'),
)

# Bikepacking the Dolomites: jagged peaks, a road, a loaded bike.
IMAGES['bikepacking'] = svg(
    '<path d="M0 220 L 50 150 L 80 170 L 120 90 L 150 140 L 180 110 L 220 180 L 260 100 L 300 60 L 330 120 L 370 90 L 420 160 L 480 120 L 480 260 L 0 260 Z" fill="#b7aea8"/>'
    '<path d="M260 100 L 300 60 L 330 120 L 310 110 L 296 90 L 280 108 Z" fill="#f3f0ec"/>'
    '<path d="M100 120 L 120 90 L 140 124 L 126 116 Z" fill="#f3f0ec"/>'
    '<path d="M0 240 C 120 210, 260 220, 480 200 L 480 360 L 0 360 Z" fill="#a8b59a"/>'
    '<path d="M180 360 C 220 300, 300 270, 400 236" stroke="#d7cfc3" stroke-width="30" fill="none"/>'
    '<g stroke="#4f4b48" stroke-width="5" fill="none"><circle cx="196" cy="300" r="26"/><circle cx="270" cy="300" r="26"/>'
    '<path d="M196 300 L 226 262 L 260 262 L 270 300 M226 262 L 236 300 L 196 300 M256 252 L 262 262"/></g>'
    '<rect x="222" y="268" width="30" height="14" rx="4" fill="#c98f7c"/>',
    sky('#d9e2e8', '#efede8'),
)

# How to pair two typefaces: a serif and a sans side by side.
IMAGES['typefaces'] = svg(
    '<rect x="40" y="60" width="190" height="240" rx="8" fill="#fbf9f5"/><rect x="250" y="60" width="190" height="240" rx="8" fill="#fbf9f5"/>'
    '<text x="135" y="210" font-family="Georgia, \'DejaVu Serif\', serif" font-size="110" fill="#4c4743" text-anchor="middle">Aa</text>'
    '<text x="345" y="210" font-family="Helvetica, \'DejaVu Sans\', sans-serif" font-size="104" font-weight="700" fill="#b4846d" text-anchor="middle">Aa</text>'
    '<rect x="80" y="240" width="110" height="6" rx="3" fill="#d8d1c6"/><rect x="96" y="256" width="78" height="6" rx="3" fill="#e3ddd3"/>'
    '<rect x="290" y="240" width="110" height="6" rx="3" fill="#d8d1c6"/><rect x="306" y="256" width="78" height="6" rx="3" fill="#e3ddd3"/>',
    flat('#e7e1d8'),
)

# Houseplants that like a north window: window, pot, big leaves.
_leaf = lambda x, y, r, s: (  # noqa: E731
    f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><path d="M0 0 C 30 -40, 80 -40, 100 0 C 80 40, 30 40, 0 0 Z" fill="#8fa38c"/>'
    '<path d="M0 0 L 96 0" stroke="#7a8f78" stroke-width="3"/></g>'
)
IMAGES['houseplants'] = svg(
    '<rect x="270" y="30" width="170" height="220" fill="#f2f1ec"/>'
    '<rect x="278" y="38" width="73" height="100" fill="#dde4e6"/><rect x="359" y="38" width="73" height="100" fill="#dde4e6"/>'
    '<rect x="278" y="146" width="73" height="96" fill="#e2e8e8"/><rect x="359" y="146" width="73" height="96" fill="#e2e8e8"/>'
    '<rect x="0" y="290" width="480" height="70" fill="#d3c6b6"/>'
    + ground_shadow(200, 312, 70, 8, 0.2)
    + '<path d="M150 230 L 250 230 L 238 312 L 162 312 Z" fill="#d9cfc2"/>'
    '<path d="M200 230 C 196 180, 190 150, 170 120 M200 230 C 210 180, 230 150, 260 130 M200 230 C 200 190, 204 160, 210 100" stroke="#7a8f78" stroke-width="5" fill="none"/>'
    + _leaf(170, 120, -150, 0.9) + _leaf(260, 130, -30, 0.85) + _leaf(210, 100, -80, 0.8) + _leaf(186, 170, -170, 0.7) + _leaf(222, 170, -10, 0.7),
    flat('#e6e0d7'),
)

# Cacio e pepe: spaghetti swirl on a plate, pepper.
_spiral = ''
for k in range(7):
    pts = []
    for t in range(0, 360 * 3, 12):
        a = math.radians(t + k * 50)
        r = 8 + t / 360 * 22 + k * 2
        pts.append(f'{240 + r * math.cos(a):.1f},{180 + r * 0.9 * math.sin(a):.1f}')
    _spiral += f'<polyline points="{" ".join(pts)}" stroke="#ead7a4" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.95"/>'
_pepper = ''.join(
    f'<circle cx="{240 + random.Random(i).uniform(-70, 70):.0f}" cy="{180 + random.Random(i + 50).uniform(-60, 60):.0f}" r="1.8" fill="#4a4540"/>'
    for i in range(60)
)
IMAGES['cacioEPepe'] = svg(
    ground_shadow(240, 192, 150, 140, 0.2)
    + '<circle cx="240" cy="180" r="148" fill="#f5f2ec"/><circle cx="240" cy="180" r="112" fill="#ece7de"/>'
    '<circle cx="240" cy="180" r="84" fill="#e3cf9a"/>'
    + _spiral + _pepper
    + '<rect x="400" y="60" width="16" height="250" rx="8" fill="#b9b3ab"/>',
    flat('#b9b0a4'),
)

# The best standing desks, tested: desk, monitor, lamp.
IMAGES['standingDesk'] = svg(
    '<rect x="0" y="300" width="480" height="60" fill="#cbbfb1"/>'
    '<rect x="90" y="170" width="300" height="14" rx="4" fill="#b49373"/>'
    '<rect x="136" y="184" width="14" height="116" fill="#5d5a57"/><rect x="330" y="184" width="14" height="116" fill="#5d5a57"/>'
    '<rect x="116" y="294" width="54" height="8" rx="3" fill="#5d5a57"/><rect x="310" y="294" width="54" height="8" rx="3" fill="#5d5a57"/>'
    '<rect x="170" y="70" width="150" height="90" rx="6" fill="#4b4a4c"/><rect x="176" y="76" width="138" height="78" rx="3" fill="#9fb1bd"/>'
    '<rect x="238" y="160" width="14" height="10" fill="#4b4a4c"/>'
    '<path d="M360 170 L 360 110 L 330 80" stroke="#6b6663" stroke-width="5" fill="none"/><path d="M314 74 L 346 70 L 340 96 Z" fill="#6b6663"/>'
    '<rect x="196" y="160" width="40" height="8" rx="3" fill="#e9e4dc"/>'
    '<path d="M110 170 C 106 140, 118 130, 126 120" stroke="#8ea18c" stroke-width="8" stroke-linecap="round" fill="none"/><rect x="104" y="150" width="24" height="20" rx="4" fill="#d8cbbd"/>',
    flat('#e7e2db'),
)

# Paint colours for a small room: fanned swatch cards and a brush.
_fan = ''.join(
    f'<g transform="rotate({-30 + i * 15} 200 300)"><rect x="180" y="90" width="44" height="210" rx="8" fill="#faf8f4"/>'
    f'<rect x="186" y="98" width="32" height="44" rx="4" fill="{c1}"/><rect x="186" y="148" width="32" height="44" rx="4" fill="{c2}"/>'
    f'<rect x="186" y="198" width="32" height="44" rx="4" fill="{c3}"/></g>'
    for i, (c1, c2, c3) in enumerate([
        ('#c7d1c4', '#aebcab', '#8fa08e'), ('#e6d3bd', '#d4b996', '#b99a77'), ('#d7c2c6', '#c3a3a9', '#a6838a'),
        ('#c9d3db', '#a9b8c4', '#8a9baa'), ('#e8dfc6', '#d8c9a0', '#bfae80'),
    ])
)
IMAGES['paint'] = svg(
    '<rect x="0" y="0" width="200" height="360" fill="#c9d3cb"/>'
    + _fan
    + '<g transform="rotate(20 380 180)"><rect x="372" y="60" width="16" height="140" rx="6" fill="#b49a7c"/><rect x="366" y="200" width="28" height="22" fill="#a6a8ab"/><rect x="366" y="222" width="28" height="40" rx="4" fill="#aebcab"/></g>',
    flat('#ebe6de'),
)

# Start running without getting hurt: a path into the hills at sunrise.
IMAGES['running'] = svg(
    '<circle cx="330" cy="150" r="40" fill="#efd3a8"/>'
    '<path d="M0 190 C 100 160, 200 170, 300 190 C 380 205, 430 180, 480 176 L 480 360 L 0 360 Z" fill="#b4bfa8"/>'
    '<path d="M0 240 C 120 220, 280 236, 480 220 L 480 360 L 0 360 Z" fill="#9dab92"/>'
    '<path d="M150 360 C 200 300, 250 260, 300 196 L 312 196 C 290 260, 290 300, 330 360 Z" fill="#ddd2c2"/>'
    + ''.join(f'<path d="M{x} {y} l 14 -44 l 14 44 Z" fill="#7f9076"/><rect x="{x + 12}" y="{y}" width="4" height="10" fill="#6c5e52"/>' for x, y in [(60, 250), (90, 262), (380, 240), (410, 256), (430, 236)]),
    sky('#ecdcc8', '#f2ece3'),
)

# Hidden beaches you can reach by ferry: sea, island, ferry, sand.
IMAGES['ferry'] = svg(
    '<rect x="0" y="170" width="480" height="190" fill="#9fbcc4"/>'
    '<path d="M260 172 C 300 120, 360 110, 420 172 Z" fill="#a1ae96"/>'
    '<path d="M0 290 C 120 270, 260 300, 480 280 L 480 360 L 0 360 Z" fill="#e9dcc1"/>'
    '<path d="M0 286 C 120 266, 260 296, 480 276" stroke="#f6f2ea" stroke-width="5" fill="none" opacity="0.8"/>'
    '<path d="M80 216 L 230 216 L 214 242 L 96 242 Z" fill="#f4f1ec"/>'
    '<rect x="110" y="196" width="80" height="20" fill="#f4f1ec"/><rect x="120" y="202" width="60" height="8" fill="#7f9fae"/>'
    '<rect x="150" y="180" width="12" height="16" fill="#c98f7c"/>'
    '<path d="M60 250 C 120 246, 200 252, 260 246" stroke="#d6e3e6" stroke-width="3" fill="none"/>',
    sky('#d8e4e8', '#eef0ec'),
)

for name, content in IMAGES.items():
    with open(os.path.join(OUT, f'{name}.svg'), 'w') as f:
        f.write(content)
print(len(IMAGES), 'svgs')
