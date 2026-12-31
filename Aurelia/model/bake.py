"""Generate the four hinged wings and the body, bake contact shadows and pack for WebGL."""

import argparse
import json
import struct
import subprocess
import tempfile
from pathlib import Path

import geometry as g
import numpy as np
from body import body
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from jewelry import backing, forework, hindwork
from scipy.sparse import csr_matrix
from wings import Wing

root = Path(__file__).resolve().parents[1]
finishes = {
    "Metal": (0.84, 0.27),
    "Satin": (0.46, 0.42),
    "Scales": (0.42, 0.29),
    "Crystal": (0.28, 0.13),
    "Enamel": (0.49, 0.19),
    "Diamond": (0.32, 0.11),
}


def generate():
    for side in ["R", "L"]:
        for front in (True, False):
            group = ("Fore" if front else "Hind") + side
            g.group(group)
            wing = Wing(front)
            count = wing.build(84031 + (side == "L") + front * 100)
            (forework if front else hindwork)(wing)
            backing(wing)
            print(group, count, "scales", flush=True)
    g.group("Thorax")
    body()
    for (part, mat), pieces in g.scene.items():
        v, f, c = g.combine(pieces)
        if part in ["ForeL", "HindL"]:
            v[:, 0] *= -1
            f = f[:, ::-1]
        a, b, d = v[f].transpose(1, 0, 2)
        # Remove collapsed polar triangles before averaging area-weighted normals.
        t = np.cross(b - a, d - a)
        valid = g.norm(t) > 1e-10
        f, t = f[valid], t[valid]
        n = np.zeros_like(v)
        for i in f.T:
            np.add.at(n, i, t)
        used, ff = np.unique(f, return_inverse=True)
        yield (
            part,
            mat,
            v[used].astype("f4"),
            ff.reshape(-1, 3).astype("i4"),
            c[used],
            g.unit(n[used]).astype("f4"),
        )


