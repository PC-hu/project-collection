// A reduced version for the duration of a gesture on software-only WebGL.
// Keep the same instance transforms and colours. Ignore the smallest details.
import * as T from 'three';
const material=new T.ShaderMaterial({
  vertexShader:`
    varying vec3 rgb;
    void main(){
      vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
      mat3 rot=mat3(instanceMatrix);
      vec3 n=normalize(mat3(normalize(rot[0]),normalize(rot[1]),normalize(rot[2]))*normal);
      vec3 eye=normalize(cameraPosition-p.xyz);
      float top=clamp(n.y,0.,1.);
      float spec=pow(max(dot(reflect(-eye,n),normalize(vec3(-.5,.45,-.72))),0.),18.);
      float ao=.37+.56*smoothstep(3.9,6.,max(abs(p.x),abs(p.z)));
      if(p.y>1.3)ao=.92;
      rgb=instanceColor*ao*(vec3(.36,.4,.48)+vec3(.48,.58,.72)*top+.85*spec);
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader:`
    varying vec3 rgb;
    void main(){
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`
});
export function motionModels(sets){
  const box=new T.BoxGeometry();
  const rod=new T.CylinderGeometry(.5,.5,1,6,1,true);
  const m=new T.Matrix4(),color=new T.Color();
  for(let k=0;k<sets.length;k++){
    const group=sets[k],pins=k>3;
    const packed=[];
    const original=group.children.slice();
    for(const mesh of original){
      const geo=mesh.geometry;
      geo.computeBoundingBox();
      const ext=geo.boundingBox.getSize(new T.Vector3());
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,m);
        const e=m.elements;
        const w=Math.hypot(e[0],e[2])*ext.x, h=e[5]*ext.y, d=Math.hypot(e[8],e[10])*ext.z;
        if(pins?h<.45:w*d<([.09,.052,.032,.04][k]))continue;
        if(!pins&&e[13]<-.02&&w*d<1.3)continue;
        if(k===0&&e[13]>0&&w*d>.07&&w*d<1&&i%2===0)continue;
        mesh.getColorAt(i,color);
        packed.push([m.clone().scale(ext),color.clone()]);
      }
    }
    const compact=new T.InstancedMesh(pins?rod:box,material,packed.length);
    compact.frustumCulled=false;
    packed.forEach(([matrix,c],i)=>{compact.setMatrixAt(i,matrix);compact.setColorAt(i,c)});
    compact.visible=false;
    group.add(compact);
    group.userData.swap=fast=>{
      if(compact.visible===fast)return;
      compact.visible=fast;
      for(const m of original)m.visible=!fast;
    };
  }
  return fast=>{for(const s of sets)s.userData.swap(fast)};
}
