"""Geometry helpers. Coordinates are decimetres, +Y up, +Z towards the viewer."""

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial.transform import Rotation

TAU = 2 * np.pi
scene = {}


def unit(v):
    return v / np.maximum(1e-12, np.linalg.norm(v, axis=-1, keepdims=True))


def rot(angles):
    return Rotation.from_euler("xyz", angles, degrees=True).as_matrix()


def frame(direction, hint):
    x = unit(np.array(direction))
    z = unit(np.cross(x, hint))
    return np.stack((x, np.cross(z, x), z), -1)


def spline(control, t):
    return CubicSpline(np.linspace(0, 1, len(control)), control, bc_type="natural")(t)


def rgb(value):
    if isinstance(value, str):
        return np.array(list(bytes.fromhex(value)), float) / 255.0
    return np.asarray(value)


def normals(v, f):
    tri = v[f]
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    total = np.zeros_like(v)
    for i in f.T:
        np.add.at(total, i, n)
    return unit(total)


def mesh(name, v, f, color, flip=False):
    v = v.reshape(-1, 3)
    if f.shape[1] == 4:
        f = f[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
    if flip:
        f = f[:, ::-1]
    c = np.broadcast_to(rgb(color).reshape(-1, 3), v.shape)
    scene.setdefault(name, []).append((v, f, c))


def grid(n, m, loop=False):
    i = np.arange(n * m, dtype=np.int32).reshape(n, m)
    a, b = i[:-1], np.roll(i, -1, axis=1)[:-1]
    f = np.stack([a, b, b + m, a + m], axis=-1)
    return (f if loop else f[:, :-1]).reshape(-1, 4)


def surface(name, v, color, flip=False, loop=False):
    mesh(name, v, grid(*v.shape[:2], loop), color, flip)


def sphere(name, pos, radii, color, orientation=None, n=18, m=32):
    if orientation is None:
        orientation = np.eye(3)
    u, t = np.meshgrid(np.arange(m) * TAU / m, np.linspace(-1.5707, 1.5707, n))
    v = np.stack([np.sin(u) * np.cos(t), np.sin(t), np.cos(u) * np.cos(t)], -1)
    surface(name, pos + (v * radii) @ orientation.T, color, loop=True)


def tube(name, path, width, color, m=7, hint=None, flat=1.0):
    path = np.asarray(path)
    tangent = unit(np.gradient(path, axis=0))
    if hint is None:
        hint = np.eye(3)[np.argmin(abs(tangent[0]))]
        axes = [np.array(hint)]
        for t in tangent:
            axes.append(unit(axes[-1] - t * np.dot(axes[-1], t)))
        hint = np.array(axes[1:])
    b = unit(np.cross(tangent, hint))
    a = np.cross(b, tangent)
    u = np.arange(m)[None, :, None] * TAU / m
    v = path[:, None] + np.asarray(width).reshape(-1, 1, 1) * (
        np.cos(u) * a[:, None] + np.sin(u) * b[:, None] * flat
    )
    surface(name, v, color, loop=True)


def combine(parts):
    v, f, c = zip(*parts)
    offsets = np.cumsum([0] + [len(p) for p in v])
    return np.vstack(v), np.vstack([p + i for p, i in zip(f, offsets)]), np.vstack(c)


def subdivide(v, f):
    """Catmull–Clark on closed quad meshes."""
    n, m = len(v), len(f)
    edges = np.stack((f, np.roll(f, -1, axis=1)), -1).reshape(-1, 2)
    keys, inv = np.unique(edges.min(1) * n + edges.max(1), return_inverse=True)
    inv = inv.reshape(-1)
    a, b = keys // n, keys % n
    centers = v[f].mean(1)
    points = v[a] + v[b]
    np.add.at(points, inv, np.repeat(centers, 4, axis=0))
    sums = np.zeros_like(v)
    np.add.at(sums, edges[:, 0], v[edges[:, 1]] + np.repeat(centers, 4, axis=0))
    count = np.maximum(1, np.bincount(edges[:, 0], minlength=n))[:, None]
    corners = v + (sums / count - 2 * v) / count
    q = inv.reshape(-1, 4) + n + m
    nf = np.stack([f, q, np.broadcast_to(np.arange(m)[:, None] + n, f.shape), np.roll(q, 1, axis=1)], -1)
    return np.vstack([corners, centers, points / 4]), nf.reshape(-1, 4)
