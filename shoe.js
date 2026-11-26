// Side elevations are traced from Kate 100's product profile. Transverse
// widths and opening shape are taken from the corresponding top and sole views.
// Reference photos: Christian Louboutin 3191411BK01 and Breuninger 1002892528.
const scale = 0.00415;
const circumference = 144;

// x in the side photograph, bottom elevation, half-width, transverse center
const sole = [
  [8, 555, 0, 6], [24, 560, 10, 5], [65, 566, 23, 2],
  [126, 575, 42, -3], [188, 584, 61, -7], [249, 592, 76, -11],
  [305, 598, 84, -11], [365, 601, 84, -9], [422, 600, 77, -5],
  [477, 593, 65, 0], [510, 580, 55, 3], [545, 543, 43, 7],
  [580, 478, 38, 8], [614, 412, 39, 8], [655, 350, 43, 7],
  [703, 303, 47, 5], [748, 273, 50, 3], [792, 252, 45, 1],
  [830, 226, 33, 0], [851, 209, 16, 0], [857, 202, 0, 0],
];

// x, near-side lip elevation, half-width, center and far-side rise
const collar = [
  [229, 452, 0, -12, 0], [239, 461, 27, -13, 5],
  [261, 474, 49, -15, 15], [294, 485, 63, -16, 25],
  [340, 490, 68, -16, 33], [389, 484, 66, -15, 45],
  [436, 468, 61, -13, 58], [481, 438, 54, -11, 67],
  [525, 387, 49, -8, 71], [571, 316, 45, -4, 66],
  [619, 244, 40, 0, 53], [663, 175, 35, 3, 40],
  [709, 105, 30, 4, 26], [744, 49, 24, 4, 18],
  [767, 10, 18, 4, 9], [782, -14, 9, 3, 3], [791, -21, 0, 2, 0],
];

function interpolate(stations, x) {
  const last = stations.length - 1;
  if (x <= stations[0][0]) return stations[0].slice(1);
  if (x >= stations[last][0]) return stations[last].slice(1);
  const i = stations.findIndex(([station]) => station > x) - 1;
  const a = stations[i];
  const b = stations[i + 1];
  const previous = stations[Math.max(i - 1, 0)];
  const next = stations[Math.min(i + 2, last)];
  const delta = b[0] - a[0];
  const t = (x - a[0]) / delta;
  const smooth = t * t * (3 - 2 * t);
  return a.slice(1).map((value, k) => {
    const j = k + 1;
    const left = (b[j] - previous[j]) / (b[0] - previous[0]);
    const right = (next[j] - a[j]) / (next[0] - a[0]);
    return value + (b[j] - value) * smooth
      + delta * t * (1 - t) * ((1 - t) * left - t * right);
  });
}

function point(x, elevation, z) {
  return [(x - 436) * scale, (312 - elevation) * scale, z * scale];
}

function footprint(theta) {
  const x = 8 + (857 - 8) * (1 - Math.cos(theta)) / 2;
  const [y, width, center] = interpolate(sole, x);
  const side = Math.sign(Math.sin(theta));
  return [x, y, center + side * Math.max(width, 0)];
}

function opening(theta) {
  const x = 229 + (791 - 229) * (1 - Math.cos(theta)) / 2;
  const [y, width, center, farRise] = interpolate(collar, x);
  const side = Math.sign(Math.sin(theta));
  return [x, y - (side < 0 ? farRise : 0), center + side * Math.max(width, 0)];
}

function grid(THREE, rows, columns, sample, wrap, reverse = false) {
  const positions = [];
  const triangles = [];
  const stride = wrap ? columns : columns + 1;
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < stride; j++) {
      positions.push(...sample(i / rows, j / columns));
      if (i === rows || j === columns) continue;
      const a = i * stride + j;
      const b = i * stride + (j + 1) % stride;
      const c = a + stride;
      const d = b + stride;
      if (reverse) triangles.push(a, c, b, b, c, d);
      else triangles.push(a, b, c, b, d, c);
    }
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  result.setIndex(triangles);
  result.computeVertexNormals();
  return result;
}

