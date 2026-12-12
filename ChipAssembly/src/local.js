// The two routing levels share a 0.7 pitch. The lower tracks weave along Z,
// the upper straps along X. Each four-by-four bank sits on its own dark field.
export function buildLocal(p) {
  const pitch = 0.7;
  const row = i => (i - 7.5) * pitch;
  const edge = i => (i - 8) * pitch;

  function trace(mat, y, h, w, x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0;
    p.box(mat, (x0 + x1) / 2, y, (z0 + z1) / 2,
      Math.hypot(dx, dz), h, w, 0, Math.atan2(-dz, dx));
  }

  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      p.box((i + j) % 2 ? 'carbon' : 'black', edge(4 * i + 2), 0.009,
        edge(4 * j + 2), 2.755, 0.018, 2.755, 0.007);
    }
  }

  // Each vertical pair fans out in opposite phases on the two sides of
  // the contact. One continuous straight run joins two neighboring bends.
  function laneX(side, lane, i, j) {
    const wide = ((i + j) % 2 === 0) === (side > 0);
    return row(i) + side * (0.154 + lane * 0.072 + (wide ? 0.064 : 0));
  }
  for (let i = 0; i < 16; i++) {
    const x = row(i);
    p.box('gun', x, 0.027, 0, 0.112, 0.038, 11.37, 0.008);
    p.box('steel', x, 0.05, 0, 0.068, 0.018, 11.356);
    for (const side of [-1, 1]) {
      for (let lane = 0; lane < 2; lane++) {
        const metal = lane ? 'copper' : ((i >> 2) % 2 ? 'steel' : 'brass');
        const width = lane ? 0.041 : 0.035;
        let start = -5.676;
        for (let j = 0; j < 16; j++) {
          const x0 = laneX(side, lane, i, j), x1 = laneX(side, lane, i, j + 1);
          // Offset the two corners by pitch * tan(22.5°) to keep the
          // spacing unchanged through the forty-five-degree run.
          const z = row(j) + side * (0.117 - lane * Math.sign(x1 - x0) * 0.072 * (Math.SQRT2 - 1));
          const inset = 0.032, overlap = 0.01;
          const sign = Math.sign(x1 - x0);
          trace(metal, 0.033, 0.034, width, x0, start, x0, z - inset + overlap);
          // Slightly raised mitres keep the overlapping joins free of flicker.
          trace(metal, 0.035, 0.034, width,
            x0 - sign * overlap, z - inset - overlap,
            x1 + sign * overlap, z + inset + overlap);
          start = z + inset - overlap;
        }
        const lastX = laneX(side, lane, i, 16);
        trace(metal, 0.033, 0.034, width, lastX, start, lastX, 5.676);
      }
    }
  }

  // Stepped bus bars, with a wider collector and a nickel splice at each
  // bank boundary. The edges remain visible under the blue caps.
  for (let k = 0; k <= 16; k++) {
    const z = edge(k), main = k % 4 === 0;
    const width = main ? 0.186 : 0.144;
    p.box(main ? 'steel' : 'gun', 0, 0.061, z, 11.42, 0.036, width, 0.009);
    p.box('blue', 0, 0.088, z, 11.39, 0.034, width - 0.03, 0.007);
    p.box(main ? 'silver' : 'steel', 0, 0.105, z - width * 0.21, 11.37, 0.008, 0.016);
    p.box(main ? 'brass' : 'gun', 0, 0.105, z + width * 0.21, 11.37, 0.008, 0.017);
    for (let i = 0; i <= 16; i++) {
      const x = edge(i);
      if (i % 4 === 0) {
        p.box('gun', x, 0.094, z, 0.196, 0.049, width + 0.027, 0.011);
        p.box('silver', x, 0.118, z, 0.106, 0.015, width + 0.012, 0.005);
        p.box('carbon', x, 0.126, z, 0.026, 0.004, width - 0.038);
      } else {
        p.box('steel', x, 0.094, z, 0.058, 0.042, width, 0.006);
      }
    }
  }

  for (let i = 0; i < 16; i++) {
    const x = row(i);
    for (let j = 0; j < 16; j++) {
      const z = row(j);
      const bank = ((i >> 2) + (j >> 2)) % 2;
      // Broad diagonals climb to the bus. The shorter fingers descend to
      // the outer lane beneath them on the other side of each pad.
      for (const side of [-1, 1]) {
        const turnX = x + side * 0.244;
        const turnZ = z + side * 0.148;
        const finish = z + side * 0.311;
        const metal = bank ? 'steel' : 'silver';
        trace(metal, 0.072, 0.036, 0.056,
          x + side * 0.086, z - side * 0.01, turnX + side * 0.012, turnZ + side * 0.012);
        trace(metal, 0.074, 0.036, 0.056, turnX, turnZ - side * 0.012, turnX, finish);
        p.pin('chrome', turnX, 0.092, finish, 0.041, 0.041, 8);

        const fingerX = laneX(side, 1, i, side > 0 ? j : j + 1);
        const fingerZ = z - side * 0.057;
        trace('brass', 0.065, 0.033, 0.04, x + side * 0.085, fingerZ, fingerX, fingerZ);
        p.pin('copper', fingerX, 0.064, fingerZ, 0.039, 0.053, 8);
        p.pin('silver', fingerX, 0.092, fingerZ, 0.025, 0.009, 8);
        p.box('steel', x, 0.064, z + side * 0.177, 0.14, 0.026, 0.046, 0.007);
      }

      p.box('carbon', x, 0.067, z, 0.256, 0.056, 0.225, 0.015);
      p.box('steel', x, 0.098, z, 0.217, 0.028, 0.19, 0.01);
      p.pin('black', x, 0.112, z, 0.087, 0.014, 12);
      p.pin('brass', x, 0.123, z, 0.077, 0.018, 12);
      p.pin('gold', x, 0.135, z, 0.06, 0.01, 12);
    }
  }
}