def visibility(parts, samples):
    # Cosine hemisphere samples with a vertex-specific azimuth. Decay at a short
    # distance to keep the shadows valid when the four wings swing apart.
    scene = EmbreeScene()
    if samples:
        for _, _, p, f, _, _ in parts:
            TriangleMesh(scene, p, f)
    for part, mat, v, f, c, n in parts:
        if not samples:
            yield np.ones(len(v))
            continue
        print("Shadow rays", part, mat, len(v), flush=True)
        a = g.unit(np.cross(n, np.where(abs(n[:, 1:2]) < 0.9, [0, 1, 0], [1, 0, 0]))).astype("f4")
        b = np.cross(n, a)
        start = v + 0.0016 * n
        phase = np.random.default_rng(2087).uniform(0, g.TAU, (len(v), 1)).astype("f4")
        occ = np.zeros(len(v))
        for i in range(samples):
            r = (i + 0.5) / samples
            t = phase + i * 2.39996323
            rays = n * np.sqrt(1 - r) + (a * np.cos(t) + b * np.sin(t)) * np.sqrt(r)
            dist = scene.run(start, rays.astype("f4"), query="DISTANCE")
            occ += 1 / (1 + 5 * dist)
        i, j = f.ravel(), np.roll(f, 1, axis=1).ravel()
        adj = csr_matrix((1 / (0.006 + g.norm(v[i] - v[j])), (i, j)), shape=(len(v), len(v)))
        adj += adj.T
        scale = np.maximum(0.00001, adj @ np.ones(len(v)))
        for _ in range(2):
            occ = occ * 0.42 + 0.58 * (adj @ occ) / scale
        ao = np.clip((1 - occ / samples * 0.97), 0.1, 1) ** 1.72
        if mat == "Scales":
            # Sample the broad key through spokes and tiny ridges, over a
            # short range so the moving wings do not inherit distant shadows.
            shade = np.zeros(len(v))
            m = max(1, samples // 3)
            for i in range(m):
                angle = 2.39996323 * i
                light = [-0.59 + 0.39 * np.cos(angle), 0.71 + 0.29 * np.sin(angle), 0.98]
                rays = np.tile(g.unit(np.array(light)).astype("f4"), (len(v), 1))
                hit = scene.run(start, rays, query="DISTANCE")
                shade += 1 / (1 + 2 * hit)
            ao *= 1 - 0.58 * shade / m
        yield ao


def clean_for_packing(parts):
    """Omit triangles that would collapse when gltfpack snaps coordinates to 16 bits."""
    positions = [part[2] * 0.01 for part in parts]
    lo = np.min([p.min(0) for p in positions], axis=0)
    span = np.max(np.max([p.max(0) for p in positions], axis=0) - lo)
    result = []
    for (name, mat, v, f, c, n), p in zip(parts, positions):
        quantized = np.rint((p - lo) * (65535 / span)).astype(np.int64)
        a, b, d = quantized[f].transpose(1, 0, 2)
        keep = np.any(np.cross(b - a, d - a) != 0, axis=1)
        result.append((name, mat, v, f[keep], c, n))
    return result


def write_glb(parts, shadows, path):
    doc = {
        "asset": {"version": "2.0", "generator": "Aurelia | Mechanical Papilio"},
        "scene": 0,
        "scenes": [{"nodes": []}],
        "nodes": [],
        "meshes": [],
        "materials": [],
        "accessors": [],
        "bufferViews": [],
    }
    data = bytearray()

    def accessor(a, kind, bounds=False):
        a = np.ascontiguousarray(a, dtype="u4" if kind == "SCALAR" else "f4")
        view = {"buffer": 0, "byteOffset": len(data), "byteLength": a.nbytes}
        acc = {
            "bufferView": len(doc["bufferViews"]),
            "type": kind,
            "count": len(a),
            "componentType": 5125 if kind == "SCALAR" else 5126,
        }
        if bounds:
            acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        data.extend(a.tobytes())
        doc["bufferViews"].append(view)
        doc["accessors"].append(acc)
        return len(doc["accessors"]) - 1

    groups = {}
    for name, (metal, rough) in finishes.items():
        doc["materials"].append(
            {
                "name": name,
                "doubleSided": name == "Scales",
                "pbrMetallicRoughness": {"metallicFactor": metal, "roughnessFactor": rough},
            }
        )
    for (part, mat, v, f, c, n), ao in zip(parts, shadows):
        if part not in groups:
            idx = len(groups)
            doc["scenes"][0]["nodes"].append(idx)
            doc["nodes"].append({"name": part, "mesh": idx})
            groups[part] = []
            doc["meshes"].append({"name": part, "primitives": groups[part]})
        c = c.clip(0, 1)
        linear = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
        attrs = {
            "POSITION": accessor(v * 0.01, "VEC3", True),
            "NORMAL": accessor(n, "VEC3"),
            "COLOR_0": accessor(linear * ao[:, None], "VEC3"),
        }
        groups[part].append(
            {
                "attributes": attrs,
                "indices": accessor(f.flatten(), "SCALAR"),
                "material": list(finishes).index(mat),
            }
        )
    doc["buffers"] = [{"byteLength": len(data)}]
    info = json.dumps(doc, separators=(",", ":")).encode()
    info += b" " * (-len(info) % 4)
    with path.open("wb") as out:
        out.write(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(info) + len(data), len(info), b"JSON"))
        out.write(info)
        out.write(struct.pack("<I4s", len(data), b"BIN\0"))
        out.write(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=48)
    parser.add_argument("--raw", type=Path)
    args = parser.parse_args()
    parts = list(generate())
    with tempfile.TemporaryDirectory(dir=root / "model") as work:
        path = args.raw or Path(work) / "aurelia.glb"
        shadows = list(visibility(parts, args.samples))
        full = clean_for_packing(parts)
        print(sum(len(p[3]) for p in full), "triangles", flush=True)
        write_glb(full, shadows, path)
        subprocess.run(
            [
                "gltfpack",
                "-i",
                path,
                "-o",
                root / "public/aurelia.glb",
                "-vp",
                "16",
                "-vn",
                "10",
                "-kn",
                "-km",
                "-cc",
                "-ce",
                "ext",
            ],
            check=True,
        )

        # On software WebGL, use a light, continuous wing surface while
        # dragging. Retain the complete asset for close inspection.
        reduced, ambient = [], []
        for obj, shadow in zip(parts, shadows):
            group, mat, v, f, c, n = obj
            if mat == "Scales":
                continue
            if mat == "Satin":
                c = c * np.where(n[:, 2:3] > 0, 1.72, 1.04)
                shadow = np.maximum(shadow, 0.75)
            reduced.append((group, mat, v, f, c, n))
            ambient.append(shadow)
        low = Path(work) / "movement.glb"
        write_glb(reduced, ambient, low)
        subprocess.run(
            [
                "gltfpack",
                "-i",
                low,
                "-o",
                root / "public/motion.glb",
                "-si",
                "0.083",
                "-se",
                "0.015",
                "-sp",
                "-vp",
                "15",
                "-vn",
                "8",
                "-kn",
                "-km",
                "-cc",
                "-ce",
                "ext",
            ],
            check=True,
        )
