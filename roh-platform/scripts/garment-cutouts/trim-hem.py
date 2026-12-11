"""Drop specks below a garment's hem (board labels): clear rows after the last row that is >25% opaque."""
import sys
import numpy as np
from PIL import Image
for path in sys.argv[1:]:
    im = Image.open(path); a = np.array(im)
    rows = (a[..., 3] > 128).mean(axis=1)
    last = int(np.nonzero(rows > 0.25)[0].max())
    a[last + 6:, :, 3] = 0
    out = Image.fromarray(a); out = out.crop(out.getbbox()); out.save(path)
    print(path, im.size, '->', out.size)
