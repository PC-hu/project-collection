import * as THREE from 'three'

// Apply a subtle wide glow to the sliver of sunlight across the hull.
// The smaller mip levels carry the scattered light in one shader pass.
export function optics(renderer) {
  const buffer = new THREE.WebGLRenderTarget(1,1,{
    samples:4,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter
  })
  const draft = new THREE.WebGLRenderTarget(1,1,{
    generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter
  })
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms: {image:{value:buffer.texture}},
    depthTest:false,
    depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main() {
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D image;
      void main(){
        vec3 image0=textureLod(image,coord,0.).rgb;
        vec3 small=textureLod(image,coord,1.15).rgb;
        vec3 local=textureLod(image,coord,3.1).rgb;
        vec3 wide=textureLod(image,coord,5.6).rgb;
        vec3 col=mix(image0,small,.238);
        col+=max(local-.32,0.)*.08 + max(wide-.43,0.)*.083;
        col+=max(wide-col,0.)*.105;
        col*=1.012-.175*dot(coord-.5,coord-.5);
        gl_FragColor=vec4(col,1.);
      }`
  }))
  return function draw(scene,view,halo,reduced,flight=false){
    const {width,height}=renderer.domElement
    // Preserve the full-size target between moves. On a slow GPU use a
    // smaller target only while moving, then resolve the final view at 4x MSAA.
    const target=reduced ? draft : buffer
    const ratio=reduced ? (flight?Math.min(.65,600/width):Math.min(.72,760/width)) : 1
    target.setSize(Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio)))
    halo.material.uniforms.height.value=target.height
    quad.material.uniforms.image.value=target.texture
    renderer.setRenderTarget(target)
    renderer.render(scene,view)
    renderer.setRenderTarget(null)
    renderer.render(quad,camera)
  }
}
