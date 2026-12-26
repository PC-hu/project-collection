import * as THREE from 'three';

const TAU = Math.PI * 2;

// Sections use longitudinal position, radial distance, then tangential offset.
// Keeping the sections in this frame gives all four assemblies concentric rails.
function ringBuilder(kit, center, scale) {
  const surfaces = new Map();
  function point(x, r, t, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [center + x * scale, (r * c - t * s) * scale, (r * s + t * c) * scale];
  }

  function face(material, points) {
    let batch = surfaces.get(material);
    if (!batch) {
      batch = { positions: [], uvs: [], indices: [] };
      surfaces.set(material, batch);
    }
    const offset = batch.positions.length / 3;
    for (const p of points) batch.positions.push(...p);
    batch.uvs.push(0, 0, 1, 0, 1, 1);
    batch.indices.push(offset, offset + 1, offset + 2);
    if (points.length === 4) {
      batch.uvs.push(0, 1);
      batch.indices.push(offset, offset + 2, offset + 3);
    }
  }

  function box(mat, x, r, t, angle, dx, dr, dt) {
    kit.box(mat, point(x,r,t,angle), [dx*scale,dr*scale,dt*scale], [angle,0,0]);
  }

  function rod(mat, x0, r0, t0, a0, x1, r1, t1, a1, radius, sides = 5) {
    kit.beam(mat, point(x0,r0,t0,a0), point(x1,r1,t1,a1), radius*scale, sides);
  }

  // Revolve an ordered cross-section, with optional end closures for cassettes.
  function revolve(mat, section, from, to, steps, closeEnds = true) {
    const rows = [];
    for (let i = 0; i <= steps; i++) {
      const angle = from + (to - from) * i / steps;
      rows.push(section.map(([x,r]) => point(x,r,0,angle)));
    }
    const n = section.length;
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < n; j++) {
        const next = (j + 1) % n;
        face(mat, [rows[i][j],rows[i+1][j],rows[i+1][next],rows[i][next]]);
      }
    }
    if (closeEnds && to - from < TAU - 0.0001) {
      for (let j = 1; j < n - 1; j++) {
        face(mat, [rows[0][0],rows[0][j],rows[0][j+1]]);
        face(mat, [rows[steps][0],rows[steps][j+1],rows[steps][j]]);
      }
    }
  }

  function band(mat, x0, x1, r0, r1, from=0, to=TAU, steps=96) {
    revolve(mat, [[x0,r0],[x0,r1],[x1,r1],[x1,r0]], from, to, steps);
  }

  function panel(mat,x0,x1,r0,r1,from,to,bevel) {
    const b = Math.min(bevel,(x1-x0)*0.35,(r1-r0)*0.35);
    revolve(mat, [
      [x0+b,r0],[x0,r0+b],[x0,r1-b],[x0+b,r1],
      [x1-b,r1],[x1,r1-b],[x1,r0+b],[x1-b,r0]
    ],from,to,2);
  }

  function web(mat, angle, x0, x1, contour) {
    // The contour is counterclockwise in the radial/tangential plane.
    const rear = contour.map(([r,t]) => point(x0,r,t,angle));
    const front = contour.map(([r,t]) => point(x1,r,t,angle));
    const triangles = THREE.ShapeUtils.triangulateShape(contour.map(p=>new THREE.Vector2(...p)), []);
    for (const [a,b,c] of triangles) {
      face(mat, [front[a], front[b], front[c]]);
      face(mat, [rear[c], rear[b], rear[a]]);
    }
    for (let i=0; i<contour.length; i++) {
      const j = (i + 1) % contour.length;
      face(mat,[rear[i],rear[j],front[j],front[i]]);
    }
  }

  function finish() {
    for (const [mat,batch] of surfaces) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(batch.positions,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(batch.uvs,2));
      geo.setIndex(batch.indices);
      geo.computeVertexNormals();
      kit.add(geo,mat,[0,0,0]);
    }
  }
  return { box,rod,band,panel,web,finish };
}

function cage(b, radius, width, cells, phase, lightRails) {
  const rail = lightRails ? 'trim' : 'armor';
  for (const x of [-width, width]) {
    b.band(rail,x-0.028,x+0.028,radius-0.043,radius+0.034,0,TAU,cells*2);
  }
  const step = TAU / cells;
  for (let i=0; i<cells; i++) {
    const a = phase + i*step;
    const next = a + step;
    const side = i % 2 ? 1 : -1;
    b.rod('armor',side*width,radius,0,a,-side*width,radius,0,next,0.024);
    if (i%2 === 0) {
      b.box(i%8 ? 'dark' : 'brass',0,radius,0,a,width*2+0.035,0.074,0.046);
    }
  }
}

