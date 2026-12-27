"""Rebuild the static sculpture. Only the finished GLB is needed by the site."""

import argparse
import json
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from scipy.sparse import csr_matrix

from drapery import drapery
from face import cast, mask, portrait
from hair import hair
from human import body
from mesh import TAU, combine, normals, scene, unit
from ornaments import jewelry
from stone import masonry
from wings import wing

root = Path(__file__).resolve().parents[1]
# Metalness and roughness. Other materials default to a matte finish.
materials = {
    "Gold": (0.83, 0.29),
    "Cuffs": (0.88, 0.23),
    "Silver": (0.91, 0.32),
    "Enamel": (0.0, 0.27),
    "Iris": (0.06, 0.24),
    "Hair": (0.14, 0.54),
    "Skin": (0, 0.69),
    "Stone": (0, 0.91),
    "Relief": (0, 0.87),
}
two_sided = {"Down", "Feathers", "Linen"}


def build():
    body()
    portrait()
    hair()
    drapery()
    jewelry()
    wing(-1)
    wing(1)
    mask(*cast())
    masonry(cast(holes=False))
    for name, parts in scene.items():
        v, f, c = combine(parts)
        # Drop covered or collapsed vertices before tracing.
        a, b, d = v[f].transpose(1, 0, 2)
        f = f[np.linalg.norm(np.cross(b - a, d - a), axis=1) > 1e-10]
        used, inverse = np.unique(f, return_inverse=True)
        f = inverse.reshape(-1, 3).astype("i4")
        v = v[used].astype("f4")
        yield name, v, f, c[used].clip(0, 1), normals(v, f).astype("f4")


