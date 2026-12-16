"""Blender (bpy) version of the merchandise generator, for higher-fidelity models.

Run headless (Blender 4.x/5.x):
    blender --background --python services/blender/build_merch.py -- --out theme/zuo-universe/assets/models

It builds the same three originals as zuo_services/procedural.py with bevels,
subdivision and proper materials, then exports GLB with no Draco compression
(the front end deliberately does not load a Draco decoder from a CDN).
Material naming rule: a pure-white base colour is recoloured on the website.
"""
import argparse
import math
import sys
from pathlib import Path

import bpy  # type: ignore[import-not-found]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgba, metallic, roughness, emission=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    return m


def bevel(obj, width=0.02, segments=3):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width, mod.segments = width, segments
    return obj


def trading_card(m):
    bpy.ops.mesh.primitive_cube_add(size=1)
    card = bpy.context.object
    card.name = "Card core"
    card.scale = (1.25, 1.75, 0.02)
    bevel(card, 0.015).data.materials.append(m["white"])
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.42, depth=0.06, location=(0, 0.42, 0), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.data.materials.append(m["accent"])


def duffel_bag(m):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.78, depth=2.4, rotation=(0, math.pi / 2, 0))
    body = bpy.context.object
    body.name = "Bag body"
    bevel(body, 0.35, 8).data.materials.append(m["white"])
    sub = body.modifiers.new("Subdivision", "SUBSURF")
    sub.levels = 2
    for z in (-0.28, 0.28):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.55, minor_radius=0.05, location=(0, 0.72, z), rotation=(0, 0, 0))
        bpy.context.object.data.materials.append(m["graphite"])
    for x in (-0.95, 0.95):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.8, minor_radius=0.035, location=(x, 0, 0), rotation=(0, math.pi / 2, 0))
        bpy.context.object.data.materials.append(m["chrome"])


def vinyl_record(m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -0.08))
    sleeve = bpy.context.object
    sleeve.scale = (1.55, 1.55, 0.03)
    bevel(sleeve, 0.01).data.materials.append(m["white"])
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.5, depth=0.03, location=(0.55, 0, 0), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.data.materials.append(m["graphite"])
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.5, depth=0.034, location=(0.55, 0, 0), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.data.materials.append(m["accent"])


MODELS = {"trading-card": trading_card, "duffel-bag": duffel_bag, "vinyl-record": vinyl_record}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    a.out.mkdir(parents=True, exist_ok=True)
    for key, build in MODELS.items():
        reset()
        mats = {
            "white": material("Body (recoloured on site)", (1, 1, 1, 1), 0.35, 0.42),
            "chrome": material("Chrome trim", (0.86, 0.88, 0.92, 1), 1.0, 0.16),
            "graphite": material("Graphite", (0.06, 0.065, 0.075, 1), 0.2, 0.55),
            "accent": material("Electric blue", (0.24, 0.55, 1.0, 1), 0.3, 0.3, (0.05, 0.16, 0.42)),
        }
        build(mats)
        bpy.ops.export_scene.gltf(filepath=str(a.out / f"{key}.glb"), export_format="GLB",
                                  export_apply=True, export_draco_mesh_compression_enable=False)
        print("exported", key)


if __name__ == "__main__":
    main()
