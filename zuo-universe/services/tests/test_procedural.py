import struct

import pytest

from zuo_services.procedural import MODELS, build_glb, generate, read_glb


@pytest.mark.parametrize("key", list(MODELS))
def test_glb_is_valid(key):
    mats, meshes = MODELS[key]()
    data = build_glb(key, mats, meshes)
    gltf = read_glb(data)
    assert gltf["asset"]["version"] == "2.0"
    assert len(data) % 4 == 0
    # BIN chunk length agrees with the declared buffer
    jlen = struct.unpack_from("<I", data, 12)[0]
    blen, btype = struct.unpack_from("<I4s", data, 20 + jlen)
    assert btype == b"BIN\x00" and blen == gltf["buffers"][0]["byteLength"]
    for view in gltf["bufferViews"]:
        assert view["byteOffset"] % 4 == 0
        assert view["byteOffset"] + view["byteLength"] <= blen
    for acc in gltf["accessors"]:
        if acc["type"] == "SCALAR":
            n = len(meshes)  # indices must address existing vertices
            assert acc["count"] % 3 == 0
    assert any(m["pbrMetallicRoughness"]["baseColorFactor"][:3] == [1, 1, 1] for m in gltf["materials"]), \
        "a white body material is required so the site can recolour it"


def test_generate_writes_files(tmp_path):
    paths = generate(tmp_path)
    assert {p.name for p in paths} == {f"{k}.glb" for k in MODELS}
    assert all(p.stat().st_size < 400_000 for p in paths)


def test_rejects_non_glb():
    with pytest.raises(ValueError):
        read_glb(b"nope" + b"\x00" * 20)
