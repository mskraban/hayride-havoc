// Track layouts. Points are [x, z, halfWidth] in metres (scaled by LAYOUT_SCALE). Positions of features use
// "at" = control point index plus fraction (2.5 = halfway between point 2 and 3).
// hills: smooth bumps in the road height; a negative h makes a valley. len is in metres.
// Shortcut hills use "at" as a 0..1 fraction of the shortcut.

// City streets: a start point, then corners. Each corner becomes four points (2*cut and cut before it, cut and 2*cut
// after it) and long streets get evenly spaced points, so the curve stays square at the corners.
// leg(k, f) gives the "at" value a fraction f along the street after corner k; corner(k) gives its apex.
function streets(start, corners, cut) {
  const pts = [start], legA = [], legB = [], apex = [];
  const all = [start, ...corners], n = all.length;
  const dir = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l, l]; };
  const fill = (a, b, w) => { const [dx, dz, l] = dir(a, b); const m = Math.ceil(l / 36); for (let j = 1; j < m; j++) pts.push([a[0] + dx * l * j / m, a[1] + dz * l * j / m, w]); };
  let prev = start;
  for (let i = 1; i < n; i++) {
    const c = all[i], b = all[(i + 1) % n];
    const [ax, az] = dir(all[i - 1], c), [bx, bz] = dir(c, b);
    const first = [c[0] - ax * cut * 2, c[1] - az * cut * 2, c[2]];
    fill(prev, first, c[2]);
    if (i > 1) legB.push(pts.length);
    pts.push(first, [c[0] - ax * cut, c[1] - az * cut, c[2]]);
    apex.push(pts.length - 0.5);
    pts.push([c[0] + bx * cut, c[1] + bz * cut, c[2]], [c[0] + bx * cut * 2, c[1] + bz * cut * 2, c[2]]);
    legA.push(pts.length - 1);
    prev = pts[pts.length - 1];
  }
  fill(prev, start, start[2]);
  legB.push(pts.length);
  return { pts, leg: (k, f) => legA[k] + (legB[k] - legA[k]) * f, corner: k => apex[k] };
}

const CITY = streets([0, -180, 11.5], [
  [200, -180, 11], [200, -20, 10.5], [110, -20, 10.5], [110, 80, 10.5], [210, 80, 10.5], [210, 200, 10.5],
  [40, 200, 11], [40, 120, 10.5], [-60, 120, 10.5], [-60, 210, 10.5], [-200, 210, 11], [-200, -180, 11.5],
], 22); // corners A..L are k = 0..11

