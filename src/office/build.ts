/**
 * Build the ring courtyard mesh: north pantry/meeting/gym, west/east profiles,
 * south game/boss/sleeping, pool + park, corridor walk strips.
 * Profile rooms are personalized from SOUL-derived RoomTheme.
 */
import * as THREE from 'three'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import type { RoomTheme } from '@/lib/hermes/soul'
import { buildProfileDiorama } from './diorama'
import type { OfficePlan, RoomRect } from './plan'
import {
  box as primBox,
  capsule,
  cyl,
  smoothPlant,
  smoothSofa,
  smoothTable,
  sphere,
} from './prims'

const mats = {
  wallBack: new THREE.MeshStandardMaterial({ color: 0xe6ebf1, roughness: 0.8, metalness: 0.02 }),
  glass: new THREE.MeshStandardMaterial({
    color: 0xb8d4e8,
    transparent: true,
    opacity: 0.32,
    roughness: 0.15,
    metalness: 0.05,
    depthWrite: false,
  }),
  frame: new THREE.MeshStandardMaterial({ color: 0xc5ced8, roughness: 0.55, metalness: 0.1 }),
  desk: new THREE.MeshStandardMaterial({ color: 0xd9c4a5, roughness: 0.7 }),
  deskTop: new THREE.MeshStandardMaterial({ color: 0xf0e6d6, roughness: 0.55 }),
  monitor: new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.4 }),
  screen: new THREE.MeshStandardMaterial({
    color: 0x7ec8e8,
    emissive: 0x1a4060,
    emissiveIntensity: 0.35,
  }),
  chair: new THREE.MeshStandardMaterial({ color: 0x4a5564, roughness: 0.65 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x4f8f5a, roughness: 0.8 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x3f9a55, roughness: 0.85 }),
  pot: new THREE.MeshStandardMaterial({ color: 0xc4a882, roughness: 0.7 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 0.85 }),
  table: new THREE.MeshStandardMaterial({ color: 0xd6c2a4, roughness: 0.6 }),
  sofa: new THREE.MeshStandardMaterial({ color: 0x6b7c8f, roughness: 0.75 }),
  board: new THREE.MeshStandardMaterial({ color: 0xf7fafc, roughness: 0.5 }),
  water: new THREE.MeshStandardMaterial({
    color: 0x3a9fd4,
    transparent: true,
    opacity: 0.72,
    roughness: 0.15,
    metalness: 0.2,
    depthWrite: false,
  }),
  waterDeep: new THREE.MeshStandardMaterial({ color: 0x2a7fad, roughness: 0.4 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x6faf6c, roughness: 0.95 }),
  path: new THREE.MeshStandardMaterial({ color: 0xd5dbe4, roughness: 0.95 }),
  corridor: new THREE.MeshStandardMaterial({ color: 0xb8c2ce, roughness: 0.9 }),
  asphalt: new THREE.MeshStandardMaterial({ color: 0x4a5160, roughness: 0.95 }),
  roadLine: new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.7 }),
  fridge: new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.35, metalness: 0.25 }),
  counter: new THREE.MeshStandardMaterial({ color: 0xb7c0cc, roughness: 0.55 }),
  lounger: new THREE.MeshStandardMaterial({ color: 0xe8d7b8, roughness: 0.7 }),
  matFloor: new THREE.MeshStandardMaterial({ color: 0x3d4450, roughness: 0.95 }),
  gymWood: new THREE.MeshStandardMaterial({ color: 0xe2c9a0, roughness: 0.72 }),
  gymMat: new THREE.MeshStandardMaterial({ color: 0x7a828c, roughness: 0.92 }),
  gymBlack: new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.42, metalness: 0.22 }),
  gymMetal: new THREE.MeshStandardMaterial({ color: 0xc5ced6, roughness: 0.22, metalness: 0.78 }),
  gymChrome: new THREE.MeshStandardMaterial({ color: 0xe8eef4, roughness: 0.12, metalness: 0.92 }),
  gymPad: new THREE.MeshStandardMaterial({ color: 0x252a32, roughness: 0.88 }),
  gymBluePot: new THREE.MeshStandardMaterial({ color: 0x2f4f66, roughness: 0.55 }),
  gymScreen: new THREE.MeshStandardMaterial({
    color: 0x1a2030,
    emissive: 0x2a4060,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  }),
  bed: new THREE.MeshStandardMaterial({ color: 0xdce6f0, roughness: 0.85 }),
  exterior: new THREE.MeshStandardMaterial({ color: 0xc5ccd6, roughness: 1 }),
}

function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  return primBox(w, h, d, mat, x, y, z)
}

function floorFor(room: RoomRect, matOverride?: THREE.Material): THREE.Mesh {
  const mat =
    matOverride ||
    new THREE.MeshStandardMaterial({
      color: room.floorColor,
      roughness: 0.9,
      metalness: 0,
    })
  const m = box(room.w, 0.08, room.d, mat, room.x, 0.04, room.z)
  m.receiveShadow = true
  m.castShadow = false
  return m
}

const WALL_TALL = 3.05
const WALL_LOW = 1.15

