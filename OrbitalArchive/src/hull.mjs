import * as THREE from 'three';

const turn = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function polar(x, a, r, t = 0) {
  return [x, Math.cos(a) * r - Math.sin(a) * t, Math.sin(a) * r + Math.cos(a) * t];
}

// Separate faces preserve the machined edges when meshes get merged for delivery.
function surface(faces) {
  const xyz = [];
  const indices = [];
  for (const face of faces) {
    const index = xyz.length / 3;
    for (const point of face) xyz.push(...point);
    for (let i = 1; i + 1 < face.length; i++) indices.push(index, index + i, index + i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(xyz.length / 3 * 2).fill(0), 2));
  return geometry;
}

export function buildHull(k) {
  const skin = (mat, faces) => k.add(surface(faces), mat);

  // The angle of each panel is the normal through the middle of one facet.
  function band(mat, x1, x2, r1, r2, sides, angle = 0, offsetY = 0, offsetZ = 0) {
    const faces = [];
    function ringPoint(x, a, r) {
      const p = polar(x, a, r);
      return [p[0], p[1] + offsetY, p[2] + offsetZ];
    }
    for (let i = 0; i < sides; i++) {
      const a = angle + (i - 0.5) * turn / sides;
      const b = a + turn / sides;
      faces.push([ringPoint(x1, a, r1), ringPoint(x1, b, r1), ringPoint(x2, b, r2), ringPoint(x2, a, r2)]);
    }
    skin(mat, faces);
  }

  function shell(profile, sides) {
    profile.slice(1).forEach(([x, radius, mat], i) => {
      const [lastX, lastRadius] = profile[i];
      band(mat, lastX, x, lastRadius, radius, sides);
    });
  }

  // Each armor plate has a tapered shoulder, an undercut edge, and clipped corners.
  function panel(mat, x1, x2, a, r1, r2, w1, w2, h = 0.03, sideways = 0) {
    const extent = x2 - x1;
    if (extent <= 0 || w1 <= 0 || w2 <= 0) return;
    const clipX = Math.min(extent * 0.18, 0.095, (w1 + w2) * 0.32);
    const clipW = Math.min(w1, w2) * 0.32;
    const bevel = Math.min(0.013, h * 0.42, w1 * 0.13, extent * 0.1);
    function outline(inset, layer) {
      const left = x1 + inset;
      const right = x2 - inset;
      const span = right - left;
      const corners = [
        [left, -w1 + clipW + inset], [left + clipX, -w1 + inset],
        [right - clipX, -w2 + inset], [right, -w2 + clipW + inset],
        [right, w2 - clipW - inset], [right - clipX, w2 - inset],
        [left + clipX, w1 - inset], [left, w1 - clipW - inset],
      ];
      return corners.map(([x, t]) => polar(x, a, r1 + (r2 - r1) * (x - left) / span + layer, t + sideways));
    }
    const bottom = outline(0, -0.009);
    const shoulder = outline(0, h - bevel);
    const top = outline(bevel, h);
    const faces = [[...top].reverse()];
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      faces.push([bottom[i], bottom[j], shoulder[j], shoulder[i]].reverse());
      faces.push([shoulder[i], shoulder[j], top[j], top[i]].reverse());
    }
    skin(mat, faces);
  }

  function rib(mat, x, radius, width, rise, sides) {
    band(mat, x - width / 2, x - width * 0.29, radius, radius + rise, sides);
    band(mat, x - width * 0.29, x + width * 0.29, radius + rise, radius + rise, sides);
    band(mat, x + width * 0.29, x + width / 2, radius + rise, radius, sides);
  }

  function pipe(mat, points, radius, segments = 7) {
    for (let i = 1; i < points.length; i++) k.beam(mat, points[i - 1], points[i], radius, segments);
  }

  function cylinderAxial(mat, x1, x2, a, radiusFromCenter, rodRadius, segments = 8, tangent = 0) {
    k.beam(mat, polar(x1, a, radiusFromCenter, tangent), polar(x2, a, radiusFromCenter, tangent), rodRadius, segments);
  }

  function tileCourse(x1, x2, r1, r2, sides, mat, height, style = 0) {
    const apothem = Math.cos(Math.PI / sides), width = Math.sin(Math.PI / sides);
    for (let i = 0; i < sides; i++) {
      const a = i * turn / sides;
      const shade = style && (i + style) % 7 === 0 ? 'light' : mat;
      panel(shade, x1, x2, a, r1 * apothem, r2 * apothem, r1 * width * 0.93, r2 * width * 0.93, height);
    }
  }

  // The aft spine shows the compression drums and repeated service-cable runs between rings.
  shell([
    [-11.22, .56], [-11.10, .62, 'dark'], [-10.76, .59, 'recess'],
    [-10.52, .47, 'armor'], [-9.78, .41, 'dark'], [-9.64, .44, 'trim'],
    [-8.70, .37, 'recess'], [-8.48, .46, 'armor'], [-7.75, .43, 'dark'],
    [-7.52, .54, 'trim'], [-7.16, .59, 'armor'], [-6.72, .56, 'recess'],
    [-6.41, .41, 'dark'], [-5.35, .4, 'recess'], [-5.05, .52, 'armor'],
    [-4.78, .57, 'dark'], [-4.15, .56, 'armor'], [-3.78, .59, 'dark'],
    [-3.43, .67, 'armor'], [-2.94, .73, 'recess'], [-2.54, .79, 'armor'],
    [-2.27, .84, 'dark'],
  ], 12);

  for (const [x, r, w, h] of [
    [-11.05,.63,.11,.045],[-10.72,.60,.13,.065],[-9.8,.43,.11,.055],[-8.58,.46,.13,.045],
    [-7.47,.56,.18,.045],[-6.78,.56,.16,.065],[-6.40,.44,.11,.045],[-5.36,.42,.1,.055],
    [-4.91,.56,.16,.075],[-3.77,.6,.10,.06],[-3.02,.73,.10,.04],[-2.48,.8,.13,.055],
  ]) rib('armor', x, r, w, h, 16);

  for (const [x1, x2, r1, r2] of [
    [-10.53,-9.87,.47,.42],[-9.54,-8.75,.44,.38],[-8.44,-7.77,.46,.43],
    [-7.4,-7.08,.59,.60],[-6.61,-6.43,.51,.43],[-5.27,-5.05,.44,.53],
    [-4.74,-4.27,.57,.57],[-4.20,-3.86,.57,.59],[-3.42,-3.05,.67,.72],[-2.89,-2.60,.73,.78],
  ]) tileCourse(x1,x2,r1,r2,12,'armor',.03);

  for (let i = 0; i < 8; i++) {
    const a = (i + .35) * turn / 8;
    for (const [start, end, r1, r2] of [[-10.47,-8.55,.48,.46],[-8.35,-7.38,.46,.59],[-6.75,-5.02,.55,.52],[-4.80,-2.55,.59,.8]]) {
      for (const offset of [-.045,.045]) {
        pipe(i % 3 === 0 ? 'trim' : 'dark', [
          polar(start,a,r1,offset), polar(start+.12,a,r1+.055,offset),
          polar(end-.12,a,r2+.055,offset), polar(end,a,r2,offset)
        ], .025);
      }
      const x = (start+end)/2;
      panel('light',x-.045,x+.045,a,(r1+r2)/2+.052,(r1+r2)/2+.052,.08,.08,.024);
    }
    for (let j = 0; j < 4; j++) {
      const x = -6.38 + j*.245;
      const b = a + .23;
      k.beam('armor', polar(x,a,.48), polar(x+.22,b,.47), .025, 6);
    }
  }

  // Recessed multi-bell drive cluster, visible through the rear ring on reversal.
  band('dark', -11.24, -11.23, .01, .56, 20);
  for (let i = -1; i < 6; i++) {
    const center = i < 0;
    const a = i * turn / 6;
    const y = center ? 0 : Math.cos(a)*.365, z = center ? 0 : Math.sin(a)*.365;
    const size = center ? .245 : .17;
    const exit = center ? -11.77 : -11.61;
    for (const [x1,x2,r1,r2,m] of [
      [-11.24, -11.34, .62, .6, 'dark'],[-11.34,exit+.07,.6,.98,'armor'],
      [exit+.07,exit,1,1.02,'trim'],[exit,exit+.01,1.02,.83,'dark'],
      [exit+.01,exit+.16,.83,.44,'recess'],[exit+.16,exit+.165,.44,.36,'blue'],
      [exit+.165,exit+.17,.36,.005,'dark'],
    ]) {
      // Winding follows increasing X on outer walls and decreasing X on the inner lip.
      band(m, x2, x1, r2*size, r1*size, 16, 0, y, z);
    }
  }

  // The cut back between the armored drum and longitudinal radiator banks defines the main silhouette.
  shell([
    [-2.3,.83],[-2.07,.94,'dark'],[-1.76,1.045,'armor'],[-1.33,1.095,'recess'],
    [-.89,1.11,'dark'],[-.36,1.12,'armor'],[.05,1.065,'dark'],[.28,.92,'armor'],
    [.73,.87,'recess'],[1.68,.835,'recess'],[2.45,.81,'dark'],[2.89,.88,'recess'],
    [3.16,.89,'dark'],[3.53,.83,'armor'],[3.81,.71,'dark'],[4.17,.64,'recess'],
    [4.30,.49,'armor'],[4.39,.33,'dark'],
  ], 12);
  for (const [x1,x2,r1,r2] of [
    [-2.24,-2.08,.85,.94],[-2.045,-1.78,.95,1.045],[-1.735,-1.38,1.05,1.095],
    [-1.31,-.925,1.095,1.11],[-.86,-.395,1.11,1.12],[-.36,-.06,1.12,1.08],
    [-.029,.20,1.08,.973],
  ]) tileCourse(x1,x2,r1,r2,12,'armor',.041,Math.round((x1+3)*19));

  for (const [x,r,w,h] of [[-2.07,.94,.055,.033],[-1.36,1.095,.075,.052],[-.89,1.11,.065,.032],[-.36,1.12,.055,.03],[2.87,.89,.08,.043],[4.15,.64,.07,.045]]) {
    rib('dark',x,r,w,h,24);
  }
  for (let i = 0; i < 12; i++) {
    const a = i*turn/12;
    const drift = i%2 ? .13 : 0;
    // Small inspection doors and paired edge fasteners around the octagonal pressure drum.
    panel(i%4===0?'light':'dark',-1.22,-.99,a,1.105,1.108,.137,.137,.02,drift-.06);
    panel('armor',-.76,-.51,a,1.122,1.125,.17,.17,.022);
    for (const x of [-1.25,-.47]) {
      for (const t of [-.218,.218]) k.beam('trim',polar(x,a,1.104,t),polar(x,a,1.126,t),.014,6);
    }
    if (i%3===1) panel('orange',-1.79,-1.72,a,1.059,1.066,.082,.082,.02);
    // A deep dark gutter sits between each pair of armored longitudinal sills.
    panel('dark',.04,2.74,a,1.026,.832,.177,.148,.064);
    for (const t of [-.144,.144]) {
      pipe(i%3?'armor':'trim',[
        polar(-.09,a,1.064,t),polar(.24,a,1.059,t),polar(.50,a,1.034,t),
        polar(2.28,a,.918,t),polar(2.64,a,.921,t),polar(2.91,a,.891,t),
      ],.032);
    }
    for (let j = 0; j < 12; j++) {
      const x = .34+j*.155;
      const r = 1.075-(x-.33)*.071;
      // Slanted louvres leave dark air gaps at the base.
      k.beam('armor',polar(x,a,r,-.093),polar(x+.038,a,r,.093),.021,5);
    }
    for (const j of [0,1,2]) {
      const x = .36+j*.72;
      panel(j===1 && i%4===0?'light':'armor',x,x+.28,a,1.066-(x-.3)*.065,1.049-(x-.3)*.065,.033,.033,.046,.19);
    }
    // Paired plumbing lines droop down into the next angular bay.
    const b = a+turn/24;
    for (const t of [-.045,.045]) {
      pipe(i%4===1?'brass':'trim',[
        polar(-.13,b,1.103,t),polar(.20,b,1.005,t),polar(.45,b,.964,t),
        polar(2.30,b,.872,t),polar(2.76,b,.891,t),polar(2.92,b,.914,t),
      ],.021,6);
    }
  }

  // Six stand-off fairings break up the reactor's barrel and frame its inset status lights.
  for (let i = 0; i < 6; i++) {
    const a = i*turn/6 + turn/24;
    panel('dark',2.39,2.83,a,.84,.92,.15,.27,.086);
    panel('armor',2.74,3.20,a,.917,.954,.255,.28,.085);
    panel('dark',3.16,3.53,a,.964,.90,.278,.24,.078);
    panel('armor',3.51,3.91,a,.90,.755,.24,.159,.08);
    panel('dark',3.87,4.16,a,.763,.661,.145,.065,.055);
    panel('recess',3.180,3.415,a,1.043,1.001,.185,.163,.019);
    panel('cyan',3.216,3.38,a,1.061,1.031,.13,.128,.014);
    for (const t of [-.059,.059]) {
      pipe('dark',[polar(2.56,a,.975,t),polar(2.74,a,1.02,t),polar(3.07,a,1.045,t)],.018,6);
    }
    const b = a+turn/12;
    panel('dark',2.95,3.54,b,.89,.821,.155,.137,.063);
    panel('light',3.045,3.41,b,.962,.918,.096,.099,.034);
    panel('armor',3.63,4.135,b,.815,.656,.134,.104,.045);
  }

  // Two service stations interrupt the repeated fairings. Conduits disappear into
  // the shoulders under the access latches, rather than wrapping the entire drum.
  for (const i of [0, 2]) {
    const a = i*turn/6 + turn/24;
    panel('recess',2.81,3.06,a,1.009,1.027,.065,.064,.017,.118);
    panel('dark',2.835,3.035,a,1.025,1.041,.048,.047,.011,.118);
    panel('brass',2.98,3.014,a,1.044,1.047,.014,.014,.007,.118);
    panel('orange',3.56,3.606,a,.96,.943,.083,.082,.011,-.072);
    for (const t of [-.132,-.089]) {
      pipe('dark',[polar(2.41,a,.925,t),polar(2.57,a,.996,t),
        polar(2.74,a,1.01,t-.038),polar(2.91,a,1.028,t-.038)],.016,7);
    }
  }

  // Narrow truss neck separating the engineering hull from the command capsule.
  shell([[4.26,.37],[4.45,.32,'armor'],[4.96,.29,'dark'],[5.77,.277,'recess'],[6.29,.34,'dark'],[6.75,.33,'armor']],10);
  for (const [x,r] of [[4.45,.475],[4.81,.445],[5.30,.424],[5.80,.425],[6.21,.46]]) rib('armor',x,r,.075,.034,12);
  for (let i = 0; i < 8; i++) {
    const a = i*turn/8;
    pipe(i%2?'dark':'armor',[
      polar(4.15,a,.58),polar(4.51,a,.445),polar(5.54,a,.424),polar(6.16,a,.445),polar(6.38,a,.53),
    ],.048,8);
    cylinderAxial('trim',4.49,6.28,a,.35,.024,7,.074);
    for (let j = 0; j < 4; j++) {
      const x = 4.48+j*.431;
      const r = j===0?.441:.426;
      k.beam('dark',polar(x,a,r),polar(x+.41,a+turn/8,r),.034,6);
      if (i%2===0) k.beam('armor',polar(x,a+turn/8,r),polar(x+.41,a,r),.022,6);
    }
  }

  // Docking collar with an open annular face and individual latch blocks.
  for (const [m,x1,x2,r1,r2] of [
    ['dark',6.10,6.27,.43,.73],['armor',6.27,6.32,.73,.78],['trim',6.32,6.37,.78,.79],
    ['dark',6.37,6.59,.775,.772],['armor',6.59,6.66,.78,.75],['dark',6.66,6.72,.75,.55],
  ]) band(m,x1,x2,r1,r2,24);
  for (let i = 0; i < 24; i++) {
    const a = i*turn/24;
    panel(i%4===0?'light':'armor',6.40,6.55,a,.773,.773,.079,.079,.041);
    k.beam('dark',polar(6.27,a,.73),polar(6.16,a,.46),.024,6);
    if (i%4===0) cylinderAxial('brass',6.32,6.57,a,.802,.018,6);
  }

  // A few continuous folded cheek plates shape the bridge. The widest facets
  // carry real openings. The frame and its glass floor sit below the outer armor.
  const pod = [[6.63,.46],[6.85,.65],[7.11,.735],[7.57,.735],[8.23,.65],[8.82,.35],[8.98,.259]];
  const podSides = 8, apothem = Math.cos(Math.PI/podSides), sideWidth = Math.sin(Math.PI/podSides);
  shell(pod.map(([x,r]) => [x,r,'recess']),podSides);
  function podRadius(x) {
    for (let i = 1; i < pod.length; i++) {
      if (x <= pod[i][0]) {
        const [x0,r0] = pod[i-1], [x1,r1] = pod[i];
        return THREE.MathUtils.lerp(r0,r1,clamp((x-x0)/(x1-x0),0,1));
      }
    }
    return pod.at(-1)[1];
  }
  function podPlate(mat,x1,x2,a,w1,w2,h,lift=0,t=0) {
    panel(mat,x1,x2,a,podRadius(x1)*apothem+lift,podRadius(x2)*apothem+lift,w1,w2,h,t);
  }
  function bridgeFacet(a,mat,start,end,port) {
    const top=.047, floor=.012, edge=.977;
    const faces=[];
    const glazing = port ? [[port, .18],[port+.071,.39],[port+.45,.4],[port+.50,.26]] : [];
    const stations = [...new Set([start,end,...pod.map(row=>row[0]).filter(x=>x>start && x<end),...glazing.map(row=>row[0])])].sort((x,y)=>x-y);
    const p=(x,t,d)=>polar(x,a,podRadius(x)*apothem+d,t*podRadius(x)*sideWidth);
    function portWidth(x) {
      for(let j=1;j<glazing.length;j++) {
        const [u,w]=glazing[j-1], [v,h]=glazing[j];
        if(x>=u && x<=v) return w+(h-w)*(x-u)/(v-u);
      }
      return 0;
    }
    function strip(x,u,lo1,hi1,lo2,hi2) {
      faces.push([p(x,lo1,top),p(x,hi1,top),p(u,hi2,top),p(u,lo2,top)]);
    }
    for(let j=1;j<stations.length;j++) {
      const x=stations[j-1], u=stations[j];
      const cut=port && (x+u)/2>port && (x+u)/2<port+.50;
      if(cut) {
        strip(x,u,-edge,-portWidth(x),-edge,-portWidth(u));
        strip(x,u,portWidth(x),edge,portWidth(u),edge);
      } else {
        strip(x,u,-edge,edge,-edge,edge);
      }
      for(const t of [-edge,edge]) {
        const side=[p(x,t,top),p(u,t,top),p(u,t,-.004),p(x,t,-.004)];
        faces.push(t>0?side.reverse():side);
      }
    }
    for(const x of [start,end]) {
      const lip=[p(x,-edge,top),p(x,-edge,-.004),p(x,edge,-.004),p(x,edge,top)];
      faces.push(x===start?lip:lip.reverse());
    }
    skin(mat,faces);
    if(!port) return;
    const rail=stations.filter(x=>x>=port && x<=port+.50);
    const rim=[], glass=[];
    const innerX=x=>port+.02+(x-port)*.92;
    const rimPoint=(x,sign)=>p(x,sign*portWidth(x),top);
    const panePoint=(x,sign)=>p(innerX(x),sign*(portWidth(x)-.046),floor);
    for(let j=1;j<rail.length;j++) {
      const x=rail[j-1],u=rail[j];
      for(const sign of [-1,1]) {
        const wall=[rimPoint(x,sign),panePoint(x,sign),panePoint(u,sign),rimPoint(u,sign)];
        rim.push(sign<0?wall:wall.reverse());
      }
      glass.push([panePoint(x,-1),panePoint(x,1),panePoint(u,1),panePoint(u,-1)]);
    }
    for(const x of [rail[0],rail.at(-1)]) {
      const wall=[rimPoint(x,-1),rimPoint(x,1),panePoint(x,1),panePoint(x,-1)];
      rim.push(x===rail[0]?wall:wall.reverse());
    }
    skin('dark',rim);
    skin('glass',glass);
    // The inclined mullion breaks up the reflected sky without masking the glass.
    k.beam('recess',p(port+.27,-.35,floor+.004),p(port+.295,.35,floor+.004),.009,6);
  }

  for (let i = 0; i < podSides; i++) {
    const a = i*turn/podSides;
    const side = i===2 || i===6, upperCheek=i===1 || i===7;
    const port = side ? 7.58 : upperCheek ? 7.83 : null;
    const aftSeam = 6.94+(i%3)*.07, foreSeam = 8.60+(i%2)*.09;
    bridgeFacet(a, i===4?'recess':'dark', 6.637,aftSeam-.006,null);
    bridgeFacet(a, i===4 || i===3 || i===5?'dark':'armor', aftSeam+.006,foreSeam-.006,port);
    bridgeFacet(a, i===4?'recess':'dark',foreSeam+.006,8.957,null);
    if (side || upperCheek) {
      podPlate('recess',8.43,8.55,a,.04,.032,.01,.046,-.082);
      podPlate('cyan',8.46,8.51,a,.019,.017,.01,.054,-.082);
    }
    if(i===2 || i===7) {
      podPlate('dark',7.105,7.41,a,.084,.077,.013,.047,.046);
      podPlate('armor',7.129,7.386,a,.065,.059,.012,.059,.046);
      podPlate('recess',7.332,7.367,a,.014,.014,.006,.071,.049);
      for(const t of [-.19,-.147]) {
        pipe('dark',[polar(6.86,a,.65*apothem+.046,t*.8),polar(7.04,a,.738*apothem+.044,t),
          polar(7.38,a,.735*apothem+.057,t),polar(7.55,a,.735*apothem+.055,t*.84)],.018,7);
      }
      for(const x of [7.12,7.40]) podPlate('armor',x,x+.028,a,.042,.042,.018,.064,-.165);
    }
    if(i===1 || i===5) {
      for(const x of [7.21,7.27]) podPlate('orange',x,x+.03,a,.064,.064,.009,.047,-.112);
    }
    if(i===3 || i===5) {
      podPlate('recess',7.62,8.02,a,.088,.072,.017,.047);
      for(let j=0;j<5;j++) {
        const x=7.66+j*.066;
        podPlate('dark',x,x+.028,a,.078,.068,.027,.062);
      }
    }
  }

  // Forward sensor head with a set of protected apertures.
  shell([[8.962,.253],[9.03,.252,'dark'],[9.075,.24,'trim'],[9.12,.19,'armor'],[9.135,.17,'recess'],[9.137,.003,'recess']],12);
  for (let i=0;i<7;i++) {
    const a=i*turn/7;
    k.beam('armor',polar(8.91,a,.25),polar(9.16,a,.205),.038,7);
    k.beam('dark',polar(9.12,a,.117),polar(9.17,a,.117),.042,8);
    k.beam(i%3===0?'blue':'glass',polar(9.17,a,.117),polar(9.178,a,.117),.029,8);
  }
  k.beam('dark',[9.12,0,0],[9.21,0,0],.07,12);
  k.beam('cyan',[9.21,0,0],[9.216,0,0],.038,12);
  // A tiny sweep dish and dielectric feed mast over the command pod.
  panel('dark',7.16,7.41,0,.69,.70,.124,.124,.065);
  pipe('trim',[[7.26,.735,0],[7.24,.86,0],[7.29,.986,-.024]],.033);
  const dishCenter = new THREE.Vector3(7.29,.99,-.024);
  const axis = new THREE.Vector3(.43,.67,.6).normalize();
  const u = new THREE.Vector3(0,1,0).cross(axis).normalize(), v = axis.clone().cross(u).normalize();
  function dishPoint(radius,h,a) {
    return dishCenter.clone().addScaledVector(axis,h).addScaledVector(u,radius*Math.cos(a)).addScaledVector(v,radius*Math.sin(a)).toArray();
  }
  const dishFaces = [], backFaces = [];
  const profile = [[.002,0],[.067,.005],[.134,.021],[.186,.043]];
  for (let j = 1; j < profile.length; j++) {
    const [r1,h1] = profile[j-1], [r2,h2] = profile[j];
    for (let i=0;i<20;i++) {
      const a=i*turn/20,b=(i+1)*turn/20;
      dishFaces.push([dishPoint(r1,h1,a),dishPoint(r2,h2,a),dishPoint(r2,h2,b),dishPoint(r1,h1,b)]);
      backFaces.push([dishPoint(r1,h1-.01,a),dishPoint(r1,h1-.01,b),dishPoint(r2,h2-.01,b),dishPoint(r2,h2-.01,a)]);
      if (j===profile.length-1) backFaces.push([dishPoint(r2,h2,a),dishPoint(r2,h2-.01,a),dishPoint(r2,h2-.01,b),dishPoint(r2,h2,b)]);
    }
  }
  skin('light',dishFaces);
  skin('dark',backFaces);
  for(let i=0;i<3;i++) k.beam('trim',dishPoint(.169,.038,i*turn/3),dishPoint(.001,.117,0),.006,5);
  k.beam('dark',dishPoint(.001,.103,0),dishPoint(.001,.142,0),.021,8);
}
