import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createIcons, Cog, Clock, Layers, Plus, Minus, Scan, Eye, Pause, Play,
  Info, Maximize, RotateCw, StepForward, X } from 'lucide'
import { Calibre } from './calibre.js'
import { studio } from './metal.js'
import { movement, names } from './model.js'

const $=s=>document.querySelector(s)
const icons={Cog,Clock,Layers,Plus,Minus,Scan,Eye,Pause,Play,Info,Maximize,RotateCw,StepForward,X}
createIcons({icons})
const canvas=$('#stage')
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.1
const scene=new T.Scene()
studio(scene)
const camera=new T.PerspectiveCamera(30,1,.3,500)
const controls=new OrbitControls(camera,canvas)
controls.minDistance=14
controls.maxDistance=210
controls.enableDamping=true
const model=movement(scene)
const watch=new Calibre()
let mode='open', spread=0, speed=1, playing=true, last=performance.now()
function reset() {
  controls.target.set(0,0,0)
  const distance=Math.max(77,73*canvas.clientHeight/canvas.clientWidth)
  const direction=mode==='explode'?[.28,-.91,.53]:mode==='dial'?[0,0,1]:[.19,-.29,1]
  camera.position.set(...direction).setLength(distance*(mode==='explode'?1.25:1))
  controls.update()
  $('#label').hidden=true
}
function resize() {
  const w=canvas.clientWidth,h=canvas.clientHeight
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  renderer.setSize(w,h,false)
  camera.aspect=w/h
  camera.updateProjectionMatrix()
  reset()
}
window.addEventListener('resize',resize)
resize()
function play(value) {
  playing=value
  $('#play').innerHTML='<i data-lucide="'+(value?'pause':'play')+'"></i>'
  $('#play').ariaLabel=value?'暂停':'继续'
  createIcons({icons})
}
$('#play').onclick=()=>play(!playing)
$('#step').onclick=()=>{play(false);watch.step()}
$('#wind').onclick=()=>watch.wind()
$('#info').onclick=()=>$('dialog').showModal()
$('#screen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('#reset').onclick=reset
$('#hide').onclick=()=>{
  model.bridge.visible=!model.bridge.visible
  $('#hide').classList.toggle('active',!model.bridge.visible)
}
for(const [id,factor] of [['in',.76],['out',1.31]]) {
  $('#'+id).onclick=()=>camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
}
function choose(attribute,fn) {
  const buttons=document.querySelectorAll('[data-'+attribute+']')
  for(const b of buttons) b.onclick=()=>{
    for(const item of buttons) item.classList.toggle('active',item===b)
    fn(b.dataset[attribute])
  }
}
choose('speed',value=>speed=Number(value))
choose('mode',value=>{mode=value;reset()})
const pick=new T.Raycaster()
let origin
canvas.addEventListener('pointerdown',e=>{ origin=[e.clientX,e.clientY];$('#label').hidden=true })
canvas.addEventListener('pointerup',e=>{
  if(!origin||Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>5) return
  const rect=canvas.getBoundingClientRect()
  pick.setFromCamera({x:(e.clientX-rect.x)*2/rect.width-1,y:1-(e.clientY-rect.y)*2/rect.height},camera)
  const objects=[]
  model.root.traverseVisible(o=>{if(o.isMesh) objects.push(o)})
  let obj=pick.intersectObjects(objects,false)[0]?.object
  while(obj&&!obj.userData.part) obj=obj.parent
  if(!obj)return
  const label=$('#label')
  label.textContent=names[obj.userData.part]
  label.hidden=false
  label.style.left=Math.min(innerWidth-90,Math.max(90,e.clientX))+'px'
  label.style.top=Math.max(70,e.clientY-16)+'px'
})
const pad=n=>String(n).padStart(2,'0')
function frame(now){
  const delta=Math.max(0,(now-last)/1000)
  last=now
  if(playing) watch.advance(delta*speed)
  const state=watch.sample()
  spread+=((mode==='explode'?5:0)-spread)*(1-Math.exp(-delta*7))
  model.face.visible=mode==='dial'
  model.update(state,spread)
  controls.update()
  renderer.render(scene,camera)
  const t=Math.floor(state.time)
  $('time').textContent=[Math.floor(t/3600)%12||12,Math.floor(t/60)%60,t%60].map(pad).join(':')
  $('#status').textContent=!watch.stock?'待上链':playing?'运行中':'已暂停'
  $('#hours').textContent=(36*state.reserve).toFixed(1)+' h'
  $('#charge').style.width=state.reserve*100+'%'
  $('#wind').disabled=state.reserve===1
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