function wallsFor(room: RoomRect, group: THREE.Group): void {
  if (room.kind === 'courtyard' || room.kind === 'pool' || room.kind === 'park' || room.kind === 'corridor') {
    return
  }

  const H_TALL = WALL_TALL
  const H_LOW = WALL_LOW
  const T = 0.1
  const { x, z, w, d, wing } = room

  // Cutaway: tall on the "far" sides relative to a SE-looking camera
  if (wing === 'north' || wing === 'west' || room.kind === 'meeting') {
    group.add(box(w + T, H_TALL, T, mats.wallBack, x, H_TALL / 2, z + d / 2))
    group.add(box(T, H_TALL, d, mats.wallBack, x - w / 2, H_TALL / 2, z))
    group.add(box(w, H_LOW, T, mats.glass, x, H_LOW / 2, z - d / 2))
    group.add(box(w + T, 0.08, T * 1.2, mats.frame, x, H_LOW, z - d / 2))
    group.add(box(T, H_LOW, d, mats.glass, x + w / 2, H_LOW / 2, z))
    group.add(box(T * 1.2, 0.08, d + T, mats.frame, x + w / 2, H_LOW, z))
  } else if (wing === 'east') {
    group.add(box(w + T, H_TALL, T, mats.wallBack, x, H_TALL / 2, z + d / 2))
    group.add(box(T, H_TALL, d, mats.wallBack, x + w / 2, H_TALL / 2, z))
    group.add(box(w, H_LOW, T, mats.glass, x, H_LOW / 2, z - d / 2))
    group.add(box(T, H_LOW, d, mats.glass, x - w / 2, H_LOW / 2, z))
  } else {
    // south / pantry / reception
    group.add(box(w + T, H_TALL, T, mats.wallBack, x, H_TALL / 2, z - d / 2))
    group.add(box(T, H_TALL, d * 0.55, mats.wallBack, x - w / 2, H_TALL / 2, z - d * 0.2))
    group.add(box(w, H_LOW, T, mats.glass, x, H_LOW / 2, z + d / 2))
    group.add(box(T, H_LOW, d, mats.glass, x + w / 2, H_LOW / 2, z))
  }

  group.add(box(1.2, 0.05, 0.4, mats.frame, room.door.x, 0.1, room.door.z))
}

function hexMat(color: number, roughness = 0.7): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness })
}

/** Painted wallpaper + baseboard on the tall cutaway walls (diorama style). */
function wallpaper(room: RoomRect, group: THREE.Group, theme: RoomTheme): void {
  const paper = hexMat(theme.wall, 0.92)
  const accentBar = hexMat(theme.accent, 0.55)
  const base = hexMat(0xd9e0ea, 0.85)
  const { x, z, w, d, wing } = room
  const h = WALL_TALL - 0.25
  const y = h / 2 + 0.08

  if (wing === 'north' || wing === 'west' || wing === 'east') {
    group.add(box(w - 0.28, h, 0.06, paper, x, y, z + d / 2 - 0.08))
    group.add(box(w - 0.28, 0.16, 0.07, accentBar, x, WALL_TALL - 0.18, z + d / 2 - 0.05))
    group.add(box(w - 0.28, 0.14, 0.07, base, x, 0.16, z + d / 2 - 0.05))
  }
  if (wing === 'north' || wing === 'west') {
    group.add(box(0.06, h, d - 0.28, paper, x - w / 2 + 0.08, y, z))
    group.add(box(0.07, 0.14, d - 0.28, base, x - w / 2 + 0.05, 0.16, z))
  }
  if (wing === 'east') {
    group.add(box(0.06, h, d - 0.28, paper, x + w / 2 - 0.08, y, z))
    group.add(box(0.07, 0.14, d - 0.28, base, x + w / 2 - 0.05, 0.16, z))
  }
  if (wing === 'south') {
    group.add(box(w - 0.28, h, 0.06, paper, x, y, z - d / 2 + 0.08))
    group.add(box(w - 0.28, 0.16, 0.07, accentBar, x, WALL_TALL - 0.18, z - d / 2 + 0.05))
    group.add(box(w - 0.28, 0.14, 0.07, base, x, 0.16, z - d / 2 + 0.05))
  }
}

function meetingFurniture(room: RoomRect, group: THREE.Group): void {
  group.add(cyl(1.35, 1.35, 0.08, mats.table, room.x, 0.78, room.z, 0, 0, 0, 28))
  group.add(box(2.6, 0.08, 1.5, mats.table, room.x, 0.78, room.z))
  group.add(cyl(0.12, 0.18, 0.7, mats.gymChrome, room.x, 0.4, room.z))
  group.add(cyl(0.45, 0.45, 0.05, mats.gymMetal, room.x, 0.06, room.z))
  group.add(box(3.4, 1.5, 0.06, mats.board, room.x, 1.7, room.z + room.d / 2 - 0.1))
  group.add(box(0.08, 1.5, 2.2, mats.monitor, room.x - room.w / 2 + 0.1, 1.55, room.z))
  group.add(box(0.04, 1.3, 2.0, mats.screen, room.x - room.w / 2 + 0.15, 1.55, room.z))
  for (const ox of [-1.5, -0.5, 0.5, 1.5]) {
    for (const oz of [-1.35, 1.35]) {
      group.add(cyl(0.22, 0.22, 0.08, mats.chair, room.x + ox, 0.48, room.z + oz))
      group.add(capsule(0.1, 0.35, mats.chair, room.x + ox, 0.78, room.z + oz))
      group.add(cyl(0.03, 0.03, 0.35, mats.gymChrome, room.x + ox, 0.28, room.z + oz))
    }
  }
}

