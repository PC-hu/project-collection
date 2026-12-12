import * as T from 'three';
import { createViewer } from '@collection/three-kit';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const el = id => document.getElementById(id);
const canvas = el('stage');
const views = [...document.querySelectorAll('[data-view]')];
const swatches = [...document.querySelectorAll('[data-paint]')];
const rad = Math.PI/180;
const presets = [[-43,13.6,8.35],[0,4.5,8.6],[43,13.6,8.35],[0,89.99,8.9]];
const centre = new T.Vector3(0,.465,0);

function reportError(reason) {
    console.warn(reason);
    document.body.className='failed';
    el('notice').hidden=false;
    el('notice').textContent='暂时无法显示三维模型，请使用支持 WebGL 2 的浏览器打开。';
    const still = el('fallback');
    if (still.dataset.uri) {
        still.src=still.dataset.uri;
        still.hidden=false;
    }
}

function readModel() {
    if (el('car').dataset.src) return new GLTFLoader().loadAsync(el('car').dataset.src);
    const encoded=el('car').textContent.trim();
    const data=new Uint8Array((encoded.length/4*3) - (encoded.endsWith('==')?2:encoded.endsWith('=')?1:0));
    const chunk=32768;
    for(let i=0;i<encoded.length;i+=chunk){
        const bytes=atob(encoded.slice(i,i+chunk));
        const k=i*3/4;
        for(let j=0;j<bytes.length;j++) data[k+j]=bytes.charCodeAt(j);
    }
    el('car').remove();
    return new GLTFLoader().parseAsync(data.buffer,'');
}

function studio(scene, renderer) {
    const room=new RoomEnvironment();
    const geometry=new T.BoxGeometry(1,1,1);
    // The room's side reflectors are wide, continuous strips, for flowing coachwork highlights.
    const [lamp,enclosure,blocks,...panels]=room.children;
    blocks.visible=false;
    lamp.intensity=870;
    enclosure.material.color.set(0xcdced0);
    const panel=(mesh,xyz,dimensions,strength,colour=0xffffff)=>{
        mesh.position.set(...xyz);
        mesh.scale.set(...dimensions);
        mesh.material.emissive.set(colour);
        mesh.material.emissiveIntensity=strength;
    };
    panel(panels[0],[-16,5.3,5.8],[.2,2.2,15.5],5.2,0xfff9ed);
    panel(panels[1],[-16,10.0,-8.5],[.2,3.2,8.8],3.4);
    panel(panels[2],[14.9,6,-1],[.2,2.4,19],3.5,0xf4f8ff);
    panel(panels[3],[-1.8,9.1,14.52],[20,3.5,.2],5.6);
    panel(panels[4],[2.5,7.4,-13.2],[20,3.0,.2],7.6,0xfffbf7);
    panel(panels[5],[.0,15,-3],[21,.2,7.2],2.95);
    function addBlock(position,size,strength) {
        const m=new T.Mesh(geometry,new T.MeshBasicMaterial({color:new T.Color(strength,strength,strength)}));
        m.position.set(...position);m.scale.set(...size);room.add(m);
        return m;
    }
    addBlock([0,-.45,0],[28,.05,28],.14);
    for(const sign of [-1,1]) {
        addBlock([0,.8,sign*12.0],[27,2.2,.04],.065);
        addBlock([sign*12.9,1.45,0],[.05,3.9,25],.11);
        addBlock([0,3.1,sign*12.1],[25,1.3,.2],1.15);
    }
    addBlock([-2.8,10,6.5],[18,.15,3.4],2.6).rotation.y=.1;
    addBlock([5.7,11,-4.5],[14,.12,1.3],1.5).rotation.y=.06;
    const pmrem=new T.PMREMGenerator(renderer);
    scene.environment=pmrem.fromScene(room,.015,.075,70,{size:256}).texture;
    scene.environmentIntensity=.83;
    scene.environmentRotation.y=.14;
    pmrem.dispose();room.dispose();
    const key=new T.DirectionalLight(0xfffbf3,1.25);
    key.position.set(-4,7,3.9);key.castShadow=true;
    key.shadow.mapSize.set(2048,2048);
    Object.assign(key.shadow.camera,{left:-2.8,right:2.8,top:2.8,bottom:-2.8,near:5,far:14});
    key.shadow.normalBias=.0032;key.shadow.bias=-.00008;
    scene.add(key);
    const rim=new T.DirectionalLight(0xe8f3ff,.82);
    rim.position.set(2.1,2.3,-3.5);scene.add(rim);
    scene.add(new T.HemisphereLight(0xe9f5ff,0xffefe7,.19));
}

