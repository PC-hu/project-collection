"""Parametric surfaces for the miniature. +Y is the head, +Z the dorsal side."""

import numpy as np
from numpy import cos, pi, sin
from scipy.interpolate import CubicSpline
from scipy.spatial.transform import Rotation

TAU = 2 * pi
Z = np.array([0.0, 0.0, 1.0])
GOLD, LIGHT, BRONZE, ROSE = "edb456", "ffdb91", "b86c29", "d98952"
STEEL, INK, PETROL = "5b6472", "14192a", "184763"
BLUE, ICE, RUBY = "009ada", "81eeff", "bb1b22"
scene = {}
part = "Thorax"


def group(name):
    global part
    part = name


def unit(v):
    return v / np.maximum(1e-11, np.linalg.norm(v, axis=-1, keepdims=True))


def norm(v):
    return np.linalg.norm(v, axis=-1)


def turn(x=0.0, y=0.0, z=0.0):
    return Rotation.from_euler("xyz", [x, y, z]).as_matrix()


def basis(z, hint=(0, 1, 0)):
    z = unit(np.asarray(z))
    if abs(z @ hint) > 0.97:
        hint = [1, 0, 0]
    x = unit(np.cross(hint, z))
    return np.stack([x, np.cross(z, x), z], -1)


def frame(points):
    d = unit(np.gradient(points, axis=0))
    h = np.eye(3)[np.argmin(abs(d[0]))]
    axes = []
    for a in d:
        h = unit(h - a * np.dot(h, a))
        axes.append(h)
    return np.array(axes), np.cross(d, axes)


def rgb(c):
    if isinstance(c, str):
        return np.array(list(bytes.fromhex(c))) / 255
    return np.asarray(c)


def spline(points, n=40, end="natural"):
    p = np.asarray(points)
    u = np.r_[0, np.cumsum(norm(np.diff(p, axis=0)) ** 0.6)]
    return CubicSpline(u, p, bc_type=end)(np.linspace(0, u[-1], n))


def xyz(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), -1)


def mesh(material, pos, faces, color, flip=False):
    pos = pos.reshape(-1, 3)
    f = np.asarray(faces, dtype=np.int32)
    if f.shape[1] == 4:
        f = f[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
    c = np.broadcast_to(rgb(color).reshape(-1, 3), pos.shape)
    scene.setdefault((part, material), []).append((pos, f[:, ::-1] if flip else f, c))


def grid(n, m, wrap=False):
    a = np.arange(n * m, dtype=np.int32).reshape(n, m)[:-1]
    b = np.roll(a, -1, axis=1)
    f = np.stack((a, b, b + m, a + m), -1)
    return (f if wrap else f[:, :-1]).reshape(-1, 4)


def surface(material, v, color, flip=False, wrap=False):
    mesh(material, v, grid(*v.shape[:2], wrap), color, flip)


def tube(path, radius, color=GOLD, m=9, mat="Metal", flat=1.0, closed=False):
    p = np.asarray(path)
    if closed:
        d = unit(np.roll(p, -1, axis=0) - np.roll(p, 1, axis=0))
        axis = unit(np.sum(np.cross(p - p.mean(0), d), axis=0))
        a = unit(np.cross(d, axis))
        b = np.cross(d, a)
        p, a, b = [np.vstack((s, s[0])) for s in (p, a, b)]
    else:
        a, b = frame(p)
    t = TAU / m * np.arange(m)[None, :, None]
    v = p[:, None] + np.asarray(radius).reshape(-1, 1, 1) * (a[:, None] * cos(t) + b[:, None] * flat * sin(t))
    surface(mat, v, color, wrap=True)


def ellipsoid(p, r, color=GOLD, mat="Metal", m=24, n=13, rot=None):
    t = TAU / m * np.arange(m)
    a = np.linspace(-pi / 2, pi / 2, n)[:, None]
    v = xyz(cos(a) * cos(t), cos(a) * sin(t), sin(a)) * r
    if rot is not None:
        v = v @ rot.T
    surface(mat, v + p, color, wrap=True)


def beads(path, radius, color=GOLD, mat="Metal", m=8, n=5):
    p = np.asarray(path)
    t = TAU / m * np.arange(m)
    a = np.linspace(-pi / 2, pi / 2, n)[:, None]
    v = xyz(cos(a) * cos(t), cos(a) * sin(t), sin(a))
    v = p[:, None, None] + v * np.asarray(radius).reshape(-1, 1, 1, 1)
    f = grid(n, m, True)[None] + (n * m * np.arange(len(p)))[:, None, None]
    mesh(mat, v, f.reshape(-1, 4), color)


def lathe(p, profile, color=GOLD, m=48, rot=None, mat="Metal"):
    """A section passes counterclockwise round the axle, outside bottom to top."""
    r, h = np.array(profile).T[:, :, None]
    t = TAU / m * np.arange(m)
    v = xyz(r * cos(t), r * sin(t), h)
    surface(mat, (v if rot is None else v @ rot.T) + p, color, wrap=True)


def ring(p, r, w, color=GOLD, m=48, n=8, rot=None, mat="Metal"):
    a = np.linspace(0, TAU, n + 1)
    lathe(p, np.stack([r + w * cos(a), w * sin(a)], -1), color, m, rot, mat)


def disc(p, r, h, color, m=40, rot=None, mat="Metal"):
    e = min(r * 0.09, h * 0.26)
    lathe(
        p,
        [(0, -h / 2), (r - e, -h / 2), (r, e - h / 2), (r, h / 2 - e), (r - e, h / 2), (0, h / 2)],
        color,
        m,
        rot,
        mat,
    )


def combine(pieces):
    v, f, c = zip(*pieces)
    offsets = np.cumsum([0] + [len(p) for p in v])
    return np.vstack(v), np.vstack([p + i for p, i in zip(f, offsets)]), np.vstack(c)
