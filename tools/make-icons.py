"""Generate the Android icon and splash PNGs for "Pasti e spesa" from the basket artwork.

Source: ../assets/icon-basket-1024.png, the clay basket on its cream tile, cut out with
transparent corners.
- Launcher icons (adaptive foreground, icon.png): the tile's edge is faded out, so its cream
  fills the whole launcher shape. TILE_CREAM must match android.adaptiveIcon.backgroundColor
  in app.json.
- Splash: the whole tile with a soft warm drop shadow on the oat splash background (#f5f1e8).
- Monochrome (Android themed icons): the basket silhouette, with the face as holes.
Outputs go to ../assets. Usage: python tools/make-icons.py
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter
import numpy as np

ASSETS = Path(__file__).resolve().parent.parent / "assets"
SIZE = 1024
OAT = (245, 241, 232)
TILE_CREAM = (251, 236, 214)  # #fbecd6, the tile's cream just inside its bevel
SHADOW = (120, 96, 60)  # warm brown, like the shadow under the tile in the artwork


def tile_src():
    return Image.open(ASSETS / "icon-basket-1024.png").convert("RGBA")


def placed(tile, height, cy=SIZE // 2, shadow=True):
    """Tile scaled to `height` px, centered on a transparent SIZE canvas, with a drop shadow."""
    t = tile.resize((round(tile.width * height / tile.height), height), Image.LANCZOS)
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    x, y = (SIZE - t.width) // 2, cy - t.height // 2
    if shadow:
        a = Image.new("L", (SIZE, SIZE), 0)
        a.paste(t.getchannel("A"), (x, y + round(height * 0.035)))
        a = a.filter(ImageFilter.GaussianBlur(height * 0.03)).point(lambda v: int(v * 0.38))
        sh = Image.new("RGBA", (SIZE, SIZE), SHADOW + (255,))
        sh.putalpha(a)
        layer.alpha_composite(sh)
    layer.alpha_composite(t, (x, y))
    return layer


def basket_silhouette(tile):
    """Alpha mask of the basket and vegetables (not the cream tile), face cut out as holes."""
    a = np.asarray(tile).astype(float)
    rgb, inside = a[..., :3], a[..., 3] > 250
    cream = np.median(rgb[inside & (rgb.sum(2) > 690)], axis=0)
    dist = np.abs(rgb - cream).sum(2)
    basket = (dist > 120) & inside
    # eyes, brows, mouth: dark brown, only in the face area (the leaves have dark shadows too)
    h, w = basket.shape
    face_box = np.zeros_like(basket)
    face_box[int(h * 0.5):int(h * 0.82), int(w * 0.27):int(w * 0.73)] = True
    face = (rgb.sum(2) < 230) & basket & face_box
    m = Image.fromarray((basket & ~face).astype(np.uint8) * 255)
    # close small gaps, drop specks, soften the edge
    m = m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    return m.filter(ImageFilter.GaussianBlur(1.5))


def faded(tile):
    """The tile with its bevel faded out, so it blends into TILE_CREAM. The basket stays whole."""
    pad = 100  # margin, so the filters also erode the edges that touch the canvas
    t = Image.new("RGBA", (tile.width + 2 * pad, tile.height + 2 * pad), (0, 0, 0, 0))
    t.paste(tile, (pad, pad))
    a = t.getchannel("A")
    soft = a.filter(ImageFilter.MinFilter(111)).filter(ImageFilter.GaussianBlur(18))
    keep = basket_silhouette(t).filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.GaussianBlur(10))
    t.putalpha(ImageChops.multiply(ImageChops.lighter(soft, keep), a))
    return t, t.height / tile.height


def main():
    tile = tile_src()
    fade, k = faded(tile)
    # legacy icon: full-bleed tile cream, basket a bit larger
    icon = Image.new("RGBA", (SIZE, SIZE), TILE_CREAM + (255,))
    icon.alpha_composite(placed(fade, round(720 * k), shadow=False))
    icon = icon.convert("RGB")
    icon.save(ASSETS / "icon.png")
    icon.resize((48, 48), Image.LANCZOS).save(ASSETS / "favicon.png")
    # adaptive foreground: basket inside the central 66% safe zone
    placed(fade, round(560 * k), shadow=False).save(ASSETS / "android-icon-foreground.png")
    # monochrome: basket silhouette at the foreground's scale
    mono = Image.new("RGBA", tile.size, (255, 255, 255, 255))
    mono.putalpha(basket_silhouette(tile))
    placed(mono, 560, shadow=False).save(ASSETS / "android-icon-monochrome.png")
    # splash: the whole tile, as in the artwork
    placed(tile, 700).save(ASSETS / "splash-icon.png")


if __name__ == "__main__":
    main()
