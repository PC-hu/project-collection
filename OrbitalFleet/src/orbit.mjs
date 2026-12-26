import * as THREE from 'three'

export async function makeOrbit() {
  const loader=new THREE.TextureLoader()
  const [dawn,night]=await Promise.all([DAWN_MAP,NIGHT_MAP].map(path=>loader.loadAsync(path)))
  night.wrapS=night.wrapT=THREE.MirroredRepeatWrapping
  // A ray from the observer hits the planet at the lower root of a
  // sphere intersection. Blend the nadir into the hazy grazing-angle view.
  const material=new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false,
    uniforms: {dawn:{value:dawn},night:{value:night}},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position.xyz;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform sampler2D dawn,night;
      float hash(vec2 p){
        vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float stars(vec2 p){
        vec2 cell=floor(p);
        vec2 uv=fract(p);
        vec2 d=uv-.1-.8*vec2(hash(cell),hash(cell+64.21));
        return smoothstep(.961,1.,hash(cell+21.3))*exp(-dot(d,d)*226.);
      }
      void main(){
        vec3 d=normalize(direction);
        float descent=-d.y;
        vec2 basis=vec2(.833016,.55325);
        float lon=atan(dot(d.xz,vec2(basis.y,-basis.x)),dot(d.xz,-basis));
        float lat=asin(clamp(descent,-1.,1.));
        float w=smoothstep(.383,.453,abs(lon));
        float strip=.5+1.0214*tan(clamp(lon,-.46,.46));
        float alt=.02+.995*abs(fract(lon*1.1140846+.12)-.5);
        // Correct the curvature already in each plate before projecting it
        // in longitude. The twilight glint occurs only once around the orbit.
        float v=.822-1.842*(lat-.127+.013*sin(lon*3.));
        vec3 east=texture2D(dawn,vec2(strip,v-.192*(strip-.615)*(strip-.615))).rgb;
        vec3 west=texture2D(dawn,vec2(alt,v-.192*(alt-.615)*(alt-.615))).rgb;
        vec3 day=mix(east,west,w);
        day=mix(vec3(.015,.048,.099),day,smoothstep(.005,.073,lat));
        float gold=smoothstep(.05,.27,lon)*(1.-smoothstep(.38,.7,lon));
        float blue=exp(-abs(lat-.13)*4.6);
        vec3 air=vec3(.148,.199,.259)*blue+vec3(.046,.089,.16);
        vec3 limb=day*vec3(.93,.874,.79)+air*(1.-smoothstep(.07,.85,day.g));
        limb+=vec3(.038,.013,.057)*exp(-abs(lat-.24)*6.);
        limb+=gold*vec3(.118,.112,.124)*exp(-abs(lat-.214)*5.);
        float lit=1.-smoothstep(.49,1.57,abs(lon-.24))*.51;
        limb*=lit;
        float t=descent-sqrt(max(0.,descent*descent-.0148));
        vec2 uv=.5+d.xz*t*107.;
        vec3 land=texture2D(night,uv).rgb;
        land=land*vec3(.727,.758,.738)+vec3(.031,.101,.177);
        vec3 planet=mix(limb,land,smoothstep(.48,.638,lat));
        planet+=vec3(.056,.043,.07)*exp(-14.*abs(lat-.362));
        vec3 voidColor=vec3(.007,.016,.036);
        vec2 skyUV=d.xz/(1.+max(d.y,0.));
        float light=stars(162.*skyUV)+.49*stars(318.*skyUV+.04);
        vec3 sky=voidColor+vec3(.71,.83,.96)*light;
        vec3 col=mix(sky,planet,smoothstep(-.31,.04,lat));
        col+=(hash(gl_FragCoord.xy)-.5)*.019;
        gl_FragColor=vec4(col,1.);
      }`
  })
  const dome=new THREE.Mesh(new THREE.SphereGeometry(720,48,32),material)
  dome.frustumCulled=false
  dome.renderOrder=20
  return dome
}
