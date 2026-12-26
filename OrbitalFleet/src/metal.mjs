import * as THREE from 'three'
import { series } from './yard.mjs'

// A shared packed texture. R/G store the slopes of the pressed edges and
// fasteners, B stores albedo, A stores the variation in the specular lobe.
function plating() {
  const rand=series(70128), size=1024
  const rgba=new Uint8ClampedArray(size*size*4)
  const height=new Float32Array(size*size)
  function rect(x,y,w,h,z,value,roughness) {
    for(let j=y;j<y+h;j++){
      for(let i=x;i<x+w;i++){
        const at=(j&1023)*size+(i&1023)
        height[at]=z
        rgba[at*4+2]=value
        rgba[at*4+3]=roughness
      }
    }
  }
  function panels(x,y,w,h,depth) {
    if(depth>0 && (w>180 || h>125 || (w>62 && h>53 && rand()<.6))){
      if (w*rand(.5,1.2)>h){
        const a=Math.round(w*rand(.22,.78))
        panels(x,y,a,h,depth-1)
        panels(x+a,y,w-a,h,depth-1)
      } else {
        const b=Math.round(h*rand(.25,.75))
        panels(x,y,w,b,depth-1)
        panels(x,y+b,w,h-b,depth-1)
      }
      return
    }
    const z=rand(1,2.2), albedo=rand(142,199), rough=rand(65,212)
    const gap=rand()<.27 ? 2:1
    rect(x+gap,y+gap,w-gap,h-gap,z,albedo,rough)
    if(w>59 && h>44 && rand()<.37) {
      const length=Math.floor(w*rand(.24,.84)), width=Math.floor(h*.28)
      const u=x+Math.floor((w-length)*rand(.19,.81)), v=y+Math.floor((h-width)*rand(.18,.82))
      rect(u,v,length,width,-1,49,166)
      for(let j=3;j<length-3;j+=5) rect(u+j,v+1,3,width-2,z*.78,138,101)
    }
    for(let k=0;k<4;k++) {
      if(rand()<.5) continue
      const d=rand(1.1,3.1)
      rect(x+Math.floor(rand(4,w*.65)),y+Math.floor(rand(4,h-4)),Math.max(1,Math.floor(rand(.05,.31)*w)),Math.floor(rand(1,4)),d,rand(85,225),rough)
    }
    if(w>47 && rand()<.4){
      for(let i=5;i<w-4;i+=10) rect(x+i,y+4,2,2,z+1,207,120)
    }
    if(h>34 && rand()<.2) rect(x+3,y+2,2,h-4,z-.8,91,80)
  }
  rect(0,0,size,size,-.3,53,154)
  panels(0,0,size,size,12)
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const at=y*size+x, p=at*4
      const du=height[y*size+((x-1)&1023)]-height[y*size+((x+1)&1023)]
      const dv=height[((y-1)&1023)*size+x]-height[((y+1)&1023)*size+x]
      rgba[p]=127.5+du*39+rand(-3,3)
      rgba[p+1]=127.5+dv*39+rand(-4,4)
      rgba[p+2]+=rand(-18,18)
      rgba[p+3]+=rand(-13,13)
    }
  }
  const map=new THREE.DataTexture(new Uint8Array(rgba.buffer),size,size)
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.anisotropy=4
  map.generateMipmaps=true
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.needsUpdate=true
  return map
}

const vertexShader = /* glsl */`
attribute float finish;
varying vec3 vWorld, vNormal, vLight;
varying float vFinish;
uniform mat4 sunlight;
void main() {
  vWorld=position;
  vNormal=normal;
  vFinish=finish;
  vLight=(sunlight*vec4(position,1.)).xyz*.5+.5;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const fragmentShader = /* glsl */`
varying vec3 vWorld, vNormal, vLight;
varying float vFinish;
uniform sampler2D metal, shadowDepth;
uniform vec3 eyeLocal;