function pantryFurniture(room: RoomRect, group: THREE.Group): void {
  const tables = [
    [-1.6, 0.6],
    [0.8, 0.6],
    [-0.6, -1.4],
  ]
  for (const [ox, oz] of tables) {
    const tx = room.x + ox
    const tz = room.z + oz
    smoothTable(group, tx, 0.72, tz, 0.62, mats.table, mats.gymChrome, true)
    for (const [cx, cz] of [
      [-0.7, 0],
      [0.7, 0],
      [0, -0.7],
      [0, 0.7],
    ]) {
      group.add(cyl(0.16, 0.16, 0.06, mats.chair, tx + cx, 0.46, tz + cz))
      group.add(cyl(0.025, 0.025, 0.4, mats.gymChrome, tx + cx, 0.24, tz + cz))
    }
  }
  group.add(box(room.w * 0.5, 0.9, 0.5, mats.counter, room.x + room.w * 0.12, 0.5, room.z + room.d / 2 - 0.42))
  group.add(cyl(0.38, 0.38, 1.65, mats.fridge, room.x - room.w * 0.3, 0.9, room.z + room.d / 2 - 0.5))
  group.add(cyl(0.36, 0.36, 0.04, mats.deskTop, room.x - room.w * 0.3, 1.75, room.z + room.d / 2 - 0.5))
}

/** Smooth gym primitives — cylinders / spheres / capsules (not boxes). */
function gymMesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

function gymCyl(
  rTop: number,
  rBot: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  segments = 20,
): THREE.Mesh {
  const m = gymMesh(new THREE.CylinderGeometry(rTop, rBot, h, segments), mat, x, y, z)
  m.rotation.set(rx, ry, rz)
  return m
}

function gymSphere(r: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  return gymMesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z)
}

function gymCapsule(
  r: number,
  len: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = gymMesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat, x, y, z)
  m.rotation.set(rx, ry, rz)
  return m
}

function gymDumbbell(group: THREE.Group, x: number, y: number, z: number, scale = 1, alongZ = true): void {
  const barLen = 0.28 * scale
  const plateR = 0.07 * scale
  group.add(gymCyl(0.012 * scale, 0.012 * scale, barLen, mats.gymChrome, x, y, z, alongZ ? Math.PI / 2 : 0, 0, alongZ ? 0 : Math.PI / 2))
  const off = barLen * 0.42
  if (alongZ) {
    group.add(gymCyl(plateR, plateR, 0.04 * scale, mats.gymBlack, x, y, z - off, Math.PI / 2, 0, 0))
    group.add(gymCyl(plateR, plateR, 0.04 * scale, mats.gymBlack, x, y, z + off, Math.PI / 2, 0, 0))
  } else {
    group.add(gymCyl(plateR, plateR, 0.04 * scale, mats.gymBlack, x - off, y, z, 0, 0, Math.PI / 2))
    group.add(gymCyl(plateR, plateR, 0.04 * scale, mats.gymBlack, x + off, y, z, 0, 0, Math.PI / 2))
  }
}

function gymTreadmill(group: THREE.Group, x: number, z: number, facing = 1): void {
  const f = facing
  // Deck with rounded side rails
  group.add(box(0.78, 0.1, 1.65, mats.gymBlack, x, 0.16, z))
  group.add(box(0.55, 0.03, 1.25, mats.gymMat, x, 0.23, z - 0.08 * f))
  group.add(gymCyl(0.04, 0.04, 0.55, mats.gymChrome, x, 0.2, z - 0.72 * f, 0, 0, Math.PI / 2))
  group.add(gymCyl(0.04, 0.04, 0.55, mats.gymChrome, x, 0.2, z + 0.72 * f, 0, 0, Math.PI / 2))
  // Curved uprights
  group.add(gymCyl(0.035, 0.035, 1.15, mats.gymChrome, x - 0.24, 0.78, z + 0.58 * f))
  group.add(gymCyl(0.035, 0.035, 1.15, mats.gymChrome, x + 0.24, 0.78, z + 0.58 * f))
  group.add(gymCapsule(0.03, 0.52, mats.gymChrome, x, 1.32, z + 0.58 * f, 0, 0, Math.PI / 2))
  // Console + screen
  const console = gymMesh(new THREE.BoxGeometry(0.42, 0.28, 0.06), mats.gymBlack, x, 1.45, z + 0.66 * f)
  console.rotation.x = -0.25 * f
  group.add(console)
  const screen = gymMesh(new THREE.BoxGeometry(0.34, 0.2, 0.02), mats.gymScreen, x, 1.46, z + 0.7 * f)
  screen.rotation.x = -0.25 * f
  group.add(screen)
  // Handrails
  group.add(gymCapsule(0.02, 0.45, mats.gymChrome, x - 0.24, 0.95, z + 0.2 * f, Math.PI / 2, 0, 0))
  group.add(gymCapsule(0.02, 0.45, mats.gymChrome, x + 0.24, 0.95, z + 0.2 * f, Math.PI / 2, 0, 0))
}

