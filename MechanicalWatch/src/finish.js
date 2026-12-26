import * as T from 'three'

// A local machining frame follows each part through batching and movement. Planar
// surfaces show radial brushing; the cut edges reflect the studio panels.
function finish(shader) {
  shader.vertexShader =
    `
    varying vec2 vMachine;
    varying vec3 vRadial;
    varying float vFlat;
  ` +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    vMachine = uv;
    vFlat = abs(normal.z);
    vRadial = normalMatrix * vec3(uv, 0.);
  `,
    )
  shader.fragmentShader =
    `
    varying vec2 vMachine;
    varying vec3 vRadial;
    varying float vFlat;
  ` +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    vec3 view = normalize(vViewPosition);
    vec3 r = reflect(-view, normal);
    vec3 radial = normalize(vRadial + vec3(0.0001));
    float gloss = specular.r;
    float angle = dot(radial, normalize(vec3(-.72,.64,.29) + view * .55));
    float band = abs(angle);
    float sheen = (pow(band, 3.) + 1.4*pow(band, 18.)) * .76;
    sheen += pow(1. - band, 5.) * .63;
    float radius = length(vMachine);
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;
    float turn = sin(122.*radius+sin(radius*52.)*3.);
    float grooves = .096*turn + .035*sin(radius*36.);
    float x = dot(r,vec3(.72,.69,.08));
    float reflection = .12 + 2.8*smoothstep(.62,.69,x)
      + 5.2*(1.-smoothstep(.03,.16,abs(x+.54)))
      + 1.8*(1.-smoothstep(.02,.075,abs(r.y-.25)))
      + 2.*smoothstep(.82,.88,abs(r.x));
    float lit = max(dot(normal, normalize(vec3(-.5,.6,1.))), 0.);
    float facing = max(dot(normal,view),0.);
    float fresnel = pow(1.-facing, 3.);
    float finishLight = mix(reflection, .4 + sheen + .14*reflection + grooves, pow(vFlat, 6.));
    vec3 color = diffuseColor.rgb;
    vec3 direct = reflectedLight.directDiffuse;
    vec3 alloy = color*(.15 + .24*lit + finishLight) + vec3(fresnel*.28);
    vec3 ambient = color * (.22 + .15*(1.-facing));
    float vis = clamp(length(direct) / max(.001, length(color)*.66), 0., 1.);
    alloy *= .42+.58*vis;
    outgoingLight = mix(ambient+direct,alloy,gloss);
    outgoingLight += (color*pow(max(0.,dot(r,vec3(-.3,.33,.895))),80.)*.25)*gloss;
    outgoingLight *= 1.+grain*.10*gloss;
    #include <opaque_fragment>
  `,
    )
}

export function metal(color, roughness = 0.29, metalness = 0.85) {
  const mat = new T.MeshPhongMaterial({ color, shininess: 8 / roughness ** 2 })
  mat.specular.setScalar(metalness)
  mat.onBeforeCompile = finish
  return mat
}
export function studio(scene, renderer) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const key = new T.DirectionalLight(0xfff5e8, 2.65)
  key.position.set(-9, 12, 43)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 8, far: 80 })
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.bias = -0.0003
  key.shadow.normalBias = 0.018
  scene.add(key)
}
