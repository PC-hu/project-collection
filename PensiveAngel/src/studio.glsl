// Area-light visibility in uv.y, diffuse occlusion in uv.x.
varying vec3 surfaceColor;
varying vec3 point;
varying vec3 direction;
varying vec2 light;
uniform float finish;
uniform float metal;
uniform float grain;
uniform float gloss;
uniform float glow;

float hash(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.yzx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float grit(float freq) {
  vec3 q = point * freq;
  float width = length(fwidth(q));
  return (hash(floor(q)) - .5) * (1. - smoothstep(.8, 3., width));
}
float lobe(vec3 r, vec3 light, float exponent) {
  return pow(max(0.,dot(r,normalize(light))), exponent);
}

// Analytic studio reflections. The silver and bronze respond to the eye
// position even though the broad shadows are baked into the sculpture.
vec3 reflection(vec3 r, float power) {
  vec3 c = mix(vec3(.14,.097,.075),vec3(.42,.47,.55),smoothstep(-.43,.78,r.y));
  c *= .57 + .43*smoothstep(.05,.3,abs(r.y));
  c += vec3(2.1,1.78,1.42)*lobe(r,vec3(-.83,.67,.32),power);
  c += vec3(1.,1.12,1.38)*lobe(r,vec3(.83,.2,.45),power*1.53);
  c += vec3(1.34,1.14,.87)*lobe(r,vec3(.25,1.,-.72),power*.51);
  c += vec3(.45,.42,.37)*lobe(r,vec3(-.34,-.48,1.),power*.52);
  return c;
}

void main() {
  vec3 n = normalize(direction);
  vec3 eye = normalize(cameraPosition-point);
  vec3 r = reflect(-eye,n);
  vec3 base = surfaceColor;
  float metallic = metal;
  float shininess = gloss;
  if(finish > .5) {
    bool bronze = finish > 1.5;
    base = (bronze ? vec3(.57,.344,.168) : vec3(.894,.825,.728)) * light.x;
    metallic = bronze ? .81 : 0.;
    shininess = bronze ? 22. : 14.;
  }

  vec3 key = normalize(vec3(-.52,.93,.86));
  float frontal = max(0.,.14+.86*dot(n,key)) * (.18+.82*light.y);
  float rim = max(0.,dot(n,normalize(vec3(.54,.46,-.78))));
  float fill = max(0.,dot(n,normalize(vec3(.9,.08,.34))));
  vec3 direct = vec3(1.06,.94,.816)*frontal + vec3(.85,.736,.59)*rim;
  vec3 bounce = vec3(.198,.186,.177)+.072*n.y+vec3(.197,.24,.31)*fill;
  vec3 diffuse = base * (direct + bounce);
  float fresnel = pow(clamp(1.-dot(n,eye),0.,1.), 4.);
  vec3 color = diffuse;
  if (metallic > .01) {
    vec3 specular = reflection(r,shininess);
    vec3 radiance = mix(base, vec3(light.x), fresnel*.48) * (specular + .16*direct);
    color = mix(diffuse, radiance, metallic);
  }
  color += light.x * ((.034+.07*metallic)*lobe(r,key,shininess*1.3)*light.y+.041*fresnel);
  if (grain > 0.) {
    float fleck = grit(15.) * .38 + grit(65.) * .87 + grit(161.) * .86;
    color *= 1. + fleck * grain;
  }
  if(finish < .5) color += glow;
  // Preserve warm highlights on plaster and catchlights on metal.
  color = min(color,.74) + .26*(1.-exp(-max(vec3(0.),color-.74)/.26));
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}