float shadow(vec3 N){
  vec2 px=vec2(.46/2048.,.46/2048.);
  float bias=.00054+.00083*(1.-abs(N.y));
  vec4 z=vec4(
    texture2D(shadowDepth,vLight.xy+px.xy).x,
    texture2D(shadowDepth,vLight.xy-px.xy).x,
    texture2D(shadowDepth,vLight.xy+vec2(-px.x,px.y)).x,
    texture2D(shadowDepth,vLight.xy+vec2(px.x,-px.y)).x);
  return dot(step(vec4(vLight.z-bias),z),vec4(.25));
}
float hash(vec2 p) {
  return fract(52.982*fract(dot(p,vec2(.06711,.005837))));
}
void main(){
  vec3 V=normalize(eyeLocal-vWorld);
  vec3 F=normalize(vNormal);
  F=dot(F,V)<0. ? -F : F;
  vec3 U=abs(F.x)>.78 ? vec3(0,0,1) : vec3(1,0,0);
  vec3 W=normalize(cross(U,F));
  U=cross(F,W);
  vec2 uv=vec2(dot(vWorld,U),dot(vWorld,W));
  vec4 plate=texture2D(metal,uv*vec2(.14,.177));
  vec4 paint=texture2D(metal,uv*vec2(.055,.083)+.167);
  vec4 detail=texture2D(metal,uv*vec2(.49,.81)+.31);
  vec2 variation=(plate.xy-.5)*.76+(detail.xy-.5)*.47;
  variation += vec2(plate.b-detail.b,paint.b-paint.a-.08)*.14;
  vec3 N=normalize(F+U*variation.x+W*variation.y);
  vec3 R=reflect(-V,N);
  vec3 sun=normalize(vec3(-.68,.064,-.731));
  vec3 key=normalize(vec3(-.68,.29,-.731));
  float metalness=plate.b*1.03+detail.b*.46+.21*paint.b;
  float gloss=plate.a*.56+detail.a*.44;
  float lit=shadow(F);
  float incidence=max(0.,dot(N,key))*(.17+.83*lit);
  float fresnel=1.-clamp(dot(N,V),0.,1.);
  float top=clamp(N.y,0.,1.);
  vec3 blue=vec3(.041,.068,.105) + top*vec3(.011,.071,.129);
  vec3 ambient=blue*(.85+.15*lit)+vec3(.096,.133,.181)*max(0.,-N.y);
  vec3 col=ambient+incidence*vec3(.2,.22,.249);
  float glint=max(dot(R,sun),0.);
  float lobe=pow(glint,24.+gloss*64.);
  float point=pow(glint,211.);
  float edge=exp(-abs(R.y-.062)*9.5)*(.18+.82*pow(max(dot(R,sun),0.),4.));
  vec3 reflection=vec3(.28,.369,.497)*edge+vec3(.92,.845,.79)*(lobe*.43+point*.63);
  reflection*=.16+.84*lit;
  col+=reflection*(.62+.76*fresnel)*(.36+gloss);
  col*=metalness*max(.1,vFinish);
  col+=vec3(.15,.21,.3)*pow(fresnel,4.)*(.21+lit*.68);
  col=col/(1.+max(col-.66,0.)*1.38);
  if(vFinish<0.) {
    col = vFinish < -2. ? vec3(.51,.876,1.) : vec3(1.,.755,.431)*(-vFinish);
    col=clamp(col,0.,1.);
  }
  float dist=length(cameraPosition-vWorld);
  float haze=smoothstep(23.,65.,dist)*.52;
  haze+=smoothstep(2.6,7.5,vWorld.y)*smoothstep(7.,37.,dist)*.28;
  haze+=smoothstep(36.,48.,dist)*smoothstep(5.8,10.7,vWorld.z)*.2;
  haze*=1.-.72*smoothstep(.48,.84,V.y);
  col=mix(col,vec3(.234,.346,.504),haze);
  col+=(hash(gl_FragCoord.xy)-.5)*.018;
  gl_FragColor=vec4(col,1.);
}`

// The sun and flagship share an inertial frame. Only one shadow projection
// is needed, even when the observer moves around the ship.
export function finishShip(renderer, assemblies) {
  const group=new THREE.Group()
  const light=new THREE.OrthographicCamera(-21,21,13,-13,.5,89)
  light.position.set(-26,14,-36)
  light.lookAt(6,0,0)
  light.updateMatrixWorld()
  const shadow=new THREE.WebGLRenderTarget(2048,2048)
  shadow.depthTexture=new THREE.DepthTexture(2048,2048)
  const projection=new THREE.Matrix4().multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
  const material=new THREE.ShaderMaterial({
    vertexShader,fragmentShader,side: THREE.DoubleSide,
    uniforms: {
      eyeLocal:{value:new THREE.Vector3()}, metal:{value:plating()}, sunlight:{value:projection}, shadowDepth:{value:shadow.depthTexture}
    }
  })
  const occluder=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false})
  const lightScene=new THREE.Scene()
  const lamps=[]
  for(const [name,k] of Object.entries(assemblies)){
    group.add(k.mesh(name,occluder))
    lamps.push(...k.lights)
  }
  lightScene.add(group)
  function bake(){
    // The baked shadow and plating are ship-local; preserve the pose on context restore.
    const parent=group.parent, position=group.position.clone(), rotation=group.quaternion.clone()
    lightScene.add(group)
    group.position.set(0,0,0)
    group.quaternion.identity()
    for(const part of group.children) part.material=occluder
    renderer.setRenderTarget(shadow)
    renderer.render(lightScene,light)
    renderer.setRenderTarget(null)
    for(const part of group.children) part.material=material
    group.position.copy(position)
    group.quaternion.copy(rotation)
    if(parent && parent!==lightScene) parent.add(group)
  }
  bake()
  const eye=new THREE.Vector3()
  for(const part of group.children) {
    part.onBeforeRender=(_renderer,_scene,camera)=>{
      material.uniforms.eyeLocal.value.copy(group.worldToLocal(camera.getWorldPosition(eye)))
    }
  }
  group.name='天穹级旗舰'
  const halo=makeHalos(lamps)
  return {group,halo,restore:bake}
}

function makeHalos(lamps){
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(lamps.flatMap(l=>l.p),3))
  geometry.setAttribute('size',new THREE.Float32BufferAttribute(lamps.map(l=>l.r),1))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(lamps.flatMap(l=>l.color),3))
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{height:{value:720}},
    vertexShader:`
      attribute float size;
      attribute vec3 color;
      varying vec3 tint;
      uniform float height;
      void main(){
        tint=color;
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=height*projectionMatrix[1][1]*.5*size/(-p.z);
      }`,
    fragmentShader:`
      varying vec3 tint;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float light=max(0.,exp(-d*4.8)-.009)*.51;
        gl_FragColor=vec4(tint,light);
      }`
  })
  return new THREE.Points(geometry,material)
}