def bake(parts, samples):
    scene = EmbreeScene()
    for _, v, f, _, _ in parts:
        TriangleMesh(scene, v, f)
    rng = np.random.default_rng(2054)
    for name, v, f, c, n in parts:
        print(name, len(v), len(f), flush=True)
        # Cosine weighted hemisphere, rotated independently at every vertex.
        b = unit(np.cross(n, np.where(abs(n[:, 1:2]) < 0.9, [0, 1, 0], [1, 0, 0]))).astype("f4")
        a = np.cross(b, n)
        origin = v + n * 0.005
        phase = rng.uniform(0, TAU, (len(v), 1)).astype("f4")
        occlusion = np.zeros(len(v), dtype="f4")
        for i in range(samples):
            s = (i + 0.5) / samples
            angle = phase + i * 2.39996323
            d = n * (1 - s) ** 0.5 + (a * np.sin(angle) + b * np.cos(angle)) * s**0.5
            distance = scene.run(origin, d, query="DISTANCE")
            occlusion += 1 / (1 + 1.3 * distance)
        occlusion /= max(1, samples)
        # Visibility of an area light above and to the left. Baked once so the
        # shadows remain soft even on a device without floating point shadow maps.
        visibility = np.zeros(len(v), dtype="f4")
        light_samples = max(1, samples // 2)
        light = unit(np.array([-0.52, 0.93, 0.86]))
        across = unit(np.cross(light, [0, 1, 0]))
        up = np.cross(light, across)
        for i in range(light_samples):
            angle = 2.39996323 * i
            d = (
                light
                + (across * np.cos(angle) + up * np.sin(angle))
                * 0.51
                * ((i + 0.5) / light_samples) ** 0.5
            )
            rays = np.tile(d.astype("f4"), (len(v), 1))
            visibility += scene.run(origin, rays, query="OCCLUDED") == -1
        visibility /= light_samples
        # Diffuse the residual noise over the surface without crossing air gaps.
        i, j = f.ravel(), np.roll(f, 1, axis=1).ravel()
        weights = 1 / (0.021 + np.linalg.norm(v[i] - v[j], axis=1))
        adj = csr_matrix((weights, (i, j)), shape=(len(v), len(v)))
        adj += adj.T
        total = np.maximum(0.0001, adj @ np.ones(len(v)))
        for _ in range(3):
            occlusion = occlusion * 0.36 + 0.64 * (adj @ occlusion) / total
            visibility = visibility * 0.30 + 0.70 * (adj @ visibility) / total
        factor = {
            "Gold": 0.48,
            "Cuffs": 0.65,
            "Hair": 0.86,
            "Skin": 1.15,
            "Iris": 0.54,
            "Enamel": 0.77,
            "Silver": 0.84,
            "Glint": 0,
            "Linen": 1.46,
            "Stone": 1.53,
            "Feathers": 1.59,
        }.get(name, 1.3)
        ambient = np.maximum(0.1, 1 - factor * occlusion * 0.72) ** 1.55
        # The lower courses meet a matte ground plane.
        ambient *= 1 - 0.38 * np.exp(-np.maximum(0, v[:, 1]) / 0.14)
        linear = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
        yield name, v, f, linear * ambient[:, None], n, ambient, visibility


def write_glb(baked, path):
    doc = {
        "asset": {"version": "2.0", "generator": "Pensive Angel"},
        "scenes": [{"nodes": []}],
        "scene": 0,
        "nodes": [],
        "meshes": [],
        "materials": [],
        "accessors": [],
        "bufferViews": [],
    }
    data = bytearray()

    def accessor(values, kind, fmt=5126, position=False):
        values = np.ascontiguousarray(values, dtype="f4" if fmt == 5126 else "u4")
        view = {"buffer": 0, "byteOffset": len(data), "byteLength": values.nbytes}
        data.extend(values.tobytes())
        record = {
            "bufferView": len(doc["bufferViews"]),
            "count": len(values),
            "type": kind,
            "componentType": fmt,
        }
        if position:
            record.update(min=values.min(0).tolist(), max=values.max(0).tolist())
        doc["bufferViews"].append(view)
        doc["accessors"].append(record)
        return len(doc["accessors"]) - 1

    for i, (name, v, f, c, n, ambient, visibility) in enumerate(baked):
        metal, rough = materials.get(name, (0, 0.78))
        doc["materials"].append(
            {
                "name": name,
                "doubleSided": name in two_sided,
                "pbrMetallicRoughness": {"metallicFactor": metal, "roughnessFactor": rough},
            }
        )
        # AO in the first UV channel allows the alternate finishes to retain detail.
        attributes = {
            "POSITION": accessor(v * 0.1, "VEC3", position=True),
            "NORMAL": accessor(n, "VEC3"),
            "COLOR_0": accessor(c, "VEC3"),
            "TEXCOORD_0": accessor(np.column_stack([ambient, visibility]), "VEC2"),
        }
        primitive = {
            "attributes": attributes,
            "indices": accessor(f.ravel(), "SCALAR", 5125),
            "material": i,
        }
        doc["meshes"].append({"name": name, "primitives": [primitive]})
        doc["nodes"].append({"name": name, "mesh": i})
        doc["scenes"][0]["nodes"].append(i)
    doc["buffers"] = [{"byteLength": len(data)}]
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    with path.open("wb") as out:
        out.write(
            struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(data), len(header), b"JSON")
        )
        out.write(header)
        out.write(struct.pack("<I4s", len(data), b"BIN\0"))
        out.write(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--export", type=Path, help="also keep an uncompressed GLB at this path")
    parser.add_argument("--samples", type=int, default=72)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(dir=root / "model") as work:
        path = args.export or Path(work) / "sculpt.glb"
        write_glb(bake(list(build()), args.samples), path)
        for file, options in [
            ("angel.glb", ["-vn", "10"]),
            ("motion.glb", ["-si", "0.11", "-se", "0.015", "-sp", "-slb", "-vn", "8"]),
        ]:
            subprocess.run(
                [
                    "gltfpack",
                    "-i",
                    path,
                    "-o",
                    root / "public" / file,
                    "-vp",
                    "16",
                    "-vt",
                    "16",
                    "-kv",
                    "-km",
                    "-kn",
                    "-cc",
                    "-ce",
                    "ext",
                    *options,
                ],
                check=True,
            )