function gymBench(group: THREE.Group, x: number, z: number, alongX = true): void {
  const pad = alongX
    ? gymMesh(new THREE.BoxGeometry(1.3, 0.1, 0.38), mats.gymPad, x, 0.44, z)
    : gymMesh(new THREE.BoxGeometry(0.38, 0.1, 1.3), mats.gymPad, x, 0.44, z)
  // Soften pad edges slightly with a capsule feel via scale — keep box but chrome legs as cylinders
  group.add(pad)
  if (alongX) {
    group.add(gymCyl(0.025, 0.025, 1.1, mats.gymChrome, x, 0.3, z, 0, 0, Math.PI / 2))
    group.add(gymCyl(0.03, 0.03, 0.32, mats.gymChrome, x - 0.48, 0.18, z))
    group.add(gymCyl(0.03, 0.03, 0.32, mats.gymChrome, x + 0.48, 0.18, z))
    group.add(gymCyl(0.04, 0.04, 0.36, mats.gymChrome, x - 0.48, 0.04, z, 0, 0, Math.PI / 2))
    group.add(gymCyl(0.04, 0.04, 0.36, mats.gymChrome, x + 0.48, 0.04, z, 0, 0, Math.PI / 2))
  } else {
    group.add(gymCyl(0.025, 0.025, 1.1, mats.gymChrome, x, 0.3, z, Math.PI / 2, 0, 0))
    group.add(gymCyl(0.03, 0.03, 0.32, mats.gymChrome, x, 0.18, z - 0.48))
    group.add(gymCyl(0.03, 0.03, 0.32, mats.gymChrome, x, 0.18, z + 0.48))
    group.add(gymCyl(0.04, 0.04, 0.36, mats.gymChrome, x, 0.04, z - 0.48, 0, 0, Math.PI / 2))
    group.add(gymCyl(0.04, 0.04, 0.36, mats.gymChrome, x, 0.04, z + 0.48, 0, 0, Math.PI / 2))
  }
}

function gymDumbbellRack(group: THREE.Group, x: number, z: number, wall: 'west' | 'east' | 'floor'): void {
  if (wall === 'floor') {
    // Low wooden stand with rounded posts
    group.add(box(1.05, 0.08, 0.42, mats.gymWood, x, 0.18, z))
    group.add(gymCyl(0.04, 0.04, 0.28, mats.gymWood, x - 0.42, 0.28, z - 0.12))
    group.add(gymCyl(0.04, 0.04, 0.28, mats.gymWood, x + 0.42, 0.28, z - 0.12))
    group.add(gymCyl(0.04, 0.04, 0.28, mats.gymWood, x - 0.42, 0.28, z + 0.12))
    group.add(gymCyl(0.04, 0.04, 0.28, mats.gymWood, x + 0.42, 0.28, z + 0.12))
    group.add(gymCyl(0.02, 0.02, 0.9, mats.gymChrome, x, 0.42, z - 0.12, 0, 0, Math.PI / 2))
    group.add(gymCyl(0.02, 0.02, 0.9, mats.gymChrome, x, 0.42, z + 0.12, 0, 0, Math.PI / 2))
    for (let i = 0; i < 5; i++) {
      gymDumbbell(group, x - 0.36 + i * 0.18, 0.5, z, 0.85 + i * 0.04, true)
    }
    return
  }
  const sx = wall === 'west' ? 1 : -1
  // Wooden backboard with slight thickness
  group.add(box(0.12, 1.75, 2.15, mats.gymWood, x, 1.05, z))
  for (let row = 0; row < 4; row++) {
    const y = 0.48 + row * 0.38
    group.add(gymCyl(0.018, 0.018, 2.0, mats.gymChrome, x + 0.1 * sx, y, z, Math.PI / 2, 0, 0))
    for (let i = 0; i < 6; i++) {
      const oz = -0.85 + i * 0.34
      gymDumbbell(group, x + 0.32 * sx, y + 0.08, z + oz, 0.75 + row * 0.08, false)
    }
  }
}

function gymCableMachine(group: THREE.Group, x: number, z: number): void {
  // Twin chrome posts
  group.add(gymCyl(0.06, 0.06, 2.15, mats.gymBlack, x - 0.55, 1.12, z))
  group.add(gymCyl(0.06, 0.06, 2.15, mats.gymBlack, x + 0.55, 1.12, z))
  group.add(gymCyl(0.04, 0.04, 1.2, mats.gymChrome, x, 2.15, z, 0, 0, Math.PI / 2))
  // Weight stack housing
  group.add(box(0.85, 0.85, 0.4, mats.gymBlack, x, 0.5, z - 0.12))
  for (let i = 0; i < 6; i++) {
    group.add(box(0.7, 0.06, 0.28, mats.gymMetal, x, 0.22 + i * 0.1, z - 0.05))
  }
  // Pulleys
  group.add(gymCyl(0.06, 0.06, 0.04, mats.gymChrome, x - 0.55, 1.55, z + 0.12, 0, 0, Math.PI / 2))
  group.add(gymCyl(0.06, 0.06, 0.04, mats.gymChrome, x + 0.55, 1.55, z + 0.12, 0, 0, Math.PI / 2))
  group.add(gymCapsule(0.018, 0.28, mats.gymChrome, x - 0.55, 1.15, z + 0.22, 0, 0, Math.PI / 2))
  group.add(gymCapsule(0.018, 0.28, mats.gymChrome, x + 0.55, 1.15, z + 0.22, 0, 0, Math.PI / 2))
}

