import * as T from 'three'
import { taxi, walker } from '../assets/index.js'
import { Model, random } from '../assets/kit.js'
import { bank, columns } from './layout.js'

function instances(scene, model, count) {
  const mesh = new T.InstancedMesh(model.geometry, model.material, count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.name = model.name
  scene.add(mesh)
  return mesh
}

// Variants share geometry. Animated limbs are instanced separately, not cloned per NPC.
function pedestrians(scene) {
  const src = walker()
  const meshes = src.children.map(limb => instances(scene, limb, 84))
  const body = new T.Object3D(), matrix = new T.Matrix4()
  const rand = random(796)
  const coats = [0x10838a, 0xffbe40, 0x495896, 0xf16549, 0x284556, 0xe0dfda].map(color => new T.Color(color))
  for (const [i, mesh] of meshes.entries()) {
    if (i === 1 || i === 3) continue
    mesh.material = mesh.material.clone()
    mesh.material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor = color.r > .43 && color.b < .021 ? instanceColor : color;
        #endif
      `)
    }
  }
  const people = []
  for (const side of [-1, 1]) {
    for (const line of [bank + 4.6, bank + 11.6, 207.71, 313.13, 346.76, 453.51]) {
      for (let i = -26; i < 26; i++) {
        const z = i * 31 + rand() * 17
        people.push({ x: side * line, z, dir: i % 2 ? 1 : -1, pace: 0.75 + rand() * 0.81, height: 0.795 + rand() * 0.182, color: coats[Math.floor(rand() * coats.length)] })
      }
    }
  }
  return (p, dt, distance) => {
    let count = 0
    for (const npc of people) {
      npc.z += dt * npc.dir * npc.pace
      if (Math.abs(npc.z) > 819) npc.dir = -Math.sign(npc.z)
      if ((p.x - npc.x) ** 2 + (p.z - npc.z) ** 2 > distance ** 2 || count >= 84) continue
      const stride = Math.sin(npc.z * 4.2) * 0.41
      const avoid = Math.max(0, 1 - Math.abs(npc.z - p.z) / 5)
      const separation = (p.mode === 'drive' ? 1.94 : 0.97) - Math.abs(npc.x - p.x)
      const shift = p.y < 3 && separation > 0 ? avoid * separation * Math.sign(npc.x - p.x || 1) : 0
      body.position.set(npc.x + shift, 0.011 + 0.048 * Math.abs(stride), npc.z)
      body.rotation.y = npc.dir === 1 ? Math.PI : 0
      body.scale.setScalar(npc.height)
      body.updateMatrix()
      for (let i = 0; i < meshes.length; i++) {
        const part = src.children[i]
        part.rotation.x = [0, stride, -stride, -stride, stride][i]
        part.updateMatrix()
        meshes[i].setMatrixAt(count, matrix.multiplyMatrices(body.matrix, part.matrix))
        if (i !== 1 && i !== 3) meshes[i].setColorAt(count, npc.color)
      }
      count++
    }
    for (const mesh of meshes) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}

function traffic(scene) {
  const cars = [0x00899d, 0x94363c, 0xffda6c, 0x427abd].map(color => instances(scene, taxi(color), 64))
  const dummy = new T.Object3D()
  const lanes = []
  const rand = random(819)
  for (const side of [-1, 1]) for (const lane of columns) {
    for (const dir of [-1, 1]) {
      const x = lane * side - dir * 6.89
      for (let i = -10; i <= 10; i++) {
        lanes.push({ x, dir, z: i * 81 + rand() * 55, speed: 9.09, model: cars[Math.floor(rand() * cars.length)] })
      }
    }
  }
  return (p, dt, distance) => {
    for (const m of cars) m.count = 0
    for (const car of lanes) {
      const dz = (p.z - car.z) * car.dir
      const approach = p.y < 2.3 && dz > -4 && dz < 14 && Math.abs(car.x - p.x) < 3.4
      car.speed = T.MathUtils.damp(car.speed, approach ? 0 : 9.09, approach ? 6 : 1.38, dt)
      car.z += car.dir * car.speed * dt
      if (car.z > 862) car.z -= 1724
      if (car.z < -862) car.z += 1724
      if ((p.x - car.x) ** 2 + (p.z - car.z) ** 2 > distance ** 2) continue
      const laneChange = p.y < 2.3 && Math.abs(car.x - p.x) < 2.61 ? Math.max(0, 1 - Math.abs(dz) / 12) : 0
      dummy.rotation.y = car.dir > 0 ? Math.PI : 0
      dummy.position.set(car.x + car.dir * 3.92 * laneChange, 0.061, car.z)
      dummy.updateMatrix()
      car.model.setMatrixAt(car.model.count++, dummy.matrix)
    }
    for (const m of cars) m.instanceMatrix.needsUpdate = true
  }
}

function seabirds(scene) {
  const wing = new Model()
  const white = 0xfff7df
  for (const side of [-1, 1]) {
    wing.rod([0, 0, 0], [0.54 * side, 0.233, 0], 0.099, white, 4, 0.047)
    wing.rod([0.54 * side, 0.233, 0], [1.16 * side, 0.032, 0.211], 0.066, 0x344255, 4, 0.009)
  }
  wing.oval(0, 0, 0, 0.124, 0.11, 0.353, white, 6)
  const gulls = instances(scene, wing.mesh('Flock'), 21)
  const dummy = new T.Object3D()
  return time => {
    for (let i = 0; i < 21; i++) {
      const a = time * 0.091 + Math.floor(i / 7) * 2.093 + 0.14 * (i % 7)
      dummy.position.set(Math.cos(a) * 119, 19 + 2 * (i % 4) + 3 * Math.sin(1.59 * a + i), Math.sin(a) * 163 + i % 5 * 6)
      dummy.rotation.set(Math.sin(a + i) * 0.141, Math.PI - a, Math.sin(time * 0.91 + i) * 0.257)
      dummy.updateMatrix()
      gulls.setMatrixAt(i, dummy.matrix)
    }
    gulls.instanceMatrix.needsUpdate = true
  }
}

export function streetLife(scene) {
  const walk = pedestrians(scene), drive = traffic(scene), flock = seabirds(scene)
  return (p, dt, time, level) => {
    walk(p, dt, [43, 78, 106][level])
    drive(p, dt, [123, 226, 317][level])
    flock(time)
  }
}
