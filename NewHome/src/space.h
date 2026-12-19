#pragma once
#include "core.h"
constexpr float DENS = 1920.f;
constexpr int DW = 5200, DH = 3460, DX = 2960, DY = 2170;
constexpr int PS = 2400;
struct Space {
    Image stars, world;
    void read() {
        stars.load("sky.dat", DW, DH);
        world.load("world.dat", PS, PS);
    }
    V star(V q) { return stars.get(q.x * DENS + DX, DY - q.y * DENS); }
    V bg(V d, float t) {
        V q = d * (FP / d.z);
        q.z = 0;
        V rel = (q - HOME) / RADIUS;
        float r2 = len2(rel);
        if (r2 > 1.22f)
            return star(q);
        float r = sqrtf(r2);
        V n = rel;
        if (r < 1) {
            float f = (t - 3.5f) * .0095f * sqrtf(1 - r2) * sm(1.f, .85f, r);
            n.x -= f;
            n.y += .19f * f;
        }
        V pl = world.get((PS - 1) * (.5f + n.x * .45f), (PS - 1) * (.5f - n.y * .45f));
        if (r < .999f)
            return pl;
        return pl + star(q) * sm(1, 1.004, r);
    }
};
