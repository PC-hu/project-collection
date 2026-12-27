"""Pose an adult MakeHuman mesh with a per-bone dual quaternion skin."""

import json
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

from mesh import frame, mesh, rgb, rot, subdivide, unit

inputs = Path(__file__).parent / "inputs"
rig = json.loads((inputs / "default.mhskel").read_text())
weights = json.loads((inputs / "default_weights.mhw").read_text())["weights"]


def read_base():
    points, faces = [], []
    for line in (inputs / "base.obj").read_text().splitlines():
        if line.startswith("v "):
            points.append(line.split()[1:])
        elif line.startswith("g ") and line != "g body":
            break
        elif line.startswith("f "):
            faces.append([int(i.split("/")[0]) - 1 for i in line.split()[1:]])
    v = np.array(points, float)
    for name, amount in [
        ("caucasian-male-young", 0.66),
        ("asian-male-young", 0.34),
        ("universal-male-young-maxmuscle-averageweight", 0.85),
    ]:
        target = np.loadtxt(inputs / (name + ".target"))
        v[target[:, 0].astype(int)] += amount * target[:, 1:]
    return v, np.array(faces)


base, faces = read_base()
points = base[: faces.max() + 1]
bones = {
    name: np.array([base[rig["joints"][bone[k]]].mean(axis=0) for k in ("head", "tail")])
    for name, bone in rig["bones"].items()
}

world = {}
joints = {}


def place(name, origin, r):
    a, b = bones[name]
    world[name] = (r, origin - r @ a)
    joints[name] = np.array([origin, origin + r @ (b - a)])
    return joints[name][1]


def aim(name, origin, direction, old_hint, hint):
    a, b = bones[name]
    return place(name, origin, frame(direction, hint) @ frame(b - a, old_hint).T)


def transform(name, v):
    r, t = world[name]
    return np.array(v) @ r.T + t


