import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { paint } from './parts.js';

// GLB uses standard PBR materials. Bake the vertex shader's constant-width
// bevel into positions, so an importing program needs no custom shader.
export async function exportModel(model) {
  const root=new T.Group();
  root.name='Chip structure';
  const metals={};
  for(const [name,[color,roughness,glow]] of Object.entries(paint)){
    const mat=new T.MeshStandardMaterial({
      color,roughness,metalness:glow?.1:(name==='black'||name==='carbon'?.46:.82),
      emissive:glow?color:0,emissiveIntensity:glow?1:0
    });
    mat.name=name;
    metals[name]=mat;
  }
  const tint=new T.Color();
  const vec=new T.Vector3(),delta=new T.Vector3(),scale=new T.Vector3(),pos=new T.Vector3();
  const matrix=new T.Matrix4(),rotation=new T.Quaternion(),norm=new T.Vector3();
  for(const source of [...model.sheets,...model.posts]){
    if(!source.visible)continue;
    const group=new T.Group();
    group.name=source.name;
    group.position.copy(source.position);
    group.scale.copy(source.scale);
    root.add(group);
    const buckets=new Map();
    for(const mesh of source.children){
      const geo=mesh.geometry,{position,finish}=geo.attributes;
      if(!finish)continue;
      for(let i=0;i<mesh.count;i++){
        mesh.getColorAt(i,tint);
        let nearest=Infinity,key;
        for(const [name,mat] of Object.entries(metals)){
          if(Math.abs(mat.roughness-finish.getY(i))>.001)continue;
          const c=mat.color;
          const diff=Math.abs(c.r-tint.r)+Math.abs(c.g-tint.g)+Math.abs(c.b-tint.b);
          if(diff<nearest){key=name;nearest=diff}
        }
        if(!buckets.has(key))buckets.set(key,{count:0,size:0,entries:[]});
        const batch=buckets.get(key);
        batch.count+=position.count;
        batch.size+=geo.index.count;
        batch.entries.push([mesh,i]);
      }
    }
    for(const [key,batch] of buckets){
      const vertices=new Float32Array(batch.count*3);
      const normals=new Float32Array(batch.count*3);
      const indices=batch.count>65535?new Uint32Array(batch.size):new Uint16Array(batch.size);
      let base=0,cursor=0;
      for(const [mesh,i] of batch.entries){
        const g=mesh.geometry,a=g.attributes;
        mesh.getMatrixAt(i,matrix);
        matrix.decompose(pos,rotation,scale);
        const bevel=a.finish.getX(i);
        for(let j=0;j<a.position.count;j++){
          delta.fromBufferAttribute(a.delta,j);
          vec.fromBufferAttribute(a.position,j).multiply(scale).addScaledVector(delta,bevel);
          vec.applyQuaternion(rotation).add(pos).toArray(vertices,(base+j)*3);
          norm.fromBufferAttribute(a.normal,j).applyQuaternion(rotation).toArray(normals,(base+j)*3);
        }
        for(let j=0;j<g.index.count;j++)indices[cursor++]=g.index.array[j]+base;
        base+=a.position.count;
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(vertices,3));
      g.setAttribute('normal',new T.BufferAttribute(normals,3));
      g.setIndex(new T.BufferAttribute(indices,1));
      const obj=new T.Mesh(g,metals[key]);
      obj.name=source.name+' '+key;
      group.add(obj);
    }
  }
  return await new GLTFExporter().parseAsync(root,{binary:true});
}
