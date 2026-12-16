# Draws the Lantern Keep app icon at 1024px and saves the sizes the game needs.
from PIL import Image, ImageDraw, ImageFilter
import math, os
S = 1024
def icon(maskable=False):
    img = Image.new('RGB', (S, S))
    px = img.load()
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - S/2, y - S*0.42) / (S*0.75)
            t = min(1, d)
            px[x, y] = (int(44*(1-t) + 16*t), int(58*(1-t) + 20*t), int(96*(1-t) + 38*t))
    # glow
    glow = Image.new('RGBA', (S, S), (0,0,0,0))
    g = ImageDraw.Draw(glow)
    g.ellipse((S*0.22, S*0.12, S*0.78, S*0.68), fill=(255, 190, 80, 150))
    glow = glow.filter(ImageFilter.GaussianBlur(S*0.09))
    img = Image.alpha_composite(img.convert('RGBA'), glow)
    d = ImageDraw.Draw(img)
    k = 0.78 if maskable else 1.0
    def P(x, y): return (S/2 + (x - S/2)*k, S/2 + (y - S/2)*k)
    def R(x0, y0, x1, y1, fill, r=0):
        a, b = P(x0, y0), P(x1, y1)
        d.rounded_rectangle((a[0], a[1], b[0], b[1]), radius=r*k, fill=fill)
    # hills
    hill = [P(0, 860), P(260, 760), P(520, 800), P(780, 740), P(1024, 820), P(1024, 1024), P(0, 1024)]
    d.polygon(hill, fill=(36, 74, 52))
    # keep: walls and towers
    stone, dark = (176, 166, 150), (128, 118, 104)
    R(250, 640, 774, 900, dark)
    R(250, 620, 774, 880, stone)
    for x in (250, 640):
        R(x - 20, 470, x + 154, 900, dark)
        R(x - 20, 455, x + 154, 880, stone)
        roof = [P(x - 44, 470), P(x + 178, 470), P(x + 67, 300)]
        d.polygon(roof, fill=(190, 70, 60))
    for x in range(270, 760, 70):
        R(x, 590, x + 40, 625, stone)
    R(462, 740, 562, 880, (90, 58, 38), 50)
    # lantern above the gate
    R(506, 250, 518, 470, (70, 52, 36))
    R(432, 360, 592, 560, (52, 40, 30), 30)
    R(458, 384, 566, 536, (255, 214, 110), 22)
    R(478, 404, 546, 516, (255, 244, 200), 18)
    cap = [P(420, 364), P(604, 364), P(512, 296)]
    d.polygon(cap, fill=(52, 40, 30))
    return img.convert('RGB')
os.makedirs('icons', exist_ok=True)
base = icon(); mask = icon(True)
base.resize((180, 180), Image.LANCZOS).save('icons/apple-touch-icon.png')
base.resize((192, 192), Image.LANCZOS).save('icons/icon-192.png')
base.resize((512, 512), Image.LANCZOS).save('icons/icon-512.png')
base.resize((32, 32), Image.LANCZOS).save('icons/icon-32.png')
mask.resize((512, 512), Image.LANCZOS).save('icons/icon-maskable-512.png')
print('icons written')
