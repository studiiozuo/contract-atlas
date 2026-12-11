"""Mask the centre text-panel fragment off the 004 hoodie-back cutout (run after crop.py)."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
path = sys.argv[1]
im = Image.open(path); a = np.array(im)
m = Image.new('L', im.size, 255); d = ImageDraw.Draw(m)
d.polygon([(0, 0), (100, 0), (100, 150), (55, 205), (22, 280), (16, 330), (0, 330)], fill=0)
d.rectangle((0, 0, 13, im.height), fill=0)
a[..., 3] = np.minimum(a[..., 3], np.array(m.filter(ImageFilter.GaussianBlur(1.2))))
Image.fromarray(a).save(path)