function structuralSpokes(b, count, angle0) {
  const step = TAU/count;
  for (let i=0; i<count; i++) {
    const a = angle0 + i*step;
    b.web('recess',a,-0.26,0.20,[
      [0.67,-0.26],[1.21,-0.30],[1.70,-0.19],[2.31,-0.12],[2.58,-0.16],
      [2.58,0.13],[2.27,0.14],[1.62,0.24],[1.19,0.29],[0.67,0.25]
    ]);
    for (const side of [-1,1]) {
      const x = side===1 ? 0.20 : -0.31;
      b.web('armor',a,x,x+0.048,[
        [0.86,-0.21],[1.29,-0.20],[2.28,-0.083],[2.43,-0.11],[2.53,-0.09],
        [2.53,0.09],[2.26,0.085],[1.42,0.18],[1.25,0.22],[0.86,0.20]
      ]);
      b.box('dark',x+(side>0?0.054:-0.008),1.49,0,a,0.012,0.62,0.045);
      b.box('light',x+(side>0?0.055:-0.009),1.65,0.073,a,0.013,0.34,0.031);
      b.box('orange',x+(side>0?0.056:-0.010),2.34,0,a,0.016,0.14,0.19);
    }
    b.box('dark',-0.028,2.51,0,a,0.49,0.14,0.35);
    b.box('armor',0.032,2.51,0,a,0.34,0.18,0.29);
    b.rod('trim',-0.20,1.08,-0.26,a,-0.16,2.37,-0.14,a,0.047,7);
    b.rod('dark',0.02,1.10,0.28,a,0.05,2.37,0.16,a,0.052,7);
  }
}

function reactorRing(k, center, radius, aft) {
  const b = ringBuilder(k,center,radius/3.65);
  const count = aft ? 44 : 54;
  const step = TAU/count;
  const phase = aft ? 0.052 : -0.018;
  b.band('recess',-0.29,0.27,3.30,3.69);
  b.band('armor',-0.322,-0.277,3.29,3.72);
  b.band('dark',0.266,0.314,3.285,3.72);
  b.band('armor',-0.19,0.19,3.63,3.71);
  for (const dir of [-1,1]) {
    const base = dir>0 ? 0.313 : -0.322;
    const x0 = base+(dir>0 ? 0 : -0.037);
    b.band('trim',x0,x0+0.037,3.283,3.324);
    b.band('trim',x0,x0+0.037,3.558,3.596);
    b.band('brass',x0,x0+0.037,3.615,3.642);
  }
  cage(b,2.54,0.218,aft ? 48 : 60,phase,true);
  cage(b,2.43,0.185,aft ? 48 : 60,phase,false);

  // Deep radial slats are paired with lighter diagonal links. Gaps are open
  // geometry, allowing the internal rails to remain visible in a grazing view.
  const slats = aft ? 32 : 38;
  for (let i=0; i<slats; i++) {
    const a = phase + i*TAU/slats;
    const shade = i%6 === 0 ? 'light' : i%3 ? 'armor' : 'dark';
    b.web(shade,a,-0.145,0.115,[
      [2.55,-0.054],[3.16,-0.086],[3.32,-0.16],[3.37,-0.157],
      [3.37,0.117],[3.18,0.115],[2.68,0.050],[2.55,0.055]
    ]);
    b.box('dark',0,3.26,0,a,0.39,0.13,0.27);
    b.rod(i%4===0 ? 'brass':'trim',-0.225,2.56,0,a,-0.23,3.31,-0.015,a+0.040,0.025);
    if (i%2===0) {
      b.box('recess',0.12,3.02,0,a,0.016,0.38,0.044);
      b.box('light',0.13,2.79,0,a,0.018,0.065,0.087);
    }
  }

  for (let i=0; i<count; i++) {
    const a = phase + step*i;
    const shade = i%11===3 || i%13===6 ? 'dark' : i%5===0 || i%5===2 ? 'light' : 'armor';
    const height = i%7===0 ? 3.96 : i%4===1 ? 3.86 : 3.91;
    // Cast attachment foot, recessed separation line, and independent tooth.
    b.panel('dark',-0.34,0.34,3.62,3.77,a-step*0.45,a+step*0.45,0.034);
    b.panel(shade,-0.285,0.307,3.69,height,a-step*0.39,a+step*0.39,0.036);
    b.box('dark',-0.04,height+0.003,0,a,0.245,0.023,0.23);
    b.box(i%6===0 ? 'brass':'trim',0.015,height+0.019,-0.02,a,0.065,0.011,0.18);
    b.box('armor',-0.265,height-0.025,0,a,0.08,0.073,0.24);
    b.box(i%9===0?'brass':'light',0.318,3.737,0,a,0.030,0.09,0.23);
    if (i%3===0) {
      b.box('recess',0.338,3.738,0,a,0.014,0.023,0.152);
      b.box('orange',0.348,3.738,-0.05,a,0.009,0.026,0.048);
    }

    // On both faces, a segmented luminous channel sits below silver retaining
    // ridges. Each tile has a finer bright filament, interruption, and clamp.
    for (const dir of [-1,1]) {
      const x0 = dir>0 ? 0.314 : -0.337;
      const cap = dir>0 ? x0+0.018 : x0-0.007;
      b.band(i%8===3?'cyan':'blue',x0,x0+0.016,3.341,3.526,a-step*0.46,a+step*0.46,2);
      b.band(i%4===0?'blue':'cyan',cap,cap+0.006,3.366,3.390,a-step*0.39,a+step*0.17,2);
      b.box('armor',dir*0.344,3.442,0,a+step*0.478,0.064,0.242,0.047);
      if (i%4===1) {
        b.box('light',dir*0.35,3.50,0.06,a,0.036,0.051,0.106);
      }
    }

    // Raised combs have deliberately unequal lengths and a blunt root.
    if (i%3!==1) {
      const a1 = a+step*0.45;
      const x = i%2===0 ? -0.17 : 0.12;
      b.box('brass',x,3.78,0,a1,0.072,0.15,0.064);
      b.rod('armor',x,3.78,0,a1,x,4.05+(i%7)*0.025,0,a1,0.014,5);
      if (i%4===0) b.rod('trim',x-0.1,3.79,0.028,a1,x-0.1,4.03,0.028,a1,0.010,5);
    }
  }
  structuralSpokes(b,aft ? 8 : 6,aft ? 0.08 : -0.029);
  b.band('dark',-0.405,0.37,0.76,0.99);
  b.band('trim',0.337,0.40,0.82,0.99);
  b.finish();
}

