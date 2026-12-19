#pragma once
#include "geometry.h"
struct Moon : Geo {
    Depth height;
    Byte alb;
    static const int NW = 1560, NH = 2470;
    vector<V> lit;
    vector<V> where;
    void init(RTCDevice dev) {
        height.load("elev.bin", 5760, 2880);
        alb.load("rock.bin", 4096, 2048);
        verts.resize(NW * NH);
        lit.resize(NW * NH);
        where.resize(NW * NH);
        triangles.reserve((NW - 1) * (NH - 1) * 2);
        for (int j = 0; j < NH - 1; j++)
            for (int i = 0; i < NW - 1; i++) {
                int k = j * NW + i;
                triangles.emplace_back(k, k + NW, k + 1);
                triangles.emplace_back(k + 1, k + NW, k + NW + 1);
            }
#pragma omp parallel for schedule(dynamic, 10)
        for (int j = 0; j < NH; j++)
            for (int i = 0; i < NW; i++) {
                float u = 2.f * i / (NW - 1) - 1, v = j / (NH - 1.f);
                u = .104f * u + .37f * u * u * u;
                v = -.514f + .325f * v + .79f * v * v;
                V p = (Y * cosf(u) * cosf(v) + Z * cosf(u) * sinf(v) + X * sinf(u)).rz(.43f);
                float a = .228f + .382f * u, b = .390f + .69f * v;
                float h = height.get(a * 5759, b * 2879);
                float rock = fbm(u * 1000.f, v * 1000.f, 3, .6f);
                h = (h - 19300) * .000000178f + .000105f * rock;
                verts[j * NW + i] = p * (1 + h);
                where[j * NW + i] = V(a, b, rock);
            }
        ready(dev);
        V light = norm(V(-.819f, -.064f, .633f));
#pragma omp parallel for schedule(dynamic, 8)
        for (int j = 0; j < NH; j++)
            for (int i = 0; i < NW; i++) {
                int k = j * NW + i;
                V p = verts[k], coord = where[k];
                V N = norm(cross(verts[k + ((j + 1 < NH) ? NW : 0)] - verts[k - ((j > 0) ? NW : 0)],
                                 verts[k + (i + 1 < NW)] - verts[k - (i > 0)]));
                float albedo = alb.get(coord.x * 4095, coord.y * 2047) / 163.f;
                float direct = sat(dot(light, N)), inc = sat(dot(p, light));
                float cavity = sat(dot(N, p));
                if (direct > 0 && shadow(p + p * .000009, light, .516))
                    direct *= .011f;
                V amb = V(.009, .017, .040) * (.42f + .58f * cavity) * (1 - .53f * dot(N, light));
                V sun = V(1.f, .755f, .54f) * powf(direct, .80f) * (.56f + .105f * inc);
                lit[k] = (sun + amb) * (.78f + .38f * coord.z) * sq(albedo);
            }
    }
    bool cast(V ro, V rd, V &col, V &pos) {
        if (dot(ro, rd) > -.13f)
            return false;
        RTCRayHit rh;
        if (!hit(ro, rd, rh))
            return false;
        pos = ro + rd * rh.ray.tfar;
        col = interp(lit, rh.hit);
        V uv = interp(where, rh.hit);
        float h = height.get((uv.x * 6.1f + .13f) * 1580, (uv.y * 4.7f + .11f) * 1200);
        float m = fbm(uv.x * 5820, uv.y * 6400, 3, .59f);
        float hl = height.get((uv.x * 6.1f + .13f) * 1580 - 1, (uv.y * 4.7f + .11f) * 1200);
        col *= clamp(1 + .32f * m + (h - hl) * .000075f, .5f, 1.45f);
        float dist = rh.ray.tfar;
        col = col * (1 - sat(1.67f * dist) * .22f) + V(.010f, .020f, .044f) * sat(4.f * dist);
        return true;
    }
};
