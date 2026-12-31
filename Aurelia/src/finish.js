import * as THREE from 'three'

// The lights are fixed in camera space, like a collection of long soft boxes
// around a turntable. The vertex colours already contain short-range occlusion.
const vertexShader = /*glsl*/`
varying vec3 vEye, vNormal, vAlbedo, vWorld;
void main() {
  vec4 view = modelViewMatrix * vec4(position,1.);
  vEye = -view.xyz;
  vWorld = (modelMatrix * vec4(position,1.)).xyz;
  vNormal = normalMatrix * normal;
  vAlbedo = color.rgb;
  gl_Position = projectionMatrix * view;
}
`

const fragmentShader = /*glsl*/`
varying vec3 vEye, vNormal, vAlbedo, vWorld;
float soft(float v, float w) { return exp(-v*v*w); }
float spot(vec3 r, vec3 axis, float sharp) {
  return pow(max(dot(r,normalize(axis)),0.),sharp);
}
vec3 studio(vec3 r) {
  vec3 key = vec3(1.,.92,.81), rim = vec3(.6,.82,1.);
  float warm = soft(r.y-.49+.24*r.x,48.) * (r.z+.98) * .74;
  float edge = soft(r.y+.62-.27*r.x,118.)*(1.4-r.x*.7);
  float left = soft(r.x+.83+.14*r.y,235.) * (1.+.5*r.y);
  float right = soft(r.x-.74+.27*r.y,100.);
  return vec3(.011,.014,.021)
    + key*(warm+edge+left+3.5*spot(r,vec3(-.5,.48,.72),30.))
    + rim*(right+.44*soft(r.y+.19,80.)+.7*spot(r,vec3(.36,-.4,.91),22.))
    + vec3(1.4,1.18,.87)*2.2*soft(r.z+.32,120.);
}
void main(){
  vec3 N = normalize(vNormal), V = normalize(vEye), C = vAlbedo;
  if(!gl_FrontFacing) N = -N;
  vec3 R=reflect(-V,N);
  float f = pow(clamp(1.-dot(V,N),0.,1.),3.);
  float key = max(dot(N,normalize(vec3(-.42,.64,.58))),0.);
  float fill = max(dot(N,normalize(vec3(.83,-.52,.31))),0.);
  vec3 result;
  #if defined(SCALES) || defined(SATIN)
    float th = 3.8*N.x + 2.7*N.y + .63*vWorld.x + .48*vWorld.y;
    vec3 shift = vec3(.91+.16*sin(th),.97+.32*cos(th),1.06-.20*cos(th));
    float gloss = spot(R,vec3(-.45,.66,.64),12.) + .6*spot(R,vec3(.64,-.26,.72),17.);
    result = C * (vec3(.32,.39,.55) + 1.19*key+.38*fill+gloss*.84) * shift;
    result += vec3(.21,.56,1.)*(f*.28 + .09*pow(gloss,5.))*sqrt(C.b);
    #if defined(SATIN)
      result *= .78;
    #endif
  #elif defined(CRYSTAL) || defined(DIAMOND)
    float rim = pow(1.-abs(dot(N,V)),1.1);
    float flash = spot(R,vec3(-.62,.47,.65),100.)+.5*spot(R,vec3(.3,.6,.8),100.);
    result = C * (.16+key*.20+rim*2.+studio(R)*1.36) + studio(R)*(.065+f)+flash*3.;
  #else
    vec3 bounce = studio(R);
    result = C * (vec3(.089,.054,.03) + key*.27+.12*fill+bounce*1.22);
    result += (bounce*.13+.04)*sqrt(C)*(.5+f*1.5);
    result += (1.+C)*(.7*spot(R,vec3(-.48,.57,.64),120.)+
        .41*spot(R,vec3(.76,-.54,.57),64.))*smoothstep(.01,.42,C.r);
    float pool = smoothstep(-1.,1.,sin(1.9*vWorld.x + .81*vWorld.y +.19));
    result *= mix(vec3(.62,.54,.50),vec3(1.08,.97,.94),pool);
    #ifdef ENAMEL
      result = C * (.45+key*.75+.52*fill) + bounce*(.052+.27*f);
    #endif
  #endif
  // Soft shoulder with a neutral white point, retaining saturated midtones.
  vec3 excess=max(result-.68,vec3(0.));
  result=min(result,vec3(.68))+.32*(1.-exp(-excess*3.1));
  gl_FragColor=vec4(result,1.);
  #include <colorspace_fragment>
}
`

export function finish(source) {
  return new THREE.ShaderMaterial({
    defines: { [source.name.toUpperCase()]: 1 },
    vertexColors: true,
    side: source.side,
    vertexShader, fragmentShader,
  })
}
