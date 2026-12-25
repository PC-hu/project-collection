import test from 'node:test';import assert from 'node:assert/strict';import {Sim,targets,coverage,bodyClear,house}from'./nav.mjs';
test('all named targets reachable in the true scene',()=>{for(const [name,x,y]of targets)assert(bodyClear(house(),x+.5,y+.5),name)});
test('discover and visit a bedroom without collision',()=>{const s=new Sim();s.go(14,9,'卧室');for(let i=0;i<9000&&s.mode!=='idle';i++)s.tick();assert.equal(s.mode,'idle');assert.match(s.status,/已到达/);assert.equal(s.blocked,0);assert(coverage(s.truth,s.map)>.3)});
