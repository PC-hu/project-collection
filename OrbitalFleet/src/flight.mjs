import * as THREE from 'three'

const X=new THREE.Vector3(1,0,0), Y=new THREE.Vector3(0,1,0), Z=new THREE.Vector3(0,0,1)
const clamp=THREE.MathUtils.clamp
const approach=(current,target,amount)=>current+clamp(target-current,-amount,amount)

// Relative model units; controls are arcade-style, not physical orbital dynamics.
export function createFlight(){
  const position=new THREE.Vector3(), orientation=new THREE.Quaternion()
  const rotation=new THREE.Quaternion(), forward=new THREE.Vector3()
  let throttle=0, speed=0, travelled=0
  function reset(){
    position.set(0,0,0);orientation.identity()
    throttle=0;speed=0;travelled=0
  }
  function step(dt,keys){
    dt=clamp(Number(dt)||0,0,.15)
    if(!dt) return
    const axis=(positive,negative)=>Number(keys.has(positive))-Number(keys.has(negative))
    throttle=clamp(throttle+axis('forward','reverse')*dt*.52,-.25,1)
    if(keys.has('brake')) throttle=0
    const target=throttle*(throttle>0&&keys.has('boost')?100:44)
    speed=approach(speed,target,dt*(keys.has('brake')?68:23))
    const yaw=axis('left','right')*.75*dt
    const pitch=axis('up','down')*.68*dt
    const roll=axis('rollLeft','rollRight')*.85*dt
    orientation.multiply(rotation.setFromAxisAngle(Y,yaw))
      .multiply(rotation.setFromAxisAngle(Z,pitch))
      .multiply(rotation.setFromAxisAngle(X,roll)).normalize()
    forward.copy(X).applyQuaternion(orientation)
    position.addScaledVector(forward,speed*dt)
    travelled+=Math.abs(speed)*dt
  }
  return {position,orientation,reset,step,
    get speed(){return speed},get throttle(){return throttle},get travelled(){return travelled},
    get moving(){return Math.abs(speed)>1e-5 || Math.abs(throttle)>1e-5}}
}
