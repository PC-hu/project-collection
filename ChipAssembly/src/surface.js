import {heights} from './cavity.js';
import * as T from 'three';

// One repeatable noise field for the grain and machining marks of all the alloys.
function millTexture() {
  const n=256, pixels=new Uint8Array(n*n*4);
  let seed=134;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24);
  for(let y=0;y<n;y++){
    let a=noise(),b=noise();
    for(let x=0;x<n;x++){
      const i=(y*n+x)*4;
      if(x%24===0) a=noise();
      pixels[i]=noise(); pixels[i+1]=(a+b)*.5; pixels[i+2]=noise(); pixels[i+3]=255;
    }
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

export const surface=new T.ShaderMaterial({
  uniforms:{
    mill:{value:millTexture()},
    relief:{value:heights},section:{value:0},
    planes:{value:new T.Vector4(-2.4,-.8,.8,2.4)},
    isolated:{value:0},
  },
  vertexShader:`
    attribute vec4 finish;
    attribute vec3 delta;
    varying vec3 N, P, base, material;
    varying vec2 brush;
    void main(){
      mat3 A=mat3(instanceMatrix);
      vec3 scale=vec3(length(A[0]),length(A[1]),length(A[2]));
      mat3 rot=mat3(A[0]/scale.x,A[1]/scale.y,A[2]/scale.z);
      vec3 local=position*scale+delta*finish.x;
      vec4 w=modelMatrix*vec4(rot*local+instanceMatrix[3].xyz,1.);
      P=w.xyz;
      N=normalize(rot*normal);
      base=instanceColor;
      material=finish.yzw;
      brush=vec2(local.x+.42*local.y,local.z+local.y)+instanceMatrix[3].xz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }
  `,
  fragmentShader:`
    varying vec3 N, P, base, material;
    varying vec2 brush;
    uniform sampler2D mill, relief;
    uniform int section;
    uniform vec4 planes;
    uniform float isolated;
    float sq(float v){return v*v;}
    float panel(float x,float w,float softness){
      return 1.-smoothstep(max(0.,w-softness),w+softness,abs(x));
    }
    // Window, white cards and softboxes in a dark photographic studio.
    // Evaluate in world space so that reflections move with the viewer.
    vec3 studio(vec3 r, float rough){
      float q=rough*rough;
      vec3 cool=vec3(.66,.81,1.);
      vec3 sky=mix(vec3(.14,.13,.116),vec3(.42,.52,.68),smoothstep(-.12,.75,r.y));
      sky*=.35+.65*smoothstep(.11,.42,abs(r.y));
      float f=panel(r.x+.26*r.z+.61,.105,.052+q*1.44)*smoothstep(.02,.45,r.y);
      sky+=cool*(f*1.75);
      sky+=vec3(1.04,1.04,1.)*panel(r.x-.18*r.z+.67,.063,.012+q*1.4)*panel(r.y-.45,.39,.04+q);
      sky+=vec3(1.1,.91,.66)*panel(r.y+.30,.14,.02+q*1.6)*smoothstep(-.25,.42,r.x)*1.45;
      sky+=vec3(.49,.67,1.)*panel(r.y-.02,.085,.02+q*1.3)*(.9-.85*r.x);
      sky+=vec3(1.05,1.06,1.1)*panel(r.y-.79,.115,.055+q*1.1)*2.;
      sky+=cool*3.1*panel(r.z-.46,.055,.015+q*1.9)*panel(r.y,.56,.04+q);
      sky+=vec3(1.,.93,.87)*2.3*panel(r.z+.85,.048,.025+q*1.4)*panel(r.x-.47,.39,.05+q);
      return sky;
    }
    float ceiling(float y) {
      return y>P.y+.015?y-P.y:20.;
    }
    void main(){
      vec3 v=normalize(cameraPosition-P), n=normalize(N);
      vec3 marks=texture2D(mill,brush*vec2(.31,1.98)).rgb-.5;
      vec3 grain=texture2D(mill,brush*vec2(.044,.53)).rgb-.5;
      float rough=material.x+(grain.g+marks.g*.5)*.063;
      float ndv=max(dot(n,v),0.);
      float edge=max(abs(P.x),abs(P.z));
      float up=min(ceiling(planes.y-.148),min(ceiling(planes.z-.36),ceiling(planes.w-.21)));
      float exposure=1.;
      if(isolated<.5&&up<10.&&P.y<planes.w-.11) {
        float rim=6.03-edge;
        exposure=.042+.83*smoothstep(-.02,1.75,up)*exp(-max(.0,rim)*1.4)+.48*smoothstep(-.28,.04,-rim);
        exposure+=.06*smoothstep(.04,.82,up);
        exposure=clamp(exposure,.047,1.);
      }
      vec3 refl=reflect(-v,n);
      vec3 card=studio(normalize(refl+vec3(P.x*.072,P.y*.049,P.z*.074)),rough);
      vec3 L=normalize(vec3(-.56,.81,.23));
      vec3 R=normalize(vec3(.33,.54,-.82));
      vec3 warm=normalize(vec3(.94,.06,.42));
      float a=max(dot(n,L),0.);
      float b=max(dot(n,R),0.);
      float c=max(dot(n,warm),0.);
      vec3 fill=vec3(.25,.285,.345)+vec3(.93,1.05,1.15)*a+vec3(.59,.83,1.23)*b+vec3(.95,.78,.61)*c;
      vec3 albedo=base;
      // Shallow grazing light from behind the array and the lower return card.
      float back=smoothstep(-5.,5.,-P.x-P.z*.4);
      float shade= .62+.38*back;
      float lid=isolated>.5||P.y>planes.w-.2?1.:0.;
      if (lid>.5){
        card*=.63+.46*back;
        shade*=.65+.35*smoothstep(.001,.22,abs(P.y-planes.w));
      }
      if(abs(n.y)<.95) shade*=1.49;
      if(section<0) {
        shade*=1.52;
        exposure=pow(exposure,.80);
        card+=vec3(1.,.91,.68)*.37*panel(refl.y+.37,.068,.093);
      }
      if(section>=0){
        float h=P.y-planes[section];
        if(h>-.01){
          vec2 uv=(P.xz+n.xz*.052)/12.2+.5;
          float height=(h+.008)*2.3137;
          float d1=textureLod(relief,uv,2.3)[section]-height;
          float d2=textureLod(relief,uv,3.9)[section]-height;
          float d3=textureLod(relief,uv+vec2(-.008,.002),3.1)[section]-height;
          float ao=1.-.48*smoothstep(.003,.083,d1)-.30*smoothstep(.0,.14,d2);
          ao*=1.-.44*smoothstep(.06,.18,d3);
          shade*=max(.2,ao);
        }
      }
      exposure*=shade;
      float f=pow(clamp(1.-ndv,0.,1.),4.);
      vec3 conductor=mix(albedo,vec3(1.),.009+.22*f);
      vec3 col=albedo*fill*.122+card*conductor*(1.15-rough*.78);
      float glint=pow(max(dot(refl,L),.0),56.)*2.+pow(max(dot(refl,R),.0),46.)*2.8;
      col+=glint*conductor;
      col+=pow(max(0.,1.-abs(n.y-.707)),16.)*vec3(.36,.46,.59)*(.37+back)*(.4+conductor);
      col+=vec3(.53,.7,1.)*pow(max(.0,dot(refl,normalize(vec3(-.52,.43,-.72)))),1250.)*.85;
      col*=exposure*(1.+(marks.r*.56+marks.g+grain.g*.58)*material.z);
      col+=material.y*base;
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