export function makeShoe(THREE) {
  const shoe = new THREE.Group();
  const leather = new THREE.MeshPhysicalMaterial({
    color: 0x111013, roughness: 0.24, metalness: 0.06,
    clearcoat: 0.94, clearcoatRoughness: 0.16, side: THREE.DoubleSide,
  });
  const lacquer = new THREE.MeshPhysicalMaterial({
    color: 0xb60716, roughness: 0.29, metalness: 0.03,
    clearcoat: 0.64, clearcoatRoughness: 0.24, side: THREE.DoubleSide,
  });
  const lining = new THREE.MeshStandardMaterial({
    color: 0xaa7958, roughness: 0.88, side: THREE.DoubleSide,
  });
  const insole = new THREE.MeshStandardMaterial({
    color: 0xc7946a, roughness: 0.83, side: THREE.DoubleSide,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x171418, roughness: 0.78, side: THREE.DoubleSide,
  });
  function add(name, shape, material) {
    const mesh = new THREE.Mesh(shape, material);
    mesh.name = name;
    shoe.add(mesh);
  }
  function loop(rows, sample, reverse) {
    return grid(THREE, rows, circumference, (v, t) => sample(v, t * 2 * Math.PI), true, reverse);
  }
  function last(v, theta) {
    const [x, y, z] = footprint(theta);
    const [lipX, lipY, lipZ] = opening(theta);
    const roll = Math.sin(Math.PI * v);
    const rear = Math.pow(Math.max(0, (x - 625) / 232), 3);
    const flank = Math.sin(theta);
    const outer = Math.sign(flank) * Math.sqrt(Math.abs(flank));
    return [
      x + (lipX - x) * v + 58 * rear * roll,
      y - 8 + (lipY - y + 8) * v - (13 + 19 * (1 - x / 857)) * roll,
      z + (lipZ - z) * v + outer * (9 + 14 * rear) * roll,
    ];
  }
  add("Patent leather upper", loop(26, (v, theta) => point(...last(v, theta))), leather);
  add("Turned leather rim", loop(5, (v, theta) => {
    const [x, y, z] = opening(theta);
    const [,, center] = interpolate(collar, x);
    return point(x + (510 - x) * 0.009 * v, y - 1.5 * Math.sin(Math.PI * v) + 2 * v, z + (center - z) * 0.05 * v);
  }), leather);
  add("Leather lining", loop(15, (v, theta) => {
    const [lipX, lipY, lipZ] = opening(theta);
    const x = lipX + (510 - lipX) * (0.009 + 0.016 * v);
    const [base, width, center] = interpolate(sole, x);
    const [, , lipCenter] = interpolate(collar, lipX);
    const startZ = lipZ + (lipCenter - lipZ) * 0.05;
    const endZ = center + Math.sign(Math.sin(theta)) * Math.min(width - 5, Math.abs(startZ - center) + 4);
    return point(x, lipY + 2 + (base - 20 - lipY) * v, startZ + (endZ - startZ) * v);
  }), lining);
  add("Footbed", grid(THREE, 74, 18, (t, v) => {
    const x = 15 + 812 * t;
    const [y, width, center] = interpolate(sole, x);
    const cross = v * 2 - 1;
    return point(x, y - 20 + 7 * (1 - cross * cross), center + cross * Math.max(0, width - 5));
  }, false), insole);
  add("Red outsole", grid(THREE, 112, 24, (t, v) => {
    const x = 8 + 849 * (1 - Math.cos(Math.PI * t)) / 2;
    const [y, width, center] = interpolate(sole, x);
    const cross = v * 2 - 1;
    return point(x, y + 4 * (1 - cross * cross), center + cross * Math.max(width, 0));
  }, false, true), lacquer);
  add("Lacquered sole edge", loop(3, (v, theta) => {
    const [x, y, z] = footprint(theta);
    return point(x, y - 6 * v, z);
  }), lacquer);
  add("Black welt", loop(3, (v, theta) => {
    const [x, y, z] = footprint(theta);
    return point(x, y - 6 - 2 * v, z);
  }), leather);

  // Elevation, front, back, and transverse radius of the stiletto stem.
  const heel = [
    [205, 796, 856, 31], [235, 766, 851, 34], [257, 767, 846, 29],
    [282, 784, 841, 23], [318, 793, 832, 18], [367, 795, 825, 15],
    [428, 797, 821, 13], [489, 798, 819, 12], [551, 798, 819, 11],
    [572, 798, 819, 11], [592, 798, 819, 10],
  ];
  function stem(y, angle) {
    const [front, back, width] = interpolate(heel, y);
    return point((front + back) / 2 + Math.cos(angle) * (back - front) / 2, y, Math.sin(angle) * width);
  }
  add("Patent stiletto", grid(THREE, 38, 27, (t, v) => stem(205 + t * 367, -2.31 + v * 4.62), false, true), leather);
  add("Red heel breast", grid(THREE, 38, 14, (t, v) => stem(205 + t * 367, 2.31 + v * (Math.PI * 2 - 4.62)), false, true), lacquer);
  add("Heel tip", grid(THREE, 5, 36, (t, v) => {
    if (t <= 0.75) return stem(572 + t * (20 / 0.75), v * 2 * Math.PI);
    const [x, y, z] = stem(592, v * 2 * Math.PI);
    const [center] = point(808.5, 592, 0);
    const radius = (1 - t) * 4;
    return [center + (x - center) * radius, y, z * radius];
  }, true, true), rubber);
  return shoe;
}
