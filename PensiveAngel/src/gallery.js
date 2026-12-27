import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import fragmentShader from './studio.glsl?raw'

const vertexShader = `
  varying vec3 surfaceColor;
  varying vec3 point;
  varying vec3 direction;
  varying vec2 light;
  void main() {
    point = (modelMatrix * vec4(position, 1.)).xyz;
    surfaceColor = color.rgb;
    light = uv;
    direction = normalize(mat3(modelMatrix)*normal);
    gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
  }
`
// A soft contact shadow with the footprint of the seat and the loose stones.
function shadow() {
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(33, 33),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      float shade(vec2 q, vec2 size, float blur){
        float d = length(max(vec2(0.), abs(q)-size));
        return exp(-d*d/(blur*blur));
      }
      void main(){
        float base = shade(p + vec2(.23, .25), vec2(3.36,2.48), .63);
        float rubble = shade(p + vec2(.12,3.2), vec2(3.45,.65), .86);
        float penumbra = shade(p, vec2(2.65,2.1), 3.45);
        gl_FragColor = vec4(.034, .024, .018, max(base*.58, rubble*.4)+.38*penumbra);
      }`,
    }),
  )
  plane.rotation.x = -Math.PI / 2
  return plane
}

const surfaceDepth = { Skin: 0.105, Stone: 0.52, Relief: 0.41, Linen: 0.15, Feathers: 0.11 }

function studioMaterial(source, finish) {
  const { name, side, metalness, roughness } = source
  return new THREE.ShaderMaterial({
    vertexColors: true,
    side,
    name,
    vertexShader,
    fragmentShader,
    uniforms: {
      finish,
      metal: { value: metalness },
      gloss: { value: 7 + 32 * (1 - roughness) },
      grain: { value: surfaceDepth[name] ?? 0 },
      glow: { value: name === 'Glint' ? 1 : 0 },
    },
  })
}

export async function gallery(canvas, onProgress) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  const scene = new THREE.Scene()
  const tint = { value: 0 }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const materials = new Map()

  async function load(file) {
    const { scene: model } = await loader.loadAsync(import.meta.env.BASE_URL + file, (event) => {
      if (event.total && file === 'motion.glb') onProgress((95 * event.loaded) / event.total)
    })
    model.scale.setScalar(10)
    model.traverse((part) => {
      if (!part.isMesh) return
      const { name } = part.material
      if (!materials.has(name)) materials.set(name, studioMaterial(part.material, tint))
      part.material = materials.get(name)
    })
    model.visible = false
    scene.add(model)
    return model
  }

  scene.add(shadow())
  // A small mesh makes the first view and camera motion responsive.
  const motion = await load('motion.glb').catch(() => null)
  let sculpture = motion ? null : await load('angel.glb')
  return {
    renderer,
    scene,
    async refine() {
      if (!sculpture) sculpture = await load('angel.glb')
    },
    finish(name) {
      tint.value = { paint: 0, plaster: 1, bronze: 2 }[name]
    },
    detail(active) {
      if (sculpture) sculpture.visible = !motion || !active
      if (motion) motion.visible = !sculpture || active
    },
  }
}
