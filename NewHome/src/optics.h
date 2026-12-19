#pragma once
#include "core.h"
void glow(Image &img) {
    const int levels = 7;
    Image maps[levels], stage;
    for (int k = 0; k < levels; k++) {
        Image &in = k ? maps[k - 1] : img;
        Image &out = maps[k];
        int a = (in.w + 1) / 2, b = (in.h + 1) / 2;
        out.reset(a, b);
#pragma omp parallel for
        for (int j = 0; j < b; j++)
            for (int i = 0; i < a; i++) {
                int x = i * 2, y = j * 2;
                V c = (in.cl(x, y) + in.cl(x + 1, y) + in.cl(x, y + 1) + in.cl(x + 1, y + 1)) * .25f;
                if (k == 0) {
                    float v = max(max(c.x, c.y), c.z);
                    c *= .038f + .962f * sm(.46f, 1.53f, v);
                }
                out.at(i, j) = c;
            }
        stage.reset(a, b);
#pragma omp parallel for
        for (int j = 0; j < b; j++)
            for (int i = 0; i < a; i++) {
                stage.at(i, j) = ((out.cl(i - 2, j) + out.cl(i + 2, j)) +
                                  (out.cl(i - 1, j) + out.cl(i + 1, j)) * 4 + out.at(i, j) * 6) *
                                 .0625f;
            }
#pragma omp parallel for
        for (int j = 0; j < b; j++)
            for (int i = 0; i < a; i++) {
                out.at(i, j) = ((stage.cl(i, j - 2) + stage.cl(i, j + 2)) +
                                (stage.cl(i, j - 1) + stage.cl(i, j + 1)) * 4 + stage.at(i, j) * 6) *
                               .0625f;
            }
    }
    float weights[] = {.041f, .034f, .037f, .034f, .036f, .044f, .063f};
    for (int k = levels - 1; k >= 0; k--) {
        auto &out = k ? maps[k - 1] : img;
        auto &in = maps[k];
        float a = k ? weights[k] / weights[k - 1] : weights[0];
#pragma omp parallel for
        for (int j = 0; j < out.h; j++)
            for (int i = 0; i < out.w; i++) {
                out.at(i, j) += in.get(i * .5f - .25f, j * .5f - .25f) * a;
            }
    }
}
void flare(Image &img, float t) {
    Cam c(t);
    int w = img.w, h = img.h;
    V sunPt = c.proj(SUN + FP * Z);
    V sunDir = norm(SUN + FP * Z);
    float show = sm(-.016, .017, dot(c.up, sunDir) + sqrtf(1 - 1 / len2(c.pos)));
    float burst = gauss((t - 1.51f) * 2.93f);
    if (show < .001f)
        return;
    V tone(1, .553, .241);
    const V spikesA = V(cosf(.24f), sinf(.24f));
    const V spikesB = V(-spikesA.y, spikesA.x);
    float power = show * (.51f + .74f * burst);
#pragma omp parallel for schedule(dynamic, 20)
    for (int j = 0; j < h; j++)
        for (int i = 0; i < w; i++) {
            V q = V((i + .5f - w * .5f) / h, (h * .5f - j - .5f) / h), d = q - sunPt;
            float r = len(d);
            V c = V(0);
            float ax = dot(d, spikesA), ay = dot(d, spikesB);
            float sp = .12f * (bump(ay / (.00087f + .021f * r)) * gauss(r / .146f) +
                               bump(ax / (.00163f + .029f * r)) * gauss(r / .116f));
            sp += .089f *
                  (bump((ay + ax) / (.00142f + .032f * r)) + bump((ax - ay) / (.00151f + .035f * r))) *
                  gauss(r / .125f);
            sp += .013f * gauss((r - .091f) / .004f);
            if (r < .29f) {
                float a = atan2f(d.x, d.y);
                float rays = .62f * noise(176.f * a, 9.3f) + .36f * noise(56.3f * a, .17f);
                sp += .27f * sq(rays) * gauss(r / .135f);
            }
            c += tone * (sp + .105f * gauss(r / .139f) + .25f * gauss(r / .059f));
            float streak = (.098f * bump(d.y / .002f) * gauss(d.x / .47f) +
                            .151f * bump(d.y / .009f) * gauss(d.x / .237f) +
                            .019f * bump(d.y / .016f) * gauss(d.x / .64f));
            c += V(.92f, .664f, .438f) * streak;
            c += V(.33f, .55f, 1.f) * (.0046f * bump(d.y / .003f) * gauss(d.x / .83f));
            float a = len(q + sunPt * .58f);
            float b = len(q + sunPt * 1.74f);
            float u = len(q - sunPt * .29f);
            c += V(.51f, .88f, 1.f) * (.028f * gauss(a / .025f) + .019f * gauss(a / .063f));
            c += V(.45f, .704f, .943f) * (.009f * sm(.17f, .131f, b) + .023f * gauss((b - .145f) / .025f));
            c += V(.29f, .722f, 1.f) * (.016f * sm(.057f, .024f, u));
            c += tone * .014f * gauss(len(q + sunPt * 2.16f) / .049f);
            c += V(1, .586, .31) * .034f * burst * gauss(r / .473f);
            img.at(i, j) = img.at(i, j) * (1 - .049f * show - .083f * burst) + c * power;
        }
}
