# Garment cutouts

Product images are cut directly from the four founding design boards in
`assets/references/` (supplied by the owner). Nothing is redrawn or generated:
the artwork, typography, colours and placements are the boards' own pixels with
the grey board background removed.

    python3 detect.py   # board -> boxes.json (dark connected regions)
    python3 crop.py     # boxes -> crops/{exp}-{hoodie|pants|tee}-{front|back}.png
    python3 postprocess-004.py crops/004-hoodie-back.png
    python3 trim-hem.py crops/*.png   # drop board-label specks under hems

Then the crops are resized to max 800 px WebP into
`wordpress/themes/roh-heritage/assets/garments/`. Paths inside the scripts
point at the build session's scratch directory; adjust before re-running.

These are design-board renders, not photographs of produced garments. Products
stay "Draft — not for sale" until physical samples are approved.
