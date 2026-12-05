"""Draws the README banners, social preview, architecture figure and mark. Run: python scripts/figures.py"""
from PIL import Image, ImageDraw, ImageFont
import os

SERIF = "/usr/share/fonts/truetype/sand-box/custom/Source Serif Pro/SourceSerifPro-Regular.ttf"
SERIF_B = "/usr/share/fonts/truetype/sand-box/custom/Source Serif Pro/SourceSerifPro-Semibold.ttf"
MONO = "/usr/share/fonts/truetype/sand-box/google/IBM Plex Mono/IBMPlexMono-Regular.ttf"
for p in (SERIF, SERIF_B):
    if not os.path.exists(p):
        raise SystemExit("Source Serif font not found; set the paths at the top of this file")
if not os.path.exists(MONO):
    MONO = MONO.replace("Regular", "SemiBold")

THEMES = {
    "light": dict(bg="#FBFAF7", fg="#1D1F22", muted="#6B6F76", accent="#2F6B4F"),
    "dark": dict(bg="#16181B", fg="#E6E4DF", muted="#9AA0A6", accent="#6FBF94"),
}
OUT = os.path.join(os.path.dirname(__file__), "..", "docs", "assets")


def f(path, size):
    return ImageFont.truetype(path, size)


def banner(theme, w=1280, h=320, name="banner"):
    t = THEMES[theme]
    im = Image.new("RGB", (w, h), t["bg"])
    d = ImageDraw.Draw(im)
    d.text((64, 58), "capgate", font=f(SERIF_B, 84), fill=t["fg"])
    d.text((66, 168), "An agent that pays per request on Celo, inside limits its owner set.", font=f(SERIF, 30), fill=t["fg"])
    d.text((66, 222), "Altana session key  ·  daily cap  ·  contract allowlist  ·  expiry  ·  x402  ·  ERC-8004",
           font=f(MONO, 20), fill=t["muted"])
    # cap line: a budget bar with spent part in accent and a tick at the cap
    x0, x1, y = 820, 1210, 96
    d.line([(x0, y), (x1, y)], fill=t["muted"], width=2)
    d.line([(x0, y), (x0 + int((x1 - x0) * 0.95), y)], fill=t["accent"], width=6)
    cap = x0 + int((x1 - x0) * 0.95)
    d.line([(cap, y - 18), (cap, y + 18)], fill=t["fg"], width=2)
    d.text((cap - 60, y + 24), "daily cap", font=f(MONO, 16), fill=t["fg"])
    d.text((x0, y - 40), "spent today", font=f(MONO, 16), fill=t["accent"])
    im.save(os.path.join(OUT, f"{name}-{theme}.png"))


def social():
    t = THEMES["light"]
    w, h = 1280, 640
    im = Image.new("RGB", (w, h), t["bg"])
    d = ImageDraw.Draw(im)
    d.text((80, 150), "capgate", font=f(SERIF_B, 120), fill=t["fg"])
    d.text((84, 310), "An agent that pays per request on Celo,", font=f(SERIF, 40), fill=t["fg"])
    d.text((84, 362), "inside limits its owner set on chain.", font=f(SERIF, 40), fill=t["fg"])
    d.text((84, 470), "Altana session key · x402 · ERC-8004 · Celo", font=f(MONO, 26), fill=t["accent"])
    im.save(os.path.join(OUT, "social-preview.png"))


def mark():
    t = THEMES["light"]
    im = Image.new("RGB", (256, 256), t["bg"])
    d = ImageDraw.Draw(im)
    d.line([(40, 150), (216, 150)], fill=t["muted"], width=4)
    d.line([(40, 150), (190, 150)], fill=t["accent"], width=14)
    d.line([(190, 110), (190, 190)], fill=t["fg"], width=5)
    d.text((40, 60), "cg", font=f(SERIF_B, 56), fill=t["fg"])
    im.save(os.path.join(OUT, "mark.png"))


def box(d, xy, title, lines, t, accent=False):
    x, y, w, h = xy
    d.rectangle([x, y, x + w, y + h], outline=t["accent"] if accent else t["muted"], width=2)
    d.text((x + 16, y + 12), title, font=f(SERIF_B, 24), fill=t["fg"])
    for i, ln in enumerate(lines):
        d.text((x + 16, y + 50 + i * 24), ln, font=f(MONO, 16), fill=t["muted"])


def arrow(d, a, b, label, t, dy=-24):
    d.line([a, b], fill=t["fg"], width=2)
    bx, by = b
    if a[0] < bx:
        d.polygon([(bx, by), (bx - 12, by - 6), (bx - 12, by + 6)], fill=t["fg"])
    elif a[0] > bx:
        d.polygon([(bx, by), (bx + 12, by - 6), (bx + 12, by + 6)], fill=t["fg"])
    elif a[1] < by:
        d.polygon([(bx, by), (bx - 6, by - 12), (bx + 6, by - 12)], fill=t["fg"])
    else:
        d.polygon([(bx, by), (bx - 6, by + 12), (bx + 6, by + 12)], fill=t["fg"])
    mx, my = (a[0] + b[0]) // 2, (a[1] + b[1]) // 2
    d.text((mx - len(label) * 4, my + dy), label, font=f(MONO, 15), fill=t["fg"])


def architecture(theme):
    t = THEMES[theme]
    w, h = 1400, 640
    im = Image.new("RGB", (w, h), t["bg"])
    d = ImageDraw.Draw(im)
    box(d, (40, 60, 340, 170), "Owner (admin key)", ["turns its address into an", "Altana smart account", "grants / revokes the session"], t)
    box(d, (530, 60, 340, 170), "Altana account + KeyStore", ["on chain: allowlist = pay token", "daily cap 0.02 USDT/USDC", "expiry 3 days; revoke = 1 tx"], t, accent=True)
    box(d, (1020, 60, 340, 170), "ERC-8004 registry", ["agent identity token", "points to agent.json", "(services, wallet, payTo)"], t)
    box(d, (530, 380, 340, 190), "capgate agent", ["holds only the session key", "lists a wallet's transfers", "buys one receipt per tx", "stops when the cap is hit"], t)
    box(d, (1020, 380, 340, 190), "Receipt service (x402)", ["GET /receipt/{txHash}", "0.001 per call", "settled by x402.celo.org", "or the seller's own key"], t)
    box(d, (40, 380, 340, 190), "Person who wants a statement", ["gives a wallet + month", "gets statement.csv", "and run.json with every", "settlement tx hash"], t)
    arrow(d, (380, 145), (530, 145), "grantSession", t)
    arrow(d, (700, 230), (700, 380), "", t)
    d.text((712, 290), "signs only inside", font=f(MONO, 15), fill=t["fg"])
    d.text((712, 312), "the policy", font=f(MONO, 15), fill=t["fg"])
    arrow(d, (870, 450), (1020, 450), "pays the 402", t)
    arrow(d, (1020, 520), (870, 520), "receipt JSON", t, dy=8)
    arrow(d, (380, 470), (530, 470), "wallet, month", t)
    arrow(d, (870, 145), (1020, 145), "register()", t)
    d.text((40, 600), "Every transaction the agent or owner sends carries the ERC-8021 attribution tag from ATTRIBUTION_CODE.",
           font=f(SERIF, 20), fill=t["muted"])
    im.save(os.path.join(OUT, f"architecture-{theme}.png"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for th in THEMES:
        banner(th)
        architecture(th)
    social()
    mark()
    print("figures written to docs/assets")