def pose():
    # Forward lean comes from the lumbar and thoracic spine, with a small twist.
    root = np.array([0, 5.63, 0])
    at = root
    for k, pitch, yaw, roll in [
        ("spine05", 8, 0, 0),
        ("spine04", 12, 1, 1),
        ("spine03", 15, 4, 1),
        ("spine02", 21, 8, -1),
        ("spine01", 24, 10, -4),
        ("neck01", 30, 8, -4),
        ("neck02", 34, 6, -4),
        ("neck03", 30, 3, -5),
        ("head", 18, 2, -6),
    ]:
        at = place(k, at, rot([pitch, yaw, roll]))
    for side, s in ((".R", -1), (".L", 1)):
        right = s < 0
        hip = place("pelvis" + side, root, rot([8, 0, 0]))
        k = "upperleg01" + side
        vector = bones["lowerleg01" + side][0] - bones[k][0]
        thigh = np.array([-1.0, 1.99, 3.65] if right else [1.34, 0.46, 4.02])
        shin = np.array([0.48, -4.22, 0.21] if right else [-0.57, -4.19, 0.37])
        r = frame(thigh, -shin) @ frame(vector, [0, 0, 1]).T
        knee = place("upperleg02" + side, place(k, hip, r), r)
        k = "lowerleg01" + side
        vector = bones["foot" + side][0] - bones[k][0]
        r = frame(shin, thigh) @ frame(vector, [0, 0, 1]).T
        ankle = place("lowerleg02" + side, place(k, knee, r), r)
        place("foot" + side, ankle, rot([51 if right else 46, 7 * s, -4 * s]))
        a = transform("spine01", bones["clavicle" + side][0])
        r = rot([18, 22 if right else -4, -5])
        clav = place("clavicle" + side, a, r)
        shoulder = place("shoulder01" + side, clav, r)
        k = "upperarm01" + side
        vector = bones["lowerarm01" + side][0] - bones[k][0]
        old_arm = bones["wrist" + side][0] - bones["lowerarm01" + side][0]
        arm = np.array([-1.94, 8.04, 3.88] if right else [2.15, 7.38, 2.52]) - shoulder
        fore = np.array([2.18, -0.05, 1.36] if right else [-1.18, 0.59, 2.35])
        r = frame(arm, fore) @ frame(vector, old_arm).T
        elbow = place("upperarm02" + side, place(k, shoulder, r), r)
        wrist = elbow + unit(fore) * np.linalg.norm(old_arm)
        k = "wrist" + side
        middle = bones["finger3-1" + side][0] - bones[k][0]
        transverse = bones["finger2-1" + side][0] - bones["finger5-1" + side][0]
        palm = [0.35, -0.38, 0.88] if right else [-0.76, 0.48, 0.47]
        thumb = [0.9, 0.16, -0.27] if right else [-0.51, -0.36, -0.81]
        hand = frame(palm, thumb) @ frame(middle, transverse).T
        top = frame(fore, -arm) @ frame(old_arm, -vector).T
        bottom = frame(fore, thumb) @ frame(old_arm, transverse).T
        mid = place("lowerarm01" + side, elbow, top)
        place("lowerarm02" + side, mid, bottom)
        place(k, wrist, hand)
        for i in range(1, 5):
            world["metacarpal" + str(i) + side] = world[k]
        for i in range(1, 6):
            key = "finger" + str(i) + "-"
            at = transform(k, bones[key + "1" + side][0])
            for j in range(1, 4):
                seg = key + str(j) + side
                if i == 1:
                    if not right:
                        d = [[-0.7, -0.58, -0.24], [-0.84, -0.36, 0.23], [-0.85, 0.28, 0.36]][j - 1]
                        at = aim(seg, at, d, middle, hand @ middle)
                        continue
                    at = place(seg, at, hand)
                    continue
                if right:
                    d = [
                        [0.8, -0.32, 0.62],
                        [0.44, -0.64, 0.6],
                        [0.31, -0.72, 0.56],
                        [0.19, -0.8, 0.46],
                    ][i - 2]
                    d = np.array(d) + np.array([-0.11, -0.23, -0.27]) * (j - 1)
                else:
                    d = np.array([-0.84, -0.23, 0.46]) + np.array([-0.04, -0.68, -0.25]) * (j - 1)
                v = bones[seg][1] - bones[seg][0]
                r = frame(d, hand @ transverse) @ frame(v, transverse).T
                at = place(seg, at, r)
    for name in weights:
        if name not in world:
            side = name[-2:]
            parent = (
                "foot" + side
                if name.startswith("toe")
                else "spine01"
                if name.startswith("breast")
                else "head"
            )
            world[name] = world[parent]


def skin(points):
    # Blend rigid motions instead of matrices, retaining volume at bent joints.
    q = np.zeros((len(points), 8))
    reference = np.zeros((len(points), 4))
    for name, pairs in weights.items():
        r, t = world[name]
        quat = Rotation.from_matrix(r).as_quat()
        dual = np.r_[quat[3] * t + np.cross(t, quat[:3]), -t @ quat[:3]] * 0.5
        i, w = np.asarray(pairs).T
        valid = i < len(points)
        i, w = i[valid].astype(int), w[valid]
        w *= np.where(reference[i] @ quat < 0, -1, 1)
        q[i] += w[:, None] * np.r_[quat, dual]
        reference[i] = q[i, :4]
    q /= np.linalg.norm(q[:, :4], axis=1)[:, None]
    u, w, d, h = q[:, :3], q[:, 3:4], q[:, 4:7], q[:, 7:8]
    return points + 2 * (np.cross(u, np.cross(u, points) + w * points) + w * d - h * u + np.cross(u, d))


pose()


