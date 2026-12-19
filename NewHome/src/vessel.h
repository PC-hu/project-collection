#pragma once
#include "model.h"
struct Path {
    float t;
    V center, eye, light, sun;
    Basis axes;
    Cam c;
    Path(float T) : t(T), c(T) {
        float x =
            .235f + .060f * (1 - exp(-t * 1.9f)) - .048f * sm(.95f, 3.24f, t) + .175f * sm(3.15f, 8.22f, t);
        float y =
            .58f - .068f * sm(-.21f, 1.59f, t) + .164f * sm(1.49f, 4.53f, t) - .091f * sm(4.37f, 7.58f, t);
        float D = 13.0f + 7.1f * t + .091f * t * t;
        V ray = norm(c.ray((x - .5f) * WIDTH, .5f - y));
        center = ray * D;
        float yaw = .729f - .242f * sm(-.05f, 3.3f, t) + .106f * sm(2.46f, 5.8f, t);
        float pitch = .517f - .055f * sm(0, 2.45f, t) - .195f * sm(2.11f, 4.8f, t) + .033f * sm(4.8f, 7, t);
        float bank =
            .018f + .128f * sm(-.65f, 1.06f, t) - .509f * sm(.88f, 3.73f, t) + .462f * sm(3.73f, 6.9f, t);
        Basis ref = look(ray, .08f);
        auto twist = [&](V p) { return ref.f(p.rz(bank).rx(-pitch).ry(yaw)); };
        axes = {twist(X), twist(Y), twist(Z)};
        eye = axes.inv(-center);
        light = axes.inv(norm(V(-.636f, .822f, .265f)));
        sun = axes.inv(norm(SUN + FP * Z));
    }
    V screen(V p) { return c.proj(center + axes.f(p)); }
};
struct Vessel : Model {
    V shade(Path &p, V rd, float &depth, unsigned seed) {
        RTCRayHit rh;
        if (!hit(p.eye, rd, rh))
            return V(-1);
        int mat = ids[rh.hit.primID];
        Mtl m = materials[mat];
        depth = rh.ray.tfar;
        V point = p.eye + rd * depth;
        V n = norm({rh.hit.Ng_x, rh.hit.Ng_y, rh.hit.Ng_z});
        if (dot(n, rd) > 0)
            n = -n;
        V pos = point + n * .0009f;
        V nw = p.axes.f(n), refl = p.axes.f(reflect(rd, n));
        float ndv = sat(-dot(rd, n));
        float fres = powf(1 - ndv, 4);
        float bright = sm(1.06, 1.62, p.t);
        V albedo = m.color;
        if (mat == PEARL || mat == ICE || mat == LIGHTGRAY || mat == IVORY || mat == GRAPHITE ||
            mat == STEEL) {
            float u = abs(n.x) > .63f ? point.y : point.x;
            float v = abs(n.z) > .73f ? point.y : point.z;
            int j = floorf(v * 1.38);
            float d = frac(u * 2.03f + .10f + uni(j * 217u) * .96f), r = frac(v * 1.38f);
            float stain = noise(u * 22, v * 2.6);
            float section = rand2(int(floor(u * 2.03f + .1f + uni(j * 217u) * .96f)), j);
            float border = min(min(d, 1 - d), min(r, 1 - r));
            float k = .878f + .206f * section + .043f * stain;
            if (border < .01f)
                k *= .43f;
            if (abs(d - .035f) < .008f && r < .90f)
                k *= 1.29f;
            if (abs(d - .94f) < .013f && abs(r - .08) < .019f)
                k *= .29f;
            if (d > .08f && d < .228f && r > .75f && r < .862f && section > .685f)
                k *= .28f;
            albedo *= k;
        }
        V random = norm(V(uni(seed), uni(seed + 17), uni(seed + 71)) - .5f);
        V aoDir = norm(n + random);
        float ao = .60f;
        if (!shadow(pos, aoDir, .68f))
            ao = 1;
        float base = 1.f - .55f * m.metal;
        V ambient = V(.024, .038, .066) * (.72f + .35f * nw.y) +
                    V(.028, .059, .092) * sat(nw.y * .75f + .42f * nw.x + .38f);
        ambient += V(.048, .042, .043) * sat(-nw.y);
        V color = albedo * ambient * ao * base;
        V environ = V(.022, .041, .073) + V(.091, .14, .21) * sat(refl.y + .15f);
        environ += V(.195, .14, .109) * sat(-refl.y) * (.93f - .7f * sm(2, 5, p.t));
        environ += V(.163, .42, .81) * powf(sat(dot(refl, norm(HOME + FP * Z))), 16) * bright;
        V f0 = mix(V(.051f), albedo, m.metal);
        V fresCol = mix(f0, V(1), fres);
        color += environ * fresCol * ao * (1.1f - m.rough);
        auto direct = [&](V light, V col, float radius) {
            V l = norm(light + random * radius);
            float cosa = dot(l, n);
            if (cosa <= .0f || shadow(pos, l))
                return;
            V H = norm(l - rd);
            float a = sat(dot(H, n)), a2 = sq(m.rough * m.rough) + .003f;
            float spec = a2 / (PI * sq(1 + (a2 - 1) * a * a));
            float den = (cosa * (1 - .16f) + .16f) * (ndv * (1 - .16f) + .16f);
            V refl = mix(f0, V(1), powf(1 - sat(dot(H, l)), 5));
            color += col * (albedo * (1 - .71f * m.metal) + refl * (spec * (.45f / (den + .015f)))) * cosa;
        };
        direct(p.light, V(1.93, 1.47, .978), .026f);
        if (bright > 0)
            direct(p.sun, V(3.22f, 1.9f, .928f) * bright, .013f);
        V edge = V(.098, .196, .33) * sq(1 - ndv);
        color += edge * ao;
        for (auto d : plumes) {
            V dif = (d.center - Z * d.r * .46f) - point;
            float glow = sat(dot(n, norm(dif)));
            color += V(.024, .29, .94) * (glow * glow * sq(d.r) / (.072f + len2(dif)) * 1.21f);
        }
        if (mat == STARBOARD || mat == PORT)
            m.light *= .53f + 3.4f * pow(sat(cosf(4.3f * p.t)), 36.f);
        float pulse = 1 + .043f * sinf(32.71 * p.t) + .021f * sinf(73 * p.t);
        return color * (1 - .345f * sm(3.31f, 6.62f, p.t)) + m.light * (mat >= ION ? pulse : 1.f);
    }
    // Integrate the optical depth of a hot axial plasma core and a wider blue plume
    V exhaust(Path &p, V rd, float depth) {
        V sum = 0;
        for (auto &e : plumes) {
            float r = e.r;
            V rel = (p.eye - e.center) / r;
            float dz = rd.z;

            if (sq(rel.x * rd.y - rel.y * rd.x) > 6.77f * (rd.x * rd.x + rd.y * rd.y))
                continue;
            if (dz > .04f) {
                V hit = rel - rd * (rel.z / dz);
                if (hit.x > 2.8f || hit.x < -25.f || abs(hit.y) > 21.f)
                    continue;
            }
            float power = (1.f + .078f * cosf(32.7f * p.t) + .049f * sinf(57.f * p.t) +
                           .42f * gauss((p.t - 1.63f) * 2.3f) + .28f * sm(4.3, 6, p.t));
            float limit = depth / r;
            auto beam = [&](float w, float h, float len, float delay) {
                V m = V(1 / w, 1 / h, 1 / len), q = (rel + Z * delay) * m, d = rd * m;
                float den = dot(d, d), u = -dot(q, d) / den;
                float ds = len2(q + d * u);
                if (ds > 7.7f)
                    return 0.f;
                float low = dz > 0 ? min(limit, -rel.z / dz) : limit;
                float g = sm(-1.14f, 1.14f, (low - u) * sqrtf(den)) * sm(-1.14f, 1.14f, u * sqrtf(den));
                return expf(-ds) * g / (sqrtf(den) * w);
            };
            float a = beam(.395, .395, 1.01f * power, .13);
            float b = beam(.613, .613, 2.98f * power, .1);
            float c = beam(.32, .32, 6.36f * power, .15);
            float d = beam(.933, .933, 6.96f * power, .40);
            sum += (V(.81, 4.3, 9.32) * a + V(.013, .301, 1.95) * b + V(.004, .068, .27) * c +
                    V(.003, .018, .073) * d) *
                   power;
        }
        return sum;
    }
    void draw(Image &img, float t, int samples) {
        int w = img.w, h = img.h;
        if (samples < 2 || samples > 8)
            throw invalid_argument("Expected 2 to 8 ship samples");
        Path pose[8] = {t, t, t, t, t, t, t, t};
        Path &p = pose[0];
        for (int i = 1; i < samples; i++) {
            float t0 = (i - .5f) / (samples - 1) - .5f;
            pose[i] = Path(t + t0 * .385f / 30);
        }
        int top = h, bottom = 0, left = w, right = 0;
        auto grow = [&](V pt) {
            V q = p.screen(pt);
            int x = w * .5f + q.x * h, y = h * .5f - q.y * h;
            top = min(top, y - 4);
            bottom = max(bottom, y + 4);
            left = min(left, x - 4);
            right = max(right, x + 4);
        };
        for (size_t i = 0; i < verts.size(); i++)
            grow(verts[i]);
        int t0 = top, b0 = bottom, l0 = left, r0 = right;
        for (auto drive : plumes) {
            V at = drive.center;
            float rr = drive.r;
            for (float x : {-1.f, 1.f})
                for (float y : {-1.f, 1.f})
                    for (float z : {0.f, 17.f})
                        grow(at + (V(x, y) * 2.16f - Z * z) * rr);
        }
        left = max(0, left);
        right = min(w, right);
        top = max(0, top);
        bottom = min(h, bottom);
#pragma omp parallel for schedule(dynamic, 3)
        for (int j = top; j < bottom; j++)
            for (int i = left; i < right; i++) {
                V bg = img.at(i, j), acc = 0;
                int count = (i < l0 || i > r0 || j < t0 || j > b0) ? 1 : samples;
                float d = 1e6f;
                for (int s = 0; s < count; s++) {
                    float u = (s + .5f) / count, v = frac((s + .5f) * (count == 1   ? 1.f
                                                                       : count == 4 ? .75f
                                                                       : count == 8 ? .625f
                                                                                    : .6180339f) +
                                                          .13f);
                    Path &poseSample = pose[s];
                    V rd = norm(
                        poseSample.axes.inv(poseSample.c.ray((i + u - .5f * w) / h, (h * .5f - j - v) / h)));
                    float z = 1e6;
                    unsigned seed = hash32((j * w + i) * 17u + s);
                    V c = count == 1 ? V(-1) : shade(poseSample, rd, z, seed);
                    if (c.x < 0)
                        c = bg;
                    c += exhaust(poseSample, rd, z);
                    acc += c;
                    if (count > 2 && s == 1 && z == 1e6f && d == 1e6f && len2(c - bg) < .0001f &&
                        len2(acc - bg * 2) < .0005f) {
                        acc *= count * .5f;
                        break;
                    }
                    d = z;
                }
                img.at(i, j) = acc / count;
            }
    }
};