// The open auxiliary structures leave the cylindrical hull visible. Their
// cross-bracing and narrower profile distinguish them from the energy rings.
function serviceRing(k,center,radius,small) {
  const b = ringBuilder(k,center,radius/3.65);
  const count = small ? 32 : 44;
  const step = TAU/count;
  const width = small ? 0.44 : 0.29;
  const phase = small ? 0.10 : -0.031;
  cage(b,3.44,width,count,phase,small);
  cage(b,3.07,width*0.92,count,phase,false);
  for (const x of [-width,width]) {
    b.band(small?'light':'armor',x-0.04,x+0.04,3.46,3.56);
    b.band('brass',x-0.019,x+0.019,3.27,3.31);
  }
  for (let i=0;i<count;i++) {
    const a=phase+i*step;
    for (const side of [-1,1]) {
      const x = side*width;
      b.rod('armor',x,3.10,0,a,x,3.47,0,a+step*0.8,0.029,5);
      b.box(i%7===0?'brass':'dark',x,3.29,0,a,0.099,0.42,0.055);
    }
    if (small || i%4===0) {
      b.panel(i%4===1?'dark':small?'light':'armor',-width-0.03,width+0.04,3.49,3.65,
        a-step*0.36,a+step*0.36,0.034);
      b.box('dark',0,3.652,0,a,width*1.1,0.021,small?0.26:0.16);
    }
  }
  const supports=small ? 10 : 6;
  for (let i=0;i<supports;i++) {
    const a=phase+i*TAU/supports;
    b.web('dark',a,-0.20,0.20,[
      [1.05,-0.23],[2.09,-0.16],[2.91,-0.071],[3.08,-0.13],
      [3.08,0.12],[2.81,0.077],[1.84,0.20],[1.05,0.22]
    ]);
    b.rod('armor',width,1.30,0.19,a,width,3.09,0.04,a,0.056,6);
    b.rod('trim',-width,1.30,-0.18,a,-width,3.09,-0.06,a,0.045,6);
    b.box(i%3===0?'orange':'armor',0.225,2.83,0,a,0.07,0.24,0.16);
  }
  b.finish();
}

export function buildRings(k) {
  reactorRing(k,-1.2,3.65,false);
  serviceRing(k,-4.1,2.35,false);
  serviceRing(k,-7.0,1.35,true);
  reactorRing(k,-10.7,2.35,true);
}
