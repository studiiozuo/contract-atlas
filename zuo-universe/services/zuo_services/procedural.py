"""Procedural merchandise models written as binary glTF (GLB) in pure Python.

No Blender or third-party geometry library is required, so the theme can ship
reproducible placeholder models that are 100% original. The front end recolours
any material whose base colour is pure white with the item's colour, so body
parts use white and trim parts use fixed colours.

    python -m zuo_services.procedural --out ../theme/zuo-universe/assets/models
"""
from __future__ import annotations

import argparse
import json
import math
import struct
from dataclasses import dataclass, field
from pathlib import Path

Vec3 = tuple[float, float, float]


@dataclass
class Mesh:
    name: str
    material: int
    positions: list[Vec3] = field(default_factory=list)
    normals: list[Vec3] = field(default_factory=list)
    indices: list[int] = field(default_factory=list)

    def add(self, other: "Mesh") -> None:
        off = len(self.positions)
        self.positions += other.positions
        self.normals += other.normals
        self.indices += [i + off for i in other.indices]


@dataclass
class Material:
    name: str
    color: tuple[float, float, float, float]
    metallic: float
    roughness: float
    emissive: tuple[float, float, float] = (0.0, 0.0, 0.0)


# --------------------------------------------------------------------------- #
# Geometry primitives
# --------------------------------------------------------------------------- #

def _norm(v: Vec3) -> Vec3:
    length = math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2) or 1.0
    return (v[0] / length, v[1] / length, v[2] / length)


def box(name: str, material: int, w: float, h: float, d: float, center: Vec3 = (0, 0, 0)) -> Mesh:
    """Axis-aligned box with flat normals (24 vertices)."""
    m = Mesh(name, material)
    cx, cy, cz = center
    hx, hy, hz = w / 2, h / 2, d / 2
    faces = [
        ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
        ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
        ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
        ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
        ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
    ]
    for n, quad in faces:
        base = len(m.positions)
        for p in quad:
            m.positions.append((p[0] + cx, p[1] + cy, p[2] + cz))
            m.normals.append(n)
        m.indices += [base, base + 1, base + 2, base, base + 2, base + 3]
    return m


def cylinder(name: str, material: int, r_top: float, r_bottom: float, h: float, seg: int = 48,
             center: Vec3 = (0, 0, 0), axis: str = "y", caps: bool = True, r_inner: float = 0.0) -> Mesh:
    """Cylinder / frustum / annulus along an axis. ``r_inner`` > 0 makes a ring (washer)."""
    m = Mesh(name, material)
    hh = h / 2
    slope = (r_bottom - r_top) / h if h else 0.0

    def emit(p: Vec3, n: Vec3) -> None:
        x, y, z = p
        nx, ny, nz = n
        if axis == "x":
            x, y, z, nx, ny, nz = y, -x, z, ny, -nx, nz
        elif axis == "z":
            x, y, z, nx, ny, nz = x, -z, y, nx, -nz, ny
        m.positions.append((x + center[0], y + center[1], z + center[2]))
        m.normals.append((nx, ny, nz))

    # side
    for ring_r, sign in ((r_top, 1.0), (r_bottom, -1.0)):
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            c, s = math.cos(a), math.sin(a)
            emit((ring_r * c, sign * hh, ring_r * s), _norm((c, slope, s)))
    for i in range(seg):
        a, b = i, i + seg + 1
        m.indices += [a, b, a + 1, a + 1, b, b + 1]
    if r_inner > 0:  # inner wall
        base = len(m.positions)
        for sign in (1.0, -1.0):
            for i in range(seg + 1):
                a = 2 * math.pi * i / seg
                c, s = math.cos(a), math.sin(a)
                emit((r_inner * c, sign * hh, r_inner * s), (-c, 0.0, -s))
        for i in range(seg):
            a, b = base + i, base + i + seg + 1
            m.indices += [a, a + 1, b, a + 1, b + 1, b]
    if caps:
        for sign, r in ((1.0, r_top), (-1.0, r_bottom)):
            base = len(m.positions)
            n = (0.0, sign, 0.0)
            for i in range(seg + 1):
                a = 2 * math.pi * i / seg
                c, s = math.cos(a), math.sin(a)
                emit((r * c, sign * hh, r * s), n)
                emit((r_inner * c, sign * hh, r_inner * s), n)
            for i in range(seg):
                o, i0, o1, i1 = base + 2 * i, base + 2 * i + 1, base + 2 * i + 2, base + 2 * i + 3
                if sign > 0:
                    m.indices += [o, i0, o1, o1, i0, i1]
                else:
                    m.indices += [o, o1, i0, o1, i1, i0]
    return m


