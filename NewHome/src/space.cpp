#include "space.h"
Byte clouds, rock;
Depth dem;
V sky(float x, float y) {
    float u = x * .87f + y * .5f, v = y * .87f - x * .5f - .045f;
    float t = fbm(3 * x, 3 * y + 14, 5, .54f), s = fbm(4 * x + 4, 4 * y, 5);
    float d = fbm(6 * x + t, 8 * y + s, 8, .62f);
    float f = fbm(5 * x + t * .93f, 6 * y + .47f * d, 9, .59f);
    float g = fbm(10 * x + .47f * f, 10 * y - 8 + s * .73f, 8, .65f);
    float core = gauss((v + .12f * t + .05f * d) * 7) * gauss((u + .38f) * 1.38f);
    float disk = gauss((v + .17f * s - .13f * d) * 3.93f);
    float dust = sm(-.80, .4, .45f * d + .25f * t + .33f * f + .13f * g - .15f);
    float shade = sm(.72f, -.45f, .69f * g + .25f * d + .13f * s);
    V base = V(.0015, .0033, .0078) * (.68f + .24f * t + .32f * s);
    V nblue = mix(V(.008, .036, .061), V(.036, .021, .052), sm(-.45, .32, x - .11f * f));
    base += nblue * (.17f + disk * (.36f + core * .57f)) * sq(.76f + f) * (.46f + .73f * shade);
    base += V(.042, .088, .14) * (disk * sq(sat(.66f + g * .47f + d * .45f)) * dust);
    base += V(.19f, .108f, .06f) * (core * dust * sq(.65f + s));
    base += V(.055, .039, .084) * gauss((v - .32f - s * .13f) * 4) * sq(sat(.39f - f)) * .33;
    return base;
}
void skyfield() {
    Image a(DW, DH);
#pragma omp parallel for schedule(dynamic, 4)
    for (int j = 0; j < DH; j++)
        for (int i = 0; i < DW; i++)
            a.at(i, j) = sky((i - DX) / DENS, (DY - j) / DENS);
    Random R;
    for (int n = 0; n < 176000; n++) {
        float cx = R() * DW, cy = R() * DH;
        float x = (cx - DX) / DENS, y = (DY - cy) / DENS;
        if (n >= 49000 && R() > gauss((y * .87f - x * .5f - .045f) * 6.3f))
            continue;
        float m = R(),
              mag = .003f + .022f * pow(m, 4) + .091f * pow(m, 13) + .55f * pow(m, 62) + 4 * pow(m, 710);
        if (n >= 49000)
            mag *= .18;
        float k = R(), sz = (.47f + .8f * pow(m, 8.5f)) * R(.79, 1.26);
        V c = (k < .52f ? mix(V(.38, .59, 1), V(.91, .95, 1), k * 1.92)
                        : mix(V(1, .937, .85), V(1, .51, .22), (k - .52) * 2.08));
        int a0 = mag > 1 ? 20 : mag > .13f ? 6 : 3;
        for (int j = int(cy) - a0; j <= int(cy) + a0; j++)
            for (int i = int(cx) - a0; i <= int(cx) + a0; i++) {
                if (i < 0 || j < 0 || i >= DW || j >= DH)
                    continue;
                float d = sq(i - cx) + sq(j - cy);
                a.at(i, j) += c * (mag * expf(-d / sq(sz)) + (mag > .13f ? .028f * mag * expf(-d / 9) : 0) +
                                   (mag > 1 ? .0037f * mag * expf(-d / 66) : 0));
            }
    }
// distant satellite
#pragma omp parallel for
    for (int j = 0; j < DH; j++)
        for (int i = 0; i < DW; i++) {
            V q = V((i - DX) / DENS, (DY - j) / DENS);
            V p = (q - LUNA) / .052f;
            float r = len2(p);
            if (r > 1.02f)
                continue;
            V n = V(p.x, p.y, -sqrtf(max(0.f, 1 - r)));
            float u = frac(.35 + atan2f(n.x, -n.z) / TAU), v = .49f - asinf(clamp(n.y, -1.f, 1.f)) / PI;
            float c = rock.get(u * 4095, v * 2047) / 145.f;
            auto h = [&](float x, float y) { return dem.get(x * 5759, y * 2879) / 10000.f; };
            float h0 = h(u, v), a1 = (h0 - h(u + .0013, v)) * .32, b1 = (h0 - h(u, v + .0022)) * .32;
            V normal = norm(n + V(a1, -b1, 0));
            float lam = sat(dot(normal, norm(V(.65, .68, .55))));
            V col =
                V(.003, .006, .013) + V(.80, .695, .55) * sq(c) *
                                          (.41f * lam + .65f * pow(sat(dot(n, norm(V(.65, .68, .55)))), .8f));
            a.at(i, j) = mix(a.at(i, j), col, sm(1.01f, .99f, r));
        }
    a.save("sky.dat");
}
float land(float u, float v) {
    float x = 4.69f * u + 24.6f, y = v * 5.75f - 16.34f;
    float g = fbm(x * .53f, y * .53f, 6, .65), h = fbm(-y * .56f - 11, x * .56f, 6, .63);
    x += .77f * g;
    y += .8f * h;
    float large = fbm(x, y, 11, .57), p = fbm(1.67f * x + 7, 1.65 * y, 9, .62f);
    float ridges = .3f - abs(fbm(2.3f * x - 41, y * 2.23f, 9, .57f));
    return large * .72f + .24f * p + .20f * ridges + .13f * g - .058f;
}
void homeworld() {
    Image out(PS, PS);
    Gray height(PS, PS), cloud(PS, PS);
    const int N = PS - 1;
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < PS; j++)
        for (int i = 0; i < PS; i++) {
            float x = (i / (float)N - .5f) / .45f, y = (.5f - j / (float)N) / .45f, r = x * x + y * y;
            if (r > 1.025)
                continue;
            V n = V(x, y, -sqrtf(max(0.f, 1 - r)));
            V point = n.rz(-.43).rx(-.14f);
            float u = atan2f(point.x, -point.z), v = asinf(clamp(point.y, -1.f, 1.f));
            height.at(i, j) = land(u, v);
            V cp = n.rz(.26f).rx(.12f);
            float cu = frac(.264f + atan2f(cp.x, -cp.z) / TAU * 1.36f),
                  cv = .5f - asinf(clamp(cp.y, -1.f, 1.f)) / PI * 1.12f;
            float c = clouds.get(cu * 8191, cv * 4095) / 255.f;
            float wisps = clouds.get(frac(.29f + u * .36f) * 8191, (.58f + v * .32f) * 4095) / 255.f;
            cloud.at(i, j) = sat(1.016f * c - .068f + .048f * wisps);
        }
