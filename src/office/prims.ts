/**
 * Shared smooth mesh helpers — cylinders / spheres / capsules for the
 * non-blocky room style (gym reference look applied campus-wide).
 */
import * as THREE from 'three'

export function mesh(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, material)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

export function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z)
}

export function cyl(
  rTop: number,
  rBot: number,
  h: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  segments = 20,
): THREE.Mesh {
  const m = mesh(new THREE.CylinderGeometry(rTop, rBot, h, segments), material, x, y, z)
  m.rotation.set(rx, ry, rz)
  return m
}

export function sphere(
  r: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  seg = 16,
): THREE.Mesh {
  return mesh(new THREE.SphereGeometry(r, seg, Math.max(10, (seg * 3) / 4)), material, x, y, z)
}

export function capsule(
  r: number,
  len: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = mesh(new THREE.CapsuleGeometry(r, len, 6, 12), material, x, y, z)
  m.rotation.set(rx, ry, rz)
  return m
}

/** Smooth potted plant. */
export function smoothPlant(
  group: THREE.Group,
  x: number,
  z: number,
  scale = 1,
  potMat: THREE.Material,
  leafMat: THREE.Material,
  leafDarkMat?: THREE.Material,
): void {
  group.add(cyl(0.14 * scale, 0.12 * scale, 0.28 * scale, potMat, x, 0.18 * scale, z))
  group.add(sphere(0.22 * scale, leafMat, x, 0.52 * scale, z))
  group.add(sphere(0.15 * scale, leafDarkMat || leafMat, x + 0.08 * scale, 0.72 * scale, z - 0.04 * scale))
  group.add(sphere(0.13 * scale, leafMat, x - 0.09 * scale, 0.68 * scale, z + 0.05 * scale))
}

/** Office / lounge chair with cylindrical base. */
export function smoothChair(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  seatMat: THREE.Material,
  metalMat: THREE.Material,
  alongX: boolean,
): void {
  group.add(cyl(0.28, 0.28, 0.1, seatMat, x, y, z))
  if (alongX) {
    group.add(capsule(0.12, 0.45, seatMat, x, y + 0.38, z))
  } else {
    group.add(capsule(0.12, 0.45, seatMat, x, y + 0.38, z))
  }
  group.add(cyl(0.04, 0.04, 0.35, metalMat, x, y - 0.22, z))
  group.add(cyl(0.22, 0.22, 0.04, metalMat, x, y - 0.4, z))
  for (const ang of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
    const wx = x + Math.cos(ang) * 0.22
    const wz = z + Math.sin(ang) * 0.22
    group.add(sphere(0.04, metalMat, wx, y - 0.42, wz, 10))
  }
}

/** Soft sofa / lounge seat. */
export function smoothSofa(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  cushionMat: THREE.Material,
  alongX = true,
): void {
  if (alongX) {
    group.add(box(w, 0.22, d, cushionMat, x, y, z))
    group.add(capsule(0.12, w * 0.7, cushionMat, x, y + 0.28, z - d * 0.35, 0, 0, Math.PI / 2))
  } else {
    group.add(box(d, 0.22, w, cushionMat, x, y, z))
    group.add(capsule(0.12, w * 0.7, cushionMat, x - d * 0.35, y + 0.28, z, Math.PI / 2, 0, 0))
  }
}

/** Round café / meeting table with cylindrical pedestal. */
export function smoothTable(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  topR: number,
  topMat: THREE.Material,
  legMat: THREE.Material,
  round = true,
  rectW = 1.2,
  rectD = 1.2,
): void {
  if (round) {
    group.add(cyl(topR, topR, 0.06, topMat, x, y, z))
  } else {
    group.add(box(rectW, 0.06, rectD, topMat, x, y, z))
  }
  group.add(cyl(0.07, 0.1, y - 0.08, legMat, x, y / 2, z))
  group.add(cyl(0.22, 0.22, 0.04, legMat, x, 0.04, z))
}