function groundShadow(){
    // Layered soft occlusion under the chassis and the four individual tyre contact patches.
    const w=768,h=480,W=8,H=5;
    const pixels=new Uint8Array(w*h*4);
    const plume=(x,z,a,b,p)=>Math.exp(-(Math.abs(x/a)**p+Math.abs(z/b)**p));
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
        const x=W*((i+.5)/w-.5),z=H*((j+.5)/h-.5),az=Math.abs(z);
        const dx=Math.abs(x)-1.34,dz=az-(x<0?.831:.836);
        const alpha=1-(1-.25*plume(x-.07,z+.07,2.45,1.18,2.6))*
            (1-.41*plume(x,z,2.21,.94,5))*
            (1-.69*plume(x,z,2.06,.789,7))*
            (1-.61*plume(dx,dz,.287,.211,2))*
            (1-.94*plume(dx,dz,.109,x<0?.125:.144,3.4));
        const k=(j*w+i)*4;
        pixels[k]=pixels[k+1]=pixels[k+2]=255;
        pixels[k+3]=Math.round(255*alpha);
    }
    const tex=new T.DataTexture(pixels,w,h,T.RGBAFormat);
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;tex.needsUpdate=true;
    const shadow=new T.Mesh(new T.PlaneGeometry(W,H),new T.MeshBasicMaterial({
        map:tex,color:0x070d10,transparent:true,depthWrite:false,toneMapped:false
    }));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=-.001;
    return shadow;
}

async function start(){
    const viewer=createViewer(canvas,{
        fov:26,near:.046,far:100,exposure:1.04,spinButton:el('turn'),
        orbit:{
            enableDamping:true,dampingFactor:.103,autoRotateSpeed:1.5,
            minDistance:2.62,maxDistance:19,minPolarAngle:.0001,maxPolarAngle:89*rad,
            maxTargetRadius:2.7,zoomSpeed:.76,panSpeed:.8,
        },
        onInteract:()=>mark(-1),
        onSpin:active=>{if(active)mark(-1)},
        onReady(){
            document.body.className='ready';
            el('notice').hidden=true;
        },
        onError:reportError,
    });
    const {renderer,scene,camera,controls,redraw}=viewer;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    controls.cursor.copy(centre);
    const resolution=()=>{
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(!w||!h)return;
        viewer.resize();
        const minH=h<=520?3.97:3.26;
        const minW=w<560?5.25:5.91;
        camera.fov=2*Math.atan(Math.max(minH,minW/camera.aspect)/(2*8.35))/rad;
        camera.updateProjectionMatrix();
        controls.rotateSpeed=Math.min(.84,.74*h/w+0.15);
    };
    const loading=readModel();
    studio(scene,renderer);
    scene.add(groundShadow());
    const model=(await loading).scene;
    const paints=new Map();
    model.traverse(o=>{
        if(!o.isMesh)return;
        o.castShadow=true;
        o.receiveShadow=true;
        for(const mat of [o.material].flat()){
            if (/Duct |Sill graphite|Aero |Seals |Shadow chrome|Glass |Ceramic |Optics |Rubber/.test(mat.name)) {
                mat.envMap=scene.environment;
                mat.envMapRotation.y=scene.environmentRotation.y;
                mat.envMapIntensity=/Duct /.test(mat.name)?.042:/Aero |Sill graphite/.test(mat.name)?.22:/Shadow chrome|Seals |Rubber/.test(mat.name)?.27:/Optics /.test(mat.name)?.36:.49;
            }
            if(/tidal turquoise/i.test(mat.name)) paints.set(mat,mat.color.clone());
        }
    });
    if(!paints.size) document.querySelector('.colors').hidden=true;
    scene.add(model);
    renderer.shadowMap.needsUpdate=true;
    function mark(index) {
        views.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
    }
    function toView(index,instant=false){
        const [yaw,pitch,distance]=presets[index];
        viewer.setView({target:centre,yaw,pitch,distance},instant?0:630);
        mark(index);
    }
    window.addEventListener('resize',resolution);
    swatches.forEach(button=>button.addEventListener('click',()=>{
        for(const [paint,original] of paints) paint.color.set(button.dataset.paint||original);
        el('tone').textContent=button.title;
        swatches.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
        redraw();
    }));
    views.forEach((button,i)=>button.addEventListener('click',()=>toView(i)));
    el('reset').addEventListener('click',()=>toView(0));
    window.addEventListener('keydown',event=>{
        if(document.querySelector('dialog[open]')||event.ctrlKey||event.metaKey||event.altKey)return;
        if(event.key==='Escape'||event.key==='Home')toView(0);
        if(/^[1-4]$/.test(event.key))toView(Number(event.key)-1);
    });
    resolution();
    toView(0,true);
}

requestAnimationFrame(()=>requestAnimationFrame(()=>start().catch(reportError)));