def torus(name: str, material: int, R: float, r: float, seg: int = 48, tube: int = 16,
          center: Vec3 = (0, 0, 0), arc: float = 2 * math.pi, plane: str = "xy") -> Mesh:
    """Torus (or partial arc) in the given plane."""
    m = Mesh(name, material)
    for i in range(seg + 1):
        u = arc * i / seg
        cu, su = math.cos(u), math.sin(u)
        for j in range(tube + 1):
            v = 2 * math.pi * j / tube
            cv, sv = math.cos(v), math.sin(v)
            x, y, z = (R + r * cv) * cu, (R + r * cv) * su, r * sv
            nx, ny, nz = cv * cu, cv * su, sv
            if plane == "xz":
                y, z, ny, nz = z, y, nz, ny
            elif plane == "yz":
                x, z, nx, nz = z, x, nz, nx
            m.positions.append((x + center[0], y + center[1], z + center[2]))
            m.normals.append((nx, ny, nz))
    for i in range(seg):
        for j in range(tube):
            a = i * (tube + 1) + j
            b = (i + 1) * (tube + 1) + j
            m.indices += [a, b, a + 1, a + 1, b, b + 1]
    return m


def capsule_x(name: str, material: int, length: float, radius: float, seg: int = 40, rings: int = 12,
              flatten: float = 1.0) -> Mesh:
    """Capsule along X (duffel body). ``flatten`` < 1 squashes the bottom (Y)."""
    m = Mesh(name, material)
    half = length / 2
    # profile along x: hemisphere - cylinder - hemisphere
    profile: list[tuple[float, float, float]] = []  # (x, radius, normal x component)
    for k in range(rings + 1):
        t = -math.pi / 2 + (math.pi / 2) * k / rings
        profile.append((-half + radius * math.sin(t), radius * math.cos(t), math.sin(t)))
    for k in range(rings + 1):
        t = (math.pi / 2) * k / rings
        profile.append((half + radius * math.sin(t), radius * math.cos(t), math.sin(t)))
    for x, pr, nxc in profile:
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            c, s = math.cos(a), math.sin(a)
            y = pr * c
            if y < 0:
                y *= flatten
            m.positions.append((x, y, pr * s))
            ring = math.sqrt(max(0.0, 1 - nxc * nxc))
            m.normals.append(_norm((nxc, ring * c, ring * s)))
    stride = seg + 1
    for k in range(len(profile) - 1):
        for i in range(seg):
            a = k * stride + i
            b = (k + 1) * stride + i
            m.indices += [a, a + 1, b, a + 1, b + 1, b]
    return m


# --------------------------------------------------------------------------- #
# Models
# --------------------------------------------------------------------------- #

WHITE = Material("Body (recoloured on site)", (1, 1, 1, 1), 0.35, 0.42)
CHROME = Material("Chrome trim", (0.86, 0.88, 0.92, 1), 1.0, 0.16)
GRAPHITE = Material("Graphite", (0.06, 0.065, 0.075, 1), 0.2, 0.55)
ACCENT = Material("Electric blue", (0.24, 0.55, 1.0, 1), 0.3, 0.3, (0.05, 0.16, 0.42))


def trading_card() -> tuple[list[Material], list[Mesh]]:
    mats = [WHITE, CHROME, ACCENT]
    w, h, t = 2.5, 3.5, 0.04
    meshes = [box("Card core", 0, w, h, t)]
    frame = Mesh("Foil frame", 1)
    b = 0.09
    for cx, cy, fw, fh in ((0, h / 2 - b / 2, w, b), (0, -h / 2 + b / 2, w, b), (w / 2 - b / 2, 0, b, h), (-w / 2 + b / 2, 0, b, h)):
        frame.add(box("", 1, fw, fh, t + 0.012, (cx, cy, 0)))
    meshes.append(frame)
    plate = Mesh("Name plate", 2)
    plate.add(box("", 2, w * 0.72, 0.32, t + 0.02, (0, -h * 0.34, 0)))
    plate.add(cylinder("", 2, 0.42, 0.42, t + 0.02, 6, (0, h * 0.12, 0), axis="z"))
    meshes.append(plate)
    return mats, meshes


def duffel_bag() -> tuple[list[Material], list[Mesh]]:
    mats = [WHITE, CHROME, GRAPHITE]
    body = capsule_x("Bag body", 0, 2.4, 0.78, flatten=0.82)
    trim = Mesh("Hardware", 1)
    for x in (-1.0, 1.0):
        trim.add(torus("", 1, 0.8, 0.035, 56, 10, (x * 0.95, 0, 0), plane="yz"))
    trim.add(box("", 1, 2.6, 0.05, 0.05, (0, 0.79, 0)))  # zip
    straps = Mesh("Handles", 2)
    for z in (-0.28, 0.28):
        straps.add(torus("", 2, 0.55, 0.05, 32, 10, (0, 0.72, z), arc=math.pi, plane="xy"))
    straps.add(box("", 2, 0.5, 0.06, 0.5, (0, -0.62, 0)))  # base pad
    return mats, [body, trim, straps]


