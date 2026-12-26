import test from 'node:test'
import assert from 'node:assert/strict'
import { createFlight } from './src/flight.mjs'
const advance=(state,actions,seconds)=>{for(let i=0;i<seconds*60;i++) state.step(1/60,new Set(actions))}
test('the flagship accelerates, steers, brakes and resets',()=>{
  const flight=createFlight()
  advance(flight,['forward'],3)
  assert.ok(flight.speed>35 && flight.position.x>40)
  const x=flight.position.x
  advance(flight,['left'],2)
  assert.ok(flight.position.x>x && flight.position.z < -20)
  assert.ok(Math.abs(flight.orientation.length()-1)<1e-8)
  advance(flight,['brake'],2)
  assert.equal(flight.speed,0)
  assert.equal(flight.throttle,0)
  flight.reset()
  assert.equal(flight.position.length(),0)
  assert.equal(flight.travelled,0)
  assert.equal(flight.orientation.w,1)
  advance(flight,['reverse'],2)
  assert.ok(flight.position.x<0 && flight.speed<0)
})