def sculpt(rest):
    x, y, z = rest.T
    v = rest.copy()
    # Open the eyelids, soften the brow, taper the chin.
    a = abs(x)
    eye = np.exp(-(((y - 7.79) / 0.132) ** 2) - ((a - 0.303) / 0.18) ** 4) * (z > 1.21)
    v[:, 1] += 0.36 * (y - 7.785) * eye
    v[:, 0] += 0.10 * (a - 0.30) * np.sign(x) * eye
    v[:, 0] *= 1 - 0.063 * np.exp(-(((y - 7.04) / 0.36) ** 2)) * (a < 0.65)
    v[:, 2] -= (
        0.044 * np.exp(-(((y - 7.95) / 0.116) ** 2)) * np.exp(-(((a - 0.28) / 0.32) ** 4)) * (z > 1.19)
    )
    v[:, 2] += 0.025 * np.exp(-(((y - 7.47) / 0.145) ** 2) - ((a - 0.41) / 0.21) ** 2) * (z > 1.23)
    v[:, 1] += 0.034 * np.exp(-(((y - 7.04) / 0.074) ** 2) - (a / 0.217) ** 4) * (z > 1.38)
    v[:, 1] -= 0.012 * np.exp(-(((y - 7.16) / 0.041) ** 2) - (a / 0.217) ** 4) * (z > 1.38)
    # Give greater fullness to calves, shoulders and forearms.
    for s in [-1, 1]:
        for start, end, scale in [
            ([1.47, -3.25, 0.23], [1.92, -7.5, 0.17], 0.15),
            ([1.10, 0.48, 0.06], [1.48, -3.3, 0.27], 0.085),
            ([1.76, 5.46, 0.1], [3.51, 3.5, 0.16], 0.18),
            ([3.44, 3.6, 0.17], [4.78, 2.32, 2.0], 0.19),
        ]:
            p, q = np.array([start, end]) * [s, 1, 1]
            t = (rest - p) @ (q - p) / np.sum((q - p) ** 2)
            offset = rest - p - t[:, None] * (q - p)
            w = np.exp(-(((t - 0.42) / 0.49) ** 4) - (np.linalg.norm(offset, axis=1) / 0.94) ** 6)
            v += offset * (w * scale)[:, None]
    return v


def pigment(rest):
    x, y, z = rest.T
    a = np.abs(x)
    color = np.tile(rgb("e9b28f"), (len(rest), 1))

    def tint(w, c):
        color[:] += w[:, None] * (rgb(c) - color)

    def stain(cx, cy, dx, dy):
        return np.exp(-(((a - cx) / dx) ** 2) - ((y - cy) / dy) ** 2)

    front = z > 1.15
    tint(0.44 * stain(0.43, 7.51, 0.21, 0.21) * front, "d47d68")
    tint(0.51 * stain(0.30, 7.8, 0.20, 0.13) * front, "965447")
    tint(0.38 * stain(0.04, 7.39, 0.19, 0.09) * front, "c07156")
    tint(0.37 * stain(0.76, 7.59, 0.14, 0.25), "c76653")
    tint(0.25 * stain(1.52, -3.23, 0.6, 0.49) * (z > 0.4), "b86c54")
    top = 7.191 - 0.045 * (a / 0.18) ** 2
    lip = ((y - top + 0.10) / 0.105) ** 2 + (a / 0.247) ** 2
    tint(np.clip((1.1 - lip) * 2.2, 0, 1) * (z > 1.38) * 0.90, "ab554e")
    tint(0.75 * stain(0.05, 7.095, 0.235, 0.028) * front, "5b2527")
    return color


def spline_leg(s, y):
    side = ".R" if s < 0 else ".L"
    start = joints["upperleg01" + side][0]
    end = joints["lowerleg01" + side][0]
    return start + ((0.88 - y) / 4.16)[:, None] * (end - start)


def body(level=2):
    rest = points
    p = skin(sculpt(rest))
    data, f = np.column_stack((p, rest)), faces
    for _ in range(level):
        data, f = subdivide(data, f)
    pos, rest = data[:, :3], data[:, 3:]
    for s in [-1, 1]:
        y = rest[:, 1]
        radius = np.clip((y + 1.98) * 0.43, 0, 0.29) * (y < 0) * (rest[:, 0] * s > 0)
        line = spline_leg(s, y)
        pos -= (pos - line) * radius[:, None]
    # The drapery replaces the covered part of the pelvis.
    center = rest[f].mean(1)
    keep = (center[:, 1] > 1.43) | (center[:, 1] < -1.15) | (np.abs(center[:, 0]) > 2.25)
    mesh("Skin", pos, f[keep], pigment(rest))