function gymBike(group: THREE.Group, x: number, z: number): void {
  // Flywheel
  group.add(gymCyl(0.28, 0.28, 0.08, mats.gymMetal, x, 0.32, z + 0.12, 0, 0, Math.PI / 2))
  group.add(gymCyl(0.2, 0.2, 0.06, mats.gymBlack, x, 0.32, z + 0.12, 0, 0, Math.PI / 2))
  // Frame tubes
  group.add(gymCyl(0.03, 0.03, 0.7, mats.gymBlack, x, 0.45, z - 0.05, Math.PI / 2.8, 0, 0))
  group.add(gymCyl(0.025, 0.025, 0.55, mats.gymChrome, x, 0.85, z + 0.15))
  // Seat + handles + screen
  group.add(gymCapsule(0.08, 0.2, mats.gymPad, x, 0.78, z - 0.12, 0, 0, Math.PI / 2))
  group.add(gymCapsule(0.02, 0.32, mats.gymChrome, x, 1.05, z + 0.22, 0, 0, Math.PI / 2))
  const screen = gymMesh(new THREE.BoxGeometry(0.22, 0.16, 0.03), mats.gymScreen, x, 1.18, z + 0.28)
  screen.rotation.x = -0.3
  group.add(screen)
}

function gymPlant(group: THREE.Group, x: number, z: number): void {
  group.add(gymCyl(0.14, 0.12, 0.28, mats.gymBluePot, x, 0.18, z))
  group.add(gymSphere(0.22, mats.foliage, x, 0.52, z))
  group.add(gymSphere(0.16, mats.plant, x + 0.08, 0.72, z - 0.04))
  group.add(gymSphere(0.14, mats.foliage, x - 0.1, 0.7, z + 0.06))
}

function gymDecor(room: RoomRect, group: THREE.Group): void {
  const { x, z, w, d } = room
  // Clean white walls (reference look) over the default grey cutaways
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.88 })
  group.add(box(w - 0.2, WALL_TALL - 0.2, 0.05, white, x, WALL_TALL / 2, z + d / 2 - 0.06))
  group.add(box(0.05, WALL_TALL - 0.2, d - 0.2, white, x - w / 2 + 0.06, WALL_TALL / 2, z))

  // Light oak floor + plank lines
  group.add(floorFor(room, mats.gymWood))
  for (let i = -4; i <= 4; i++) {
    const px = x + i * (w / 9)
    group.add(box(0.02, 0.01, d - 0.15, mats.desk, px, 0.085, z))
  }

  // Soft-edge rubber mats
  group.add(box(w * 0.42, 0.035, d * 0.38, mats.gymMat, x - 0.15, 0.1, z + 0.15))
  group.add(box(w * 0.36, 0.035, 1.9, mats.gymMat, x + w * 0.22, 0.1, z - d * 0.12))
  group.add(box(1.9, 0.035, 1.7, mats.gymMat, x - w * 0.22, 0.1, z - d * 0.22))

  // West wall dumbbell rack
  gymDumbbellRack(group, x - w / 2 + 0.18, z + 0.35, 'west')

  // Cable trainer + bench
  gymCableMachine(group, x - w * 0.08, z + d / 2 - 0.85)
  gymBench(group, x - w * 0.08, z + d / 2 - 1.85, true)

  // Seated machine — rounded pad + chrome frame
  group.add(gymCyl(0.28, 0.32, 0.45, mats.gymBlack, x - w * 0.28, 0.35, z + d / 2 - 1.15))
  group.add(gymCapsule(0.12, 0.35, mats.gymPad, x - w * 0.28, 0.95, z + d / 2 - 0.78))
  group.add(gymCapsule(0.1, 0.28, mats.gymPad, x - w * 0.28, 0.55, z + d / 2 - 1.2, 0, 0, Math.PI / 2))
  group.add(gymCyl(0.025, 0.025, 0.7, mats.gymChrome, x - w * 0.28, 0.7, z + d / 2 - 0.95))

  // Center free weights
  gymDumbbellRack(group, x - 0.2, z + 0.35, 'floor')
  gymBench(group, x - 0.9, z - 0.35, false)
  gymBench(group, x + 0.55, z - 0.15, true)

  // Medicine ball rack
  group.add(gymCyl(0.035, 0.035, 1.85, mats.gymChrome, x + w * 0.28, 0.95, z + d / 2 - 0.55))
  for (const [oy, r] of [
    [0.4, 0.16],
    [0.78, 0.15],
    [1.12, 0.14],
    [1.42, 0.12],
  ] as const) {
    group.add(gymSphere(r, mats.gymBlack, x + w * 0.28, oy, z + d / 2 - 0.55))
  }

  // Treadmills
  gymTreadmill(group, x + w * 0.22, z - d * 0.05, -1)
  gymTreadmill(group, x + w * 0.38, z - d * 0.05, -1)
  gymTreadmill(group, x - w * 0.3, z - d * 0.22, -1)
  gymTreadmill(group, x - w * 0.14, z - d * 0.22, -1)

  // Bike + kettlebells
  gymBike(group, x + w * 0.32, z + d * 0.15)
  group.add(gymCyl(0.04, 0.04, 0.95, mats.gymChrome, x + w * 0.42, 0.55, z + d * 0.28))
  for (const oy of [0.32, 0.52, 0.72]) {
    group.add(gymSphere(0.09, mats.gymBlack, x + w * 0.42, oy, z + d * 0.28))
    group.add(gymCyl(0.02, 0.02, 0.08, mats.gymChrome, x + w * 0.42, oy + 0.08, z + d * 0.28))
  }

  // Soft cabinet
  group.add(box(0.5, 0.8, 0.38, mats.counter, x + w * 0.15, 0.45, z - d / 2 + 0.45))
  group.add(gymCyl(0.02, 0.02, 0.35, mats.gymChrome, x + w * 0.15, 0.55, z - d / 2 + 0.65, 0, 0, Math.PI / 2))

  gymPlant(group, x - w / 2 + 0.45, z - d / 2 + 0.45)
  gymPlant(group, x + w / 2 - 0.45, z - d / 2 + 0.45)

  // High windows with chrome frames
  for (const ox of [-w * 0.22, w * 0.18]) {
    group.add(box(0.95, 0.6, 0.05, mats.glass, x + ox, 2.35, z + d / 2 - 0.08))
    group.add(gymCyl(0.02, 0.02, 1.0, mats.gymChrome, x + ox, 2.08, z + d / 2 - 0.05, 0, 0, Math.PI / 2))
    group.add(gymCyl(0.02, 0.02, 1.0, mats.gymChrome, x + ox, 2.62, z + d / 2 - 0.05, 0, 0, Math.PI / 2))
  }
}