export const TRACKS = [
  {
    id: 'farm',
    name: 'Turnip Valley',
    blurb: 'Haul up Windmill Hill, drop into the river valley and fly off the hay crest. The barn shortcut skips the valley loop.',
    theme: 'farm',
    laps: 3,
    points: [
      [0, -155, 11.5], [80, -155, 11.5], [150, -145, 11], [200, -110, 10.5], [215, -55, 10], [185, -10, 9.5],
      [130, -5, 9.5], [100, -40, 9], [60, -20, 9], [45, 30, 10], [70, 85, 10], [125, 100, 10],
      [170, 135, 9.5], [170, 190, 9], [120, 210, 9], [80, 175, 9.5], [25, 185, 10], [-40, 215, 11],
      [-110, 215, 11], [-160, 180, 11], [-160, 135, 10.5], [-110, 115, 10], [-65, 85, 9.5], [-60, 35, 9.5],
      [-100, 0, 10], [-155, -20, 10.5], [-195, -60, 11], [-190, -115, 11], [-135, -150, 11.5], [-65, -158, 11.5],
    ],
    hills: [
      { at: 3.6, len: 90, h: 4.6 }, { at: 7, len: 70, h: -3.6 },
      { at: 11.6, len: 280, h: 9 }, { at: 13.3, len: 50, h: 2.5 }, { at: 16.1, len: 46, h: 2.3 },
      { at: 21.6, len: 170, h: -8.7 }, { at: 26.6, len: 70, h: 3.6 }, { at: 27.9, len: 40, h: 2 }, { at: 29.2, len: 60, h: -3 },
    ],
    ramps: [
      { at: 1.45, len: 12, h: 2.2, half: 4, off: 0 },
      { at: 17.55, len: 14, h: 2.6, half: 10, off: 0, pit: 14 },
    ],
    boosts: [{ at: 5.6, off: 0 }, { at: 23.6, off: 2 }, { at: 28.6, off: 0 }],
    items: [0.9, 6.5, 11.5, 16.8, 22.0, 27.3],
    shortcut: {
      from: 19.85, to: 25.8, w: 4.6, rough: 0.74,
      points: [[-163, 90, 4.6], [-166, 40, 4.6]],
      ramps: [{ at: 0.38, len: 8, h: 1.6, half: 5, off: 0 }, { at: 0.66, len: 8, h: 1.4, half: 5, off: 0 }],
      label: 'Barn shortcut',
    },
  },
  {
    id: 'snow',
    name: 'Frostbite Peaks',
    blurb: 'Claw up three icy switchbacks between the cliffs, then plunge down the mountain to the crevasse jump. The ice cave tunnels straight through.',
    theme: 'snow',
    laps: 3,
    points: [
      [0, -160, 11.5], [90, -165, 11.5], [160, -150, 11], [200, -110, 10.5], [195, -55, 10], [140, -35, 9.5],
      [60, -44, 9.5], [32, -36, 9], [21, -8, 9], [32, 20, 9], [60, 28, 9], [140, 25, 9.5], [205, 32, 9], [205, 98, 9],
      [140, 105, 9.5], [70, 105, 9.5], [20, 130, 10], [-10, 180, 10.5], [-60, 215, 11], [-130, 205, 11],
      [-175, 160, 11], [-185, 90, 11.5], [-160, 30, 11], [-180, -30, 11], [-200, -90, 11], [-160, -145, 11.5],
      [-85, -165, 11.5],
    ],
    hills: [
      { at: 15.6, len: 800, h: 9 }, { at: 17.6, len: 110, h: 5 }, { at: 11.6, len: 60, h: 2.5 },
      { at: 4.2, len: 70, h: 3.6 }, { at: 21.2, len: 60, h: -3.1 }, { at: 24.2, len: 40, h: 2 },
    ],
    ramps: [
      { at: 1.5, len: 12, h: 2.2, half: 4, off: 2 },
      { at: 23.55, len: 15, h: 2.8, half: 10.5, off: 0, pit: 15 },
    ],
    boosts: [{ at: 4.5, off: 0 }, { at: 18.6, off: 0 }, { at: 25.6, off: 2 }],
    items: [0.75, 5.6, 11.3, 15.6, 20.5, 25],
    ice: [{ at: 3.4, len: 26 }, { at: 19.4, len: 40 }],
    shortcut: {
      from: 15.2, to: 22.4, w: 4.4, rough: 0.84, icy: true,
      points: [[10, 100, 4.4], [-60, 85, 4.4], [-115, 60, 4.4], [-145, 30, 4.4]],
      ramps: [],
      label: 'Ice cave',
    },
  },
  {
    id: 'beach',
    name: 'Coconut Cove',
    blurb: 'S-bends on the sand, a cliff road high above the surf and a leap off the headland. The old pier skips the hill.',
    theme: 'beach',
    laps: 3,
    points: [
      [0, -165, 11.5], [90, -170, 11.5], [165, -150, 11], [210, -100, 10.5], [215, -35, 10], [185, 15, 9.5],
      [200, 70, 9.5], [180, 125, 9.5], [125, 145, 9.5], [70, 125, 9], [30, 160, 9.5], [25, 215, 10],
      [-15, 255, 10.5], [-80, 265, 11], [-135, 235, 11], [-160, 180, 11], [-150, 130, 10], [-100, 115, 9.5],
      [-55, 85, 9.5], [-55, 35, 9.5], [-95, 0, 10], [-150, -20, 10.5], [-195, -60, 11], [-190, -120, 11],
      [-130, -155, 11.5], [-60, -165, 11.5],
    ],
    hills: [
      { at: 5.5, len: 60, h: 3 }, { at: 12.4, len: 190, h: 9 }, { at: 18, len: 190, h: 9 },
      { at: 18.9, len: 60, h: 3 }, { at: 9, len: 40, h: 2 }, { at: 21.5, len: 60, h: 3 },
    ],
    ramps: [
      { at: 1.4, len: 12, h: 2.2, half: 4, off: 2 },
      { at: 3.5, len: 14, h: 2.6, half: 10, off: 0, pit: 14 },
    ],
    boosts: [{ at: 7.5, off: 0 }, { at: 13.6, off: -2 }, { at: 23.5, off: 0 }],
    items: [0.8, 5.2, 10.0, 14.6, 19.6, 24.0],
    shortcut: {
      from: 15.8, to: 22.0, w: 4.4, rough: 0.8,
      points: [[-160, 85, 4.4], [-165, 35, 4.4]],
      ramps: [],
      label: 'Old pier',
      bridge: true,
    },
  },
  {
    id: 'egypt',
    name: 'Pharaoh\'s Folly',
    blurb: 'Bounce over the dunes, dive into the oasis and race up the great dune past the pyramids. Leap the Nile twice, or cut through the temple.',
    theme: 'egypt',
    laps: 3,
    points: [
      [0, -160, 11.5], [85, -165, 11.5], [155, -145, 11], [195, -100, 10.5], [180, -45, 10], [210, 5, 10],
      [185, 55, 9.5], [130, 70, 9.5], [90, 40, 9], [40, 60, 9], [30, 115, 9.5], [70, 160, 10],
      [150, 165, 10.5], [210, 205, 10.5], [190, 260, 10], [100, 262, 11], [30, 240, 11], [-30, 250, 11],
      [-95, 230, 11], [-130, 180, 11], [-110, 125, 10.5], [-140, 75, 10.5], [-195, 50, 11], [-215, -10, 11],
      [-200, -80, 11], [-150, -135, 11.5], [-75, -160, 11.5],
    ],
    hills: [
      { at: 2.7, len: 44, h: 2.2 }, { at: 3.3, len: 44, h: 2.2 }, { at: 3.9, len: 44, h: 2.2 },
      { at: 8, len: 110, h: -5.6 }, { at: 11.6, len: 240, h: 9 }, { at: 12.7, len: 44, h: 2.2 }, { at: 14.6, len: 60, h: 3.1 },
      { at: 20.6, len: 40, h: 2 }, { at: 21.2, len: 40, h: 2 }, { at: 22.6, len: 170, h: -8.7 }, { at: 25.6, len: 50, h: 2.5 },
    ],
    ramps: [
      { at: 1.4, len: 12, h: 2.2, half: 4, off: -2 },
      { at: 17.5, len: 14, h: 2.6, half: 10, off: 0, pit: 13 },
      { at: 24.55, len: 15, h: 2.8, half: 10.5, off: 0, pit: 15 },
    ],
    boosts: [{ at: 4.6, off: 0 }, { at: 10.4, off: 0 }, { at: 20.0, off: 2 }, { at: 25.9, off: 0 }],
    items: [0.8, 6.0, 11.0, 15.5, 21.6, 25.1],
    shortcut: {
      from: 16.0, to: 20.0, w: 4.2, rough: 0.86,
      points: [[-15, 205, 4.2], [-55, 175, 4.2], [-88, 145, 4.2]],
      ramps: [],
      label: 'Temple passage',
    },
  },
  {
    id: 'swamp',
    name: 'Gatorbelly Bayou',
    blurb: 'Muddy levees between the cypress trees, a climb to the old mill and a leap over the gator channel. The boardwalk cuts across the bayou.',
    theme: 'swamp',
    laps: 3,
    points: [
      [0, -180, 11.5], [100, -182, 11.5], [185, -172, 11], [235, -130, 10.5], [240, -65, 10], [200, -25, 9],
      [140, -40, 9], [85, -15, 9], [70, 35, 9.5], [110, 75, 9.5], [175, 85, 9], [205, 135, 9],
      [180, 185, 9], [125, 195, 9.5], [70, 200, 10], [-20, 222, 11], [-85, 210, 11], [-140, 175, 11],
      [-150, 115, 11], [-135, 55, 10.5], [-165, 0, 11], [-205, -55, 11], [-195, -125, 11], [-150, -170, 11.5],
      [-80, -185, 11.5],
    ],
    hills: [
      { at: 1.8, len: 50, h: 2 }, { at: 3.2, len: 60, h: 3 }, { at: 6.2, len: 60, h: 3.1 }, { at: 11.3, len: 170, h: 8.7 },
      { at: 12.6, len: 40, h: 2 }, { at: 18.4, len: 200, h: 6 }, { at: 20.1, len: 40, h: 2 }, { at: 22.5, len: 50, h: 2.5 },
    ],
    ramps: [
      { at: 0.75, len: 12, h: 2.2, half: 4, off: -2 },
      { at: 15.55, len: 15, h: 2.8, half: 10.5, off: 0, pit: 15 },
      { at: 20.5, len: 10, h: 1.8, half: 4, off: 3 },
    ],
    boosts: [{ at: 1.6, off: 0 }, { at: 7.5, off: 0 }, { at: 19.5, off: 2 }, { at: 23.5, off: 0 }],
    items: [0.4, 4.0, 8.0, 14.8, 17.5, 22.3],
    shortcut: {
      from: 8.8, to: 14.3, w: 4.4, rough: 0.76,
      points: [[118, 108, 4.4], [102, 145, 4.4], [75, 177, 4.4]],
      ramps: [],
      label: 'Boardwalk',
      bridge: true,
    },
  },
  {
    id: 'city',
    relax: 1,
    name: 'Rush Hour Heights',
    blurb: 'Square corners between the skyscrapers, a monster climb up Hill Street and air over every crossing. Jump the open drawbridge, or sneak through the car park.',
    theme: 'city',
    laps: 3,
    points: CITY.pts,
    hills: [
      { at: CITY.leg(0, 0.85), len: 190, h: 9 }, { at: CITY.leg(1, 0.5), len: 60, h: 3 }, { at: CITY.leg(3, 0.5), len: 40, h: 3 },
      { at: CITY.leg(5, 0.25), len: 32, h: 2.2 }, { at: CITY.leg(5, 0.5), len: 32, h: 2.2 }, { at: CITY.leg(5, 0.75), len: 32, h: 2.2 },
      { at: CITY.leg(7, 0.4), len: 36, h: 2.5 }, { at: CITY.leg(10, 0.5), len: 70, h: 3 }, { at: 0.5, len: 80, h: -4.1 },
    ],
    ramps: [
      { at: CITY.leg(4, 0.6), len: 10, h: 1.8, half: 4, off: -3 },
      { at: CITY.leg(10, 0.62), len: 14, h: 2.6, half: 10, off: 0, pit: 13 },
    ],
    boosts: [{ at: 0.2, off: 0 }, { at: CITY.leg(6, 0.5), off: 0 }, { at: CITY.leg(9, 0.5), off: -2 }, { at: CITY.leg(11, 0.4), off: 0 }],
    items: [CITY.leg(0, 0.35), CITY.leg(2, 0.5), CITY.leg(4, 0.3), CITY.leg(6, 0.7), CITY.leg(8, 0.5), CITY.leg(10, 0.25)],
    shortcut: {
      from: CITY.leg(7, 0.7), to: CITY.leg(10, 0.45), w: 4.4, rough: 0.8,
      points: [[-75, 112, 4.4], [-130, 100, 4.4], [-180, 75, 4.4]],
      ramps: [{ at: 0.5, len: 8, h: 1.4, half: 5, off: 0 }],
      label: 'Car park',
    },
  },
];

export const trackById = id => TRACKS.find(t => t.id === id) || TRACKS[0];