#pragma omp parallel for schedule(dynamic, 10)
    for (int j = 0; j < PS; j++)
        for (int i = 0; i < PS; i++) {
            float x = (i / (float)N - .5f) / .45f, y = (.5f - j / (float)N) / .45f, r = sqrtf(x * x + y * y);
            if (r > 1.11f)
                continue;
            V n = V(x, y, -sqrtf(max(0.f, 1 - r * r)));
            float mu = dot(n, LIGHT), face = abs(n.z);
            float a = sat(mu + .028f), day = sm(-.215f, .16f, mu);
            float rim = sm(-.28f, .77f, dot(norm(V(x, y)), LIGHT));
            float shine = gauss(len(V(x, y) - norm(SUN - HOME)) * 4.2f);
            float H = height.at(i, j), c = cloud.at(i, j);
            float tr = pow(sat(a), .64f);
            V surf;
            auto altitude = [&](int u, int v) { return max(height.at(u, v), .0f); };
            float dx = altitude(i + 1, j) - altitude(i - 1, j), dy = altitude(i, j + 1) - altitude(i, j - 1);
            float alpine = sm(.24, .48, H + .045f * fbm(50 * x, 50 * y, 4, .67));
            float vshape = fbm(9 * x, 9 * y, 6, .62f);
            float crag = sm(.07f, .35f, H);
            float terrain = 1 + clamp((dx + dy) * (.95f + crag * 3.3f), -.65f, .69f);
            float beaches = sm(.04f, -.003f, H);
            float dry = sm(-.2, .52, vshape + .18f * crag + .16f * y);
            V leaf = mix(V(.044f, .205, .070f), V(.212, .311, .087), dry);
            V stone = mix(V(.227, .206, .138), V(.355, .287, .16), dry);
            V biome = mix(leaf, stone, sm(.13, .33, H + .09f * vshape));
            biome = mix(biome, V(.62f, .535f, .279f), .49f * beaches);
            biome = mix(biome, V(.87f, .922f, 1), alpine);
            V landColor = biome * terrain * (1.f + .31f * fbm(x * 22, y * 22, 6, .58));
            float shelf = sm(-.158f, .002f, H);
            V deep = mix(V(.002, .022, .092), V(.004, .071, .178), sat(vshape + .50f));
            V water = mix(deep, V(.007, .353, .367), shelf * shelf * .86f);
            water = mix(water, V(.075, .59, .53), sm(-.043f, .003f, H) * .91f);
            float islands = sm(-.009, .007, H);
            float dotH = sat(dot(n, norm(LIGHT - Z)));
            float spec = (.078f * pow(dotH, 29.f) + .65f * pow(dotH, 142.f)) * (1 - islands);
            float disp = 3.3f / (.36f + a);
            float shadow = cloud.get(i - .76 * disp, j - .64 * disp);
            V sun = mix(V(1.15f, .477f, .215f), V(1, .964f, .868f), sm(-.03, .31, mu));
            V diff = sun * tr + V(.047, .092, .158) * day;
            surf = (mix(water, landColor, islands) * diff * 1.47f + spec * V(1, .815, .62)) *
                   (1 - sat(shadow * 1.29f) * .65f);
            float slope =
                clamp((cloud.get(i + 1.3, j + 1.3) - cloud.get(i - 1.3, j - 1.3)) * .79f, -.44f, .52f);
            float inner = cloud.get(i - 3.7f, j - 3.3f);
            V cloudCol = (sun * 1.37f * pow(sat(mu + .10f), .77f) * (1 - .26f * inner + .15f * c + slope) +
                          V(.094, .152, .232) * day);
            surf = mix(surf, cloudCol, sat(c * (.62f + .60f * c)));
            // atmosphere along the line of sight
            float depth = max(0.f, 1 - face), thick = 1 / (face + .096f);
            float dusk = sm(-.38f, .27f, mu);
            V rayleigh = V(.016f, .074f, .215f) * (day * .36f + .50f * dusk + .21f * tr);
            surf *= expf(-.17f * thick);
            surf += rayleigh * min(2.8f, .48f * thick);
            surf += V(.0024, .0053, .0117) * (.38f + .62f * (1 - day));
            surf += V(.068, .277, .53) * (.42f + .58f * dusk) * pow(depth, 4.1f);
            surf += V(.46, .19, .062) * gauss((mu + .045f) * 10) * (.05f + .06f * c);
            float outside = max(0.f, r - 1.f), inside = max(0.f, 1 - r);
            V haze = mix(V(.045, .23, .77), V(.27, .70, 1.47), rim);
            V air = haze * (expf(-outside * 172 - inside * 93) * (.31f + rim * .90f) +
                            .17f * expf(-outside * 51 - inside * 35) * (.26f + rim * .91f));
            air += V(.48f, .89f, 1.3f) * (.12f + .64f * rim) * gauss((r - .999f) * 430);
            air += shine * V(1.48f, .88f, .37f) *
                   (1.25f * gauss((r - .998f) * 44) + .27f * gauss((r - 1.f) * 18));
            out.at(i, j) = surf * sm(1.002f, .998f, r) + air * sm(1.1f, 1.045f, r);
        }
    out.save("world.dat");
}
int main(int argc, char **argv) {
    omp_set_num_threads(2);
    clouds.load("clouds.bin", 8192, 4096);
    rock.load("rock.bin", 4096, 2048);
    dem.load("elev.bin", 5760, 2880);
    if (argc == 1 || string(argv[1]) == "planet")
        homeworld();
    if (argc == 1 || string(argv[1]) == "stars")
        skyfield();
}