function gameDecor(room: RoomRect, group: THREE.Group): void {
  smoothSofa(group, room.x - 0.8, 0.32, room.z + 0.9, 2.2, 0.65, mats.sofa, true)
  smoothSofa(group, room.x + 1.0, 0.32, room.z - 0.8, 2.2, 0.65, mats.sofa, true)
  group.add(box(1.5, 0.85, 0.08, mats.monitor, room.x, 1.15, room.z - room.d / 2 + 0.18))
  group.add(box(1.3, 0.7, 0.04, mats.screen, room.x, 1.15, room.z - room.d / 2 + 0.24))
  smoothTable(group, room.x - 1.5, 0.42, room.z - 0.2, 0.4, mats.table, mats.gymChrome, true)
}

function bossDecor(room: RoomRect, group: THREE.Group): void {
  group.add(box(2.6, 0.08, 1.3, mats.deskTop, room.x, 0.78, room.z - 0.5))
  group.add(cyl(0.08, 0.1, 0.65, mats.gymChrome, room.x - 0.9, 0.4, room.z - 0.5))
  group.add(cyl(0.08, 0.1, 0.65, mats.gymChrome, room.x + 0.9, 0.4, room.z - 0.5))
  group.add(cyl(0.08, 0.1, 0.65, mats.gymChrome, room.x - 0.9, 0.4, room.z - 0.9))
  group.add(cyl(0.08, 0.1, 0.65, mats.gymChrome, room.x + 0.9, 0.4, room.z - 0.9))
  group.add(cyl(0.26, 0.26, 0.1, mats.chair, room.x, 0.52, room.z - 1.45))
  group.add(capsule(0.12, 0.5, mats.chair, room.x, 0.9, room.z - 1.45))
  group.add(cyl(0.04, 0.04, 0.4, mats.gymChrome, room.x, 0.28, room.z - 1.45))
  smoothSofa(group, room.x - 1.7, 0.28, room.z + 1.35, 1.4, 0.5, mats.sofa, true)
  smoothSofa(group, room.x + 1.7, 0.28, room.z + 1.35, 1.4, 0.5, mats.sofa, true)
  group.add(box(2.0, 1.2, 0.06, mats.board, room.x, 1.6, room.z - room.d / 2 + 0.14))
}

function sleepingDecor(room: RoomRect, group: THREE.Group): void {
  for (const ox of [-1.5, 1.4]) {
    group.add(box(1.25, 0.28, 2.0, mats.bed, room.x + ox, 0.28, room.z - 0.25))
    group.add(capsule(0.14, 0.7, mats.sofa, room.x + ox, 0.52, room.z - 1.05, 0, 0, Math.PI / 2))
    group.add(cyl(0.04, 0.04, 0.28, mats.gymChrome, room.x + ox - 0.45, 0.14, room.z - 0.9))
    group.add(cyl(0.04, 0.04, 0.28, mats.gymChrome, room.x + ox + 0.45, 0.14, room.z - 0.9))
    group.add(cyl(0.04, 0.04, 0.28, mats.gymChrome, room.x + ox - 0.45, 0.14, room.z + 0.55))
    group.add(cyl(0.04, 0.04, 0.28, mats.gymChrome, room.x + ox + 0.45, 0.14, room.z + 0.55))
  }
  smoothPlant(group, room.x, room.z + 1.55, 1.05, mats.gymBluePot, mats.foliage, mats.plant)
}