def vinyl_record() -> tuple[list[Material], list[Mesh]]:
    mats = [WHITE, GRAPHITE, CHROME, ACCENT]
    sleeve = box("Sleeve", 0, 3.1, 3.1, 0.06, (0, 0, -0.08))
    disc = cylinder("Record", 1, 1.5, 1.5, 0.03, 96, (0.55, 0, 0.0), axis="z", r_inner=0.04)
    grooves = Mesh("Grooves", 2)
    for k in range(6):
        r = 0.7 + k * 0.13
        grooves.add(torus("", 2, r, 0.004, 96, 4, (0.55, 0, 0.017)))
    label = cylinder("Label", 3, 0.5, 0.5, 0.034, 64, (0.55, 0, 0.0), axis="z", r_inner=0.04)
    return mats, [sleeve, disc, grooves, label]


MODELS = {
    "trading-card": trading_card,
    "duffel-bag": duffel_bag,
    "vinyl-record": vinyl_record,
}


# --------------------------------------------------------------------------- #
# GLB writer
# --------------------------------------------------------------------------- #

def _pad(b: bytes, fill: bytes = b"\x00") -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


def build_glb(name: str, materials: list[Material], meshes: list[Mesh]) -> bytes:
    buf = bytearray()
    views: list[dict] = []
    accessors: list[dict] = []
    gl_meshes: list[dict] = []
    nodes: list[dict] = []

    def add_view(data: bytes, target: int) -> int:
        nonlocal buf
        while len(buf) % 4:
            buf.append(0)
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(data), "target": target})
        buf += data
        return len(views) - 1

    for mesh in meshes:
        if not mesh.indices:
            continue
        pos = b"".join(struct.pack("<3f", *p) for p in mesh.positions)
        nrm = b"".join(struct.pack("<3f", *_norm(n)) for n in mesh.normals)
        big = len(mesh.positions) > 65535
        idx = b"".join(struct.pack("<I" if big else "<H", i) for i in mesh.indices)
        xs, ys, zs = zip(*mesh.positions)
        p_acc = len(accessors)
        accessors.append({"bufferView": add_view(pos, 34962), "componentType": 5126, "count": len(mesh.positions),
                          "type": "VEC3", "min": [min(xs), min(ys), min(zs)], "max": [max(xs), max(ys), max(zs)]})
        accessors.append({"bufferView": add_view(nrm, 34962), "componentType": 5126, "count": len(mesh.normals), "type": "VEC3"})
        accessors.append({"bufferView": add_view(idx, 34963), "componentType": 5125 if big else 5123,
                          "count": len(mesh.indices), "type": "SCALAR"})
        gl_meshes.append({"name": mesh.name, "primitives": [{
            "attributes": {"POSITION": p_acc, "NORMAL": p_acc + 1}, "indices": p_acc + 2, "material": mesh.material}]})
        nodes.append({"name": mesh.name, "mesh": len(gl_meshes) - 1})

    gltf = {
        "asset": {"version": "2.0", "generator": "zuo_services.procedural",
                  "copyright": "Original procedural geometry, generated for the Zuo Universe theme"},
        "scene": 0,
        "scenes": [{"name": name, "nodes": [len(nodes)]}],
        "nodes": nodes + [{"name": name, "children": list(range(len(nodes)))}],
        "meshes": gl_meshes,
        "materials": [{
            "name": m.name,
            "pbrMetallicRoughness": {"baseColorFactor": list(m.color), "metallicFactor": m.metallic, "roughnessFactor": m.roughness},
            **({"emissiveFactor": list(m.emissive)} if any(m.emissive) else {}),
        } for m in materials],
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(_pad(bytes(buf)))}],
    }
    json_chunk = _pad(json.dumps(gltf, separators=(",", ":")).encode(), b" ")
    bin_chunk = _pad(bytes(buf))
    total = 12 + 8 + len(json_chunk) + 8 + len(bin_chunk)
    out = struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<I4s", len(json_chunk), b"JSON") + json_chunk
    out += struct.pack("<I4s", len(bin_chunk), b"BIN\x00") + bin_chunk
    return out


def read_glb(data: bytes) -> dict:
    """Parse a GLB header + JSON chunk (used by tests and the validator)."""
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or length != len(data):
        raise ValueError("Not a glTF 2.0 binary")
    clen, ctype = struct.unpack_from("<I4s", data, 12)
    if ctype != b"JSON":
        raise ValueError("First chunk must be JSON")
    return json.loads(data[20:20 + clen])


def generate(out_dir: Path, names: list[str] | None = None) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    written = []
    for key in names or list(MODELS):
        mats, meshes = MODELS[key]()
        path = out_dir / f"{key}.glb"
        path.write_bytes(build_glb(key, mats, meshes))
        written.append(path)
    return written


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("models", nargs="*", help=f"subset of: {', '.join(MODELS)}")
    a = ap.parse_args(argv)
    unknown = set(a.models) - set(MODELS)
    if unknown:
        ap.error(f"unknown model(s): {', '.join(sorted(unknown))}")
    for p in generate(a.out, a.models or None):
        print(f"wrote {p} ({p.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
