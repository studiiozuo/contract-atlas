#!/usr/bin/env python3
"""Build the BATHTUB CEOs vector logo (circuit-bubble bathtub) from simple
geometry, so the 2D SVGs, header symbol and 3D extrusion share exact paths.
Outputs brand/logo/*.svg and prints path data. Requires shapely."""
import json
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
W = 2.5  # circuit trace width

def d_of(geom, prec=2):
    """Polygon/MultiPolygon -> SVG path data (holes included)."""
    polys = getattr(geom, "geoms", [geom]); out = []
    def ring(r):
        pts = list(r.coords)[:-1]
        return "M" + " L".join(f"{x:.{prec}f} {y:.{prec}f}" for x, y in pts) + "Z"
    for p in polys:
        out.append(ring(p.exterior)); out += [ring(i) for i in p.interiors]
    return "".join(out)

# Tub: rounded "pill bowl" ring + two splayed feet
def bowl(x0, x1, ytop, ybot, r_top, sag):
    pts = []
    import math
    # top edge with rounded corners
    for i in range(0, 91, 10):
        a = math.radians(180 + i); pts.append((x0 + r_top + r_top * math.cos(a), ytop + r_top + r_top * math.sin(a)))
    for i in range(0, 91, 10):
        a = math.radians(270 + i); pts.append((x1 - r_top + r_top * math.cos(a), ytop + r_top + r_top * math.sin(a)))
    # sagging bottom: half-ellipse-ish curve
    cx = (x0 + x1) / 2; rx = (x1 - x0) / 2; ry = ybot - (ytop + r_top)
    for i in range(0, 181, 6):
        a = math.radians(i); x = cx + rx * math.cos(a); y = ytop + r_top + ry * (math.sin(a) ** 0.55)
        pts.append((x, y))
    return Polygon(pts).buffer(0)
tub_outer = bowl(0.8, 63.2, 33.6, 54.8, 4.6, 0)
tub_inner = bowl(5.9, 58.1, 37.9, 50.6, 2.6, 0)
tub = tub_outer.difference(tub_inner)
feet = unary_union([LineString([(15.2, 53.5), (12.9, 59.3)]).buffer(1.55, cap_style=1),
                    LineString([(48.8, 53.5), (51.1, 59.3)]).buffer(1.55, cap_style=1)]).difference(tub_inner)
tub_all = unary_union([tub, feet.difference(Polygon([(0, 0), (64, 0), (64, 52), (0, 52)]))])

# Circuit traces (rounded corners) + nodes and floating bubbles
def trace(pts):
    return LineString(pts).buffer(W / 2, cap_style=2, join_style=1)
t1 = trace([(22.1, 34.4), (22.1, 30.4), (28.6, 30.4), (28.6, 21.1), (39.1, 21.1), (39.1, 10.5)])
t2 = trace([(38.4, 34.4), (38.4, 27.2), (44.6, 27.2)])
nodes = unary_union([Point(39.1, 8.0).buffer(5.1), Point(46.2, 24.2).buffer(2.8)])
circuit = unary_union([t1, t2, nodes]).difference(tub_outer)
bubbles = unary_union([Point(*c).buffer(r) for c, r in [((27.4, 13.4), 2.2), ((19.7, 21.4), 3.8), ((12.2, 27.5), 1.75), ((50.0, 15.3), 3.0), ((53.3, 27.4), 2.2)]])

P = {"tub": d_of(tub_all), "circuit": d_of(circuit), "bubbles": d_of(bubbles)}
INK, POP = "#1D1338", "#6C4DFF"
icon = f'<path fill="{INK}" fill-rule="evenodd" d="{P["tub"]}"/><path fill="{POP}" d="{P["circuit"]}"/><path fill="{POP}" d="{P["bubbles"]}"/>'
out = ROOT / "brand/logo"; out.mkdir(parents=True, exist_ok=True)
(out / "mark.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{icon}</svg>')
(out / "mark-white.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g fill="#fff"><path fill-rule="evenodd" d="{P["tub"]}"/><path d="{P["circuit"]}"/><path d="{P["bubbles"]}"/></g></svg>')
(out / "lockup.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 64">{icon}<text x="74" y="45" font-family="Bricolage Grotesque, Space Grotesk, sans-serif" font-weight="800" font-size="31" letter-spacing="-0.8" fill="{INK}">BATHTUB <tspan fill="{POP}">CEOs</tspan></text></svg>')
(out / "paths.json").write_text(json.dumps(P))
print("ok", {k: len(v) for k, v in P.items()})