function poolDecor(room: RoomRect, group: THREE.Group): void {
  group.add(floorFor(room, mats.waterDeep))
  const water = box(room.w - 0.25, 0.12, room.d - 0.25, mats.water, room.x, 0.16, room.z)
  water.castShadow = false
  group.add(water)
  group.add(box(room.w + 0.8, 0.06, room.d + 0.8, mats.path, room.x, 0.05, room.z))
  // Soft loungers
  for (const ox of [-1.3, 0.2, 1.5]) {
    const lx = room.x + ox
    const lz = room.z + room.d / 2 + 0.9
    group.add(capsule(0.16, 0.9, mats.lounger, lx, 0.28, lz, Math.PI / 2, 0, 0))
    group.add(capsule(0.14, 0.2, mats.lounger, lx, 0.42, lz + 0.55))
    group.add(cyl(0.03, 0.03, 0.25, mats.gymChrome, lx - 0.18, 0.14, lz - 0.35))
    group.add(cyl(0.03, 0.03, 0.25, mats.gymChrome, lx + 0.18, 0.14, lz - 0.35))
  }
}

function tree(group: THREE.Group, x: number, z: number, scale = 1): void {
  group.add(cyl(0.1 * scale, 0.14 * scale, 0.75 * scale, mats.trunk, x, 0.4 * scale, z))
  group.add(sphere(0.55 * scale, mats.foliage, x, 1.05 * scale, z))
  group.add(sphere(0.4 * scale, mats.plant, x + 0.15 * scale, 1.4 * scale, z - 0.1 * scale))
  group.add(sphere(0.35 * scale, mats.foliage, x - 0.12 * scale, 1.35 * scale, z + 0.12 * scale))
}

function parkDecor(room: RoomRect, group: THREE.Group): void {
  group.add(floorFor(room, mats.grass))
  group.add(box(1.2, 0.05, room.d + 0.4, mats.path, room.x, 0.09, room.z))
  group.add(box(room.w + 0.4, 0.05, 1.2, mats.path, room.x, 0.09, room.z))
  smoothSofa(group, room.x + 1.1, 0.28, room.z + room.d / 2 + 0.55, 1.4, 0.4, mats.sofa, true)
  smoothSofa(group, room.x - 1.1, 0.28, room.z - room.d / 2 - 0.55, 1.4, 0.4, mats.sofa, true)
  tree(group, room.x + room.w * 0.28, room.z - room.d * 0.28, 1.1)
  tree(group, room.x - room.w * 0.28, room.z + room.d * 0.28, 0.95)
  tree(group, room.x + room.w * 0.08, room.z + room.d * 0.32, 0.8)
  smoothPlant(group, room.x - room.w * 0.35, room.z, 0.95, mats.pot, mats.foliage, mats.plant)
}
function courtyardPath(room: RoomRect, group: THREE.Group): void {
  // Inner yard fill (corridors overlay with a darker strip)
  group.add(floorFor(room, mats.path))
  group.add(box(room.w + 0.4, 0.04, 0.35, mats.frame, room.x, 0.08, room.z + room.d / 2))
  group.add(box(room.w + 0.4, 0.04, 0.35, mats.frame, room.x, 0.08, room.z - room.d / 2))
  group.add(box(0.35, 0.04, room.d + 0.4, mats.frame, room.x + room.w / 2, 0.08, room.z))
  group.add(box(0.35, 0.04, room.d + 0.4, mats.frame, room.x - room.w / 2, 0.08, room.z))
}

function corridorDecor(room: RoomRect, group: THREE.Group): void {
  const m = box(room.w, 0.1, room.d, mats.corridor, room.x, 0.07, room.z)
  m.receiveShadow = true
  m.castShadow = false
  group.add(m)
  // Inner edge line so the walk strip reads against pool/park
  if (room.w >= room.d) {
    const edgeZ = room.id.includes('north') ? room.z - room.d / 2 : room.z + room.d / 2
    group.add(box(room.w - 0.2, 0.03, 0.12, mats.frame, room.x, 0.13, edgeZ))
  } else {
    const edgeX = room.id.includes('west') ? room.x + room.w / 2 : room.x - room.w / 2
    group.add(box(0.12, 0.03, room.d - 0.2, mats.frame, edgeX, 0.13, room.z))
  }
}
const ROOM_TITLES: Partial<Record<RoomRect['kind'], string>> = {
  pantry: 'PANTRY',
  meeting: 'MEETING',
  gym: 'GYM',
  game: 'GAME',
  boss: 'BOSS',
  sleeping: 'SLEEPING',
  pool: 'POOL',
  park: 'PARK',
}

/**
 * Standing room nameplate (CSS2D) — always faces the camera like avatar chips,
 * floating above the room so roofs/walls never hide it.
 */
function standingLabel(
  room: RoomRect,
  group: THREE.Group,
  primary: string,
  secondary?: string,
  accent = 0x64748b,
): void {
  const el = document.createElement('div')
  el.className = 'room-label'
  el.style.borderColor = `#${accent.toString(16).padStart(6, '0')}`
  const name = document.createElement('span')
  name.className = 'room-label-name'
  name.textContent = primary
  el.appendChild(name)
  if (secondary) {
    const role = document.createElement('span')
    role.className = 'room-label-role'
    role.textContent = secondary
    el.appendChild(role)
  }
  const label = new CSS2DObject(el)
  const open = room.kind === 'pool' || room.kind === 'park'
  label.position.set(room.x, open ? 1.6 : WALL_TALL + 0.55, room.z)
  group.add(label)
}

function addRoomLabel(room: RoomRect, group: THREE.Group, theme?: RoomTheme): void {
  if (room.kind === 'profile' && room.profile) {
    standingLabel(room, group, room.profile, theme?.title ?? 'Agent', theme?.accent ?? 0x64748b)
    return
  }
  const title = ROOM_TITLES[room.kind]
  if (!title) return
  const accent =
    room.kind === 'pool'
      ? 0x3a9fd4
      : room.kind === 'park'
        ? 0x4f8f5a
        : room.kind === 'gym'
          ? 0x4a5564
          : room.kind === 'game'
            ? 0x7c6bc4
            : room.kind === 'boss'
              ? 0xb8860b
              : room.kind === 'sleeping'
                ? 0x6b8cae
                : 0x64748b
  standingLabel(room, group, title, undefined, accent)
}

function exterior(plan: OfficePlan, root: THREE.Group): void {
  const cx = (plan.bounds.minX + plan.bounds.maxX) / 2
  const cz = (plan.bounds.minZ + plan.bounds.maxZ) / 2
  const slabW = plan.bounds.maxX - plan.bounds.minX
  const slabD = plan.bounds.maxZ - plan.bounds.minZ
  const ground = box(slabW, 0.12, slabD, mats.exterior, cx, -0.06, cz)
  ground.receiveShadow = true
  ground.castShadow = false
  root.add(ground)

  // Street south of the sleeping/game/boss row
  const roadZ = plan.bounds.minZ + 1.2
  root.add(box(slabW * 0.7, 0.06, 2.4, mats.asphalt, cx, 0.02, roadZ))
  root.add(box(slabW * 0.65, 0.04, 0.08, mats.roadLine, cx, 0.06, roadZ))

  // Perimeter trees
  const trees: Array<[number, number, number]> = [
    [plan.bounds.minX + 1.5, plan.bounds.maxZ - 1.2, 1],
    [plan.bounds.maxX - 1.5, plan.bounds.maxZ - 1.5, 1.15],
    [plan.bounds.minX + 2, plan.bounds.minZ + 2.5, 0.9],
    [plan.bounds.maxX - 2, plan.bounds.minZ + 2.2, 1.05],
    [plan.bounds.minX + 1.2, 0, 0.85],
    [plan.bounds.maxX - 1.2, 2, 0.95],
  ]
  for (const [x, z, s] of trees) tree(root, x, z, s)
}

export function buildOffice(
  plan: OfficePlan,
  themes: Record<string, RoomTheme> = {},
): THREE.Group {
  const root = new THREE.Group()
  root.name = 'office'
  exterior(plan, root)

  for (const room of plan.rooms) {
    const g = new THREE.Group()
    g.name = room.id
    const theme = room.profile ? themes[room.profile] : undefined

    if (room.kind === 'courtyard') {
      courtyardPath(room, g)
    } else if (room.kind === 'corridor') {
      corridorDecor(room, g)
    } else if (room.kind === 'pool') {
      poolDecor(room, g)
      addRoomLabel(room, g)
    } else if (room.kind === 'park') {
      parkDecor(room, g)
      addRoomLabel(room, g)
    } else if (room.kind === 'gym') {
      wallsFor(room, g)
      gymDecor(room, g)
      addRoomLabel(room, g)
    } else if (room.kind === 'profile' && theme) {
      room.floorColor = theme.floor
      g.add(floorFor(room))
      wallsFor(room, g)
      wallpaper(room, g, theme)
      buildProfileDiorama(room, g, theme)
      addRoomLabel(room, g, theme)
    } else {
      g.add(floorFor(room))
      wallsFor(room, g)
      if (room.kind === 'meeting') meetingFurniture(room, g)
      else if (room.kind === 'pantry') pantryFurniture(room, g)
      else if (room.kind === 'game') gameDecor(room, g)
      else if (room.kind === 'boss') bossDecor(room, g)
      else if (room.kind === 'sleeping') sleepingDecor(room, g)
      else if (room.kind === 'profile') {
        const fallback: RoomTheme = {
          title: room.profile || 'Agent',
          tagline: room.profile || '',
          accent: 0x64748b,
          floor: room.floorColor,
          wall: 0xe8ecf2,
          chair: 0x4a5564,
          decor: 'default',
        }
        wallpaper(room, g, fallback)
        buildProfileDiorama(room, g, fallback)
        addRoomLabel(room, g, fallback)
      }
      if (
        room.kind === 'meeting' ||
        room.kind === 'pantry' ||
        room.kind === 'game' ||
        room.kind === 'boss' ||
        room.kind === 'sleeping'
      ) {
        addRoomLabel(room, g)
      }
    }
    root.add(g)
  }

  return root
}
