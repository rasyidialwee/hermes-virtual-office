/**
 * Dense isometric room dioramas — L-desks, shelves, plants, frames, role kits.
 * Inspired by cozy "3d room" references (mint/peach desks, dual monitors, lived-in clutter).
 */
import * as THREE from 'three'
import type { RoomTheme } from '@/lib/hermes/soul'
import type { RoomRect } from './plan'
import { box, capsule, cyl, smoothChair, smoothPlant, smoothSofa, sphere } from './prims'

function mat(color: number, roughness = 0.7, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

const wood = mat(0xe8d7c0, 0.65)
const woodDark = mat(0xc4a882, 0.7)
const white = mat(0xf4f1ec, 0.55)
const peach = mat(0xf0c7a8, 0.6)
const silver = mat(0xc5ced8, 0.35, 0.45)
const black = mat(0x2a2f38, 0.4)
const foliage = mat(0x4f9a5a, 0.85)
const foliageDark = mat(0x3a7a45, 0.9)
const potClay = mat(0xe8a87c, 0.75)
const potWhite = mat(0xeef2f6, 0.55)
const frameGold = mat(0xd4b896, 0.5)
const rugBase = mat(0xdce7f2, 0.95)

function glow(color: number, emissive: number, intensity = 0.55): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    roughness: 0.35,
  })
}

function panelTexture(kind: 'chart-up' | 'chart-down' | 'code' | 'ledger' | 'desktop' | 'soft'): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 320
  const ctx = c.getContext('2d')!

  if (kind === 'chart-up' || kind === 'chart-down') {
    ctx.fillStyle = '#0b1220'
    ctx.fillRect(0, 0, 512, 320)
    ctx.strokeStyle = '#1e293b'
    for (let i = 0; i < 10; i++) {
      ctx.beginPath()
      ctx.moveTo(0, (i / 9) * 320)
      ctx.lineTo(512, (i / 9) * 320)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo((i / 9) * 512, 0)
      ctx.lineTo((i / 9) * 512, 320)
      ctx.stroke()
    }
    const up = kind === 'chart-up'
    ctx.strokeStyle = up ? '#22c55e' : '#ef4444'
    ctx.fillStyle = up ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'
    ctx.lineWidth = 5
    ctx.beginPath()
    const pts: Array<[number, number]> = []
    for (let i = 0; i <= 14; i++) {
      const px = 20 + (i / 14) * 472
      const wave = Math.sin(i * 0.65) * 32 + Math.cos(i * 0.3) * 16
      const trend = up ? (i / 14) * -100 : (i / 14) * 100
      const py = 170 + wave + trend
      pts.push([px, py])
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
    ctx.lineTo(pts[pts.length - 1][0], 300)
    ctx.lineTo(pts[0][0], 300)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = up ? '#86efac' : '#fca5a5'
    ctx.font = 'bold 36px sans-serif'
    ctx.fillText(up ? 'BTC +2.4%' : 'ETH −1.8%', 24, 48)
  } else if (kind === 'code') {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 512, 320)
    const lines: Array<[string, string]> = [
      ['# deploy pipeline', '#64748b'],
      ['async def build():', '#7dd3fc'],
      ['  await tests.run()', '#a5b4fc'],
      ['  ship(cfg, env)', '#86efac'],
      ['✓ 48 passed', '#94a3b8'],
      ['git push origin main', '#fcd34d'],
      ['ready ✓', '#4ade80'],
    ]
    ctx.font = '24px monospace'
    lines.forEach(([t, col], i) => {
      ctx.fillStyle = col
      ctx.fillText(t, 24, 42 + i * 38)
    })
  } else if (kind === 'ledger') {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, 512, 320)
    ctx.fillStyle = '#0f766e'
    ctx.font = 'bold 30px sans-serif'
    ctx.fillText('Q4 LEDGER', 24, 42)
    ;['Revenue  $128k', 'OPEX     $41k', 'Payroll  $62k', 'Tax      $9k', 'Net      $16k'].forEach(
      (row, i) => {
        ctx.fillStyle = '#334155'
        ctx.font = '22px monospace'
        ctx.fillText(row, 36, 90 + i * 40)
      },
    )
  } else if (kind === 'soft') {
    const g = ctx.createLinearGradient(0, 0, 512, 320)
    g.addColorStop(0, '#fdf2f8')
    g.addColorStop(1, '#fce7f3')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 320)
    ctx.fillStyle = '#db2777'
    ctx.font = 'bold 40px sans-serif'
    ctx.fillText('♥ lounge', 160, 160)
  } else {
    const g = ctx.createLinearGradient(0, 0, 512, 320)
    g.addColorStop(0, '#fda4af')
    g.addColorStop(0.5, '#fdba74')
    g.addColorStop(1, '#86efac')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 320)
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.arc(380, 80, 50, 0, Math.PI * 2)
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 4
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function screenPlane(
  group: THREE.Group,
  w: number,
  h: number,
  tex: THREE.CanvasTexture,
  x: number,
  y: number,
  z: number,
  rotY = 0,
): void {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
  )
  mesh.position.set(x, y, z)
  mesh.rotation.y = rotY
  group.add(mesh)
}

type Wing = NonNullable<RoomRect['wing']>

function facingOf(wing: Wing): number {
  return wing === 'north' || wing === 'east' ? -1 : 1
}

function alongXOf(wing: Wing): boolean {
  return wing === 'east' || wing === 'west'
}

/** Tall-wall anchor nudged into the room. */
function wallFace(room: RoomRect, along = 0): { x: number; z: number; rotY: number } {
  const { x, z, w, d, wing } = room
  const inset = 0.2
  if (wing === 'north') return { x: x + along, z: z + d / 2 - inset, rotY: Math.PI }
  if (wing === 'south') return { x: x + along, z: z - d / 2 + inset, rotY: 0 }
  if (wing === 'east') return { x: x + w / 2 - inset, z: z + along, rotY: -Math.PI / 2 }
  return { x: x - w / 2 + inset, z: z + along, rotY: Math.PI / 2 }
}

function sideFace(room: RoomRect, along = 0): { x: number; z: number; rotY: number } {
  const { x, z, w, d, wing } = room
  const inset = 0.2
  // Side wall = west face for north rooms, etc.
  if (wing === 'north') return { x: x - w / 2 + inset, z: z + along, rotY: Math.PI / 2 }
  if (wing === 'south') return { x: x - w / 2 + inset, z: z + along, rotY: Math.PI / 2 }
  if (wing === 'east') return { x: x + along, z: z + d / 2 - inset, rotY: Math.PI }
  return { x: x + along, z: z + d / 2 - inset, rotY: Math.PI }
}

function plant(group: THREE.Group, x: number, z: number, scale = 1, potColor = potClay): void {
  smoothPlant(group, x, z, scale, potColor, foliage, foliageDark)
}

function booksOnShelf(group: THREE.Group, x: number, y: number, z: number, alongX: boolean, n = 6): void {
  const colors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xf43f5e, 0x0ea5e9]
  for (let i = 0; i < n; i++) {
    const c = mat(colors[i % colors.length], 0.7)
    const t = 0.08 + (i % 3) * 0.02
    const h = 0.22 + (i % 4) * 0.04
    if (alongX) group.add(box(t, h, 0.18, c, x, y + h / 2, z + (i - n / 2) * 0.14))
    else group.add(box(0.18, h, t, c, x + (i - n / 2) * 0.14, y + h / 2, z))
  }
}

function framedArt(
  group: THREE.Group,
  w: number,
  h: number,
  fill: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
): void {
  group.add(box(alongDepth(w, 0.06, rotY).w, h + 0.08, alongDepth(w, 0.06, rotY).d, frameGold, x, y, z))
  const inner = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.85, h * 0.85),
    new THREE.MeshBasicMaterial({ color: fill, side: THREE.DoubleSide }),
  )
  inner.position.set(x, y, z)
  inner.rotation.y = rotY
  // nudge slightly into room
  const nx = Math.sin(rotY) * 0.04
  const nz = Math.cos(rotY) * 0.04
  inner.position.x += nx
  inner.position.z += nz
  group.add(inner)
}

function alongDepth(w: number, thick: number, rotY: number): { w: number; d: number } {
  const axial = Math.abs(Math.sin(rotY)) > 0.5
  return axial ? { w: thick, d: w } : { w, d: thick }
}

function officeChair(group: THREE.Group, x: number, y: number, z: number, theme: RoomTheme, alongX: boolean): void {
  smoothChair(group, x, y, z, mat(theme.chair, 0.75), silver, alongX)
}

function deskLamp(group: THREE.Group, x: number, y: number, z: number): void {
  group.add(cyl(0.09, 0.09, 0.04, silver, x, y, z))
  group.add(cyl(0.018, 0.018, 0.42, silver, x, y + 0.24, z))
  group.add(capsule(0.07, 0.12, mat(0xf8fafc, 0.4), x + 0.1, y + 0.48, z, 0, 0, Math.PI / 2))
  group.add(sphere(0.06, glow(0xfde68a, 0xfbbf24, 0.8), x + 0.1, y + 0.42, z, 12))
}

function monitor(
  group: THREE.Group,
  cx: number,
  cy: number,
  cz: number,
  facing: number,
  alongX: boolean,
  tex: THREE.CanvasTexture,
  w = 0.95,
  h = 0.65,
): void {
  if (alongX) {
    group.add(box(0.06, h + 0.08, w + 0.08, black, cx + facing * 0.02, cy, cz))
    screenPlane(group, w, h, tex, cx + facing * 0.07, cy, cz, facing > 0 ? -Math.PI / 2 : Math.PI / 2)
    group.add(cyl(0.03, 0.03, 0.28, silver, cx, cy - h / 2 - 0.14, cz))
    group.add(cyl(0.14, 0.14, 0.04, silver, cx, cy - h / 2 - 0.3, cz))
  } else {
    group.add(box(w + 0.08, h + 0.08, 0.06, black, cx, cy, cz + facing * 0.02))
    screenPlane(group, w, h, tex, cx, cy, cz + facing * 0.07, facing > 0 ? 0 : Math.PI)
    group.add(cyl(0.03, 0.03, 0.28, silver, cx, cy - h / 2 - 0.14, cz))
    group.add(cyl(0.14, 0.14, 0.04, silver, cx, cy - h / 2 - 0.3, cz))
  }
}

/** Shared cozy base: L-desk, chair, rug, plants, shelves, lamp, window glow. */
function cozyBase(room: RoomRect, group: THREE.Group, theme: RoomTheme): {
  facing: number
  alongX: boolean
  desk: { x: number; z: number }
} {
  const wing = (room.wing || 'north') as Wing
  const { desk, x, z, w, d } = room
  const facing = facingOf(wing)
  const alongX = alongXOf(wing)
  const accent = mat(theme.accent, 0.55)

  // Soft area rug
  group.add(
    box(alongX ? 2.4 : 3.4, 0.035, alongX ? 3.4 : 2.4, rugBase, desk.x, 0.09, desk.z),
  )
  group.add(
    box(alongX ? 1.6 : 2.4, 0.04, alongX ? 2.4 : 1.6, accent, desk.x, 0.1, desk.z),
  )

  // L-shaped desk (main + return) with peach drawers
  if (alongX) {
    group.add(box(1.15, 0.08, 2.8, wood, desk.x, 0.8, desk.z))
    group.add(box(1.0, 0.08, 1.3, wood, desk.x - facing * 0.9, 0.8, desk.z + 0.75))
    group.add(box(0.95, 0.55, 1.1, peach, desk.x, 0.42, desk.z - 0.7))
    group.add(box(0.95, 0.55, 0.9, white, desk.x, 0.42, desk.z + 0.85))
    group.add(box(0.7, 0.55, 0.9, peach, desk.x - facing * 0.9, 0.42, desk.z + 0.75))
    // Keyboard strip
    group.add(box(0.35, 0.03, 0.7, black, desk.x - facing * 0.25, 0.86, desk.z - 0.15))
  } else {
    group.add(box(2.8, 0.08, 1.15, wood, desk.x, 0.8, desk.z))
    group.add(box(1.3, 0.08, 1.0, wood, desk.x + 0.75, 0.8, desk.z - facing * 0.9))
    group.add(box(1.1, 0.55, 0.95, peach, desk.x - 0.7, 0.42, desk.z))
    group.add(box(0.9, 0.55, 0.95, white, desk.x + 0.85, 0.42, desk.z))
    group.add(box(0.9, 0.55, 0.7, peach, desk.x + 0.75, 0.42, desk.z - facing * 0.9))
    group.add(box(0.7, 0.03, 0.35, black, desk.x - 0.15, 0.86, desk.z - facing * 0.25))
  }

  // Chair in the L crook
  if (alongX) officeChair(group, desk.x - facing * 0.95, 0.55, desk.z, theme, alongX)
  else officeChair(group, desk.x, 0.55, desk.z - facing * 0.95, theme, alongX)

  // Floating shelf on side wall + books
  const shelf = sideFace(room, alongX ? 0.4 : -0.2)
  if (alongX) {
    group.add(box(0.22, 0.06, 1.8, woodDark, shelf.x, 2.15, shelf.z))
    booksOnShelf(group, shelf.x, 2.18, shelf.z, true, 7)
  } else {
    group.add(box(1.8, 0.06, 0.22, woodDark, shelf.x, 2.15, shelf.z))
    booksOnShelf(group, shelf.x, 2.18, shelf.z, false, 7)
  }

  // Window glow on back wall
  const win = wallFace(room, alongX ? 1.4 : 1.6)
  const winMat = glow(0xfef3c7, 0xfde68a, 0.65)
  if (alongX) group.add(box(0.06, 1.4, 1.5, winMat, win.x, 1.7, win.z))
  else group.add(box(1.5, 1.4, 0.06, winMat, win.x, 1.7, win.z))
  // Blind slats
  for (let i = 0; i < 5; i++) {
    const yy = 1.15 + i * 0.28
    if (alongX) group.add(box(0.04, 0.04, 1.45, woodDark, win.x + facing * 0.04, yy, win.z))
    else group.add(box(1.45, 0.04, 0.04, woodDark, win.x, yy, win.z - facing * 0.04))
  }

  // Floor plants
  const cornerX = alongX ? x - facing * (w * 0.28) : x - w * 0.32
  const cornerZ = alongX ? z - d * 0.28 : z - facing * (d * 0.28)
  plant(group, cornerX, cornerZ, 1.15, potClay)
  plant(group, desk.x + (alongX ? 0.15 : 1.35), desk.z + (alongX ? 1.35 : 0.1), 0.55, potWhite)

  // Desk lamp + mug + notebooks
  if (alongX) {
    deskLamp(group, desk.x + facing * 0.15, 0.86, desk.z + 1.0)
    group.add(cyl(0.07, 0.06, 0.18, mat(0x78716c), desk.x - facing * 0.15, 0.95, desk.z - 1.0))
    group.add(box(0.28, 0.04, 0.22, mat(0xf5f5f4), desk.x, 0.86, desk.z + 0.35))
    group.add(box(0.26, 0.03, 0.2, mat(0xe7e5e4), desk.x, 0.9, desk.z + 0.35))
  } else {
    deskLamp(group, desk.x + 1.0, 0.86, desk.z + facing * 0.15)
    group.add(cyl(0.07, 0.06, 0.18, mat(0x78716c), desk.x - 1.0, 0.95, desk.z - facing * 0.15))
    group.add(box(0.22, 0.04, 0.28, mat(0xf5f5f4), desk.x + 0.35, 0.86, desk.z))
    group.add(box(0.2, 0.03, 0.26, mat(0xe7e5e4), desk.x + 0.35, 0.9, desk.z))
  }

  // Small framed prints on side wall
  const art1 = sideFace(room, alongX ? -1.1 : 1.0)
  framedArt(group, 0.55, 0.45, 0xbee3db, art1.x, 1.55, art1.z, art1.rotY)
  const art2 = sideFace(room, alongX ? -1.7 : 1.55)
  framedArt(group, 0.4, 0.5, 0xffd8be, art2.x, 1.85, art2.z, art2.rotY)

  return { facing, alongX, desk }
}

/** Freestanding TV facing the courtyard glass — readable from the isometric camera. */
function courtyardFacingTV(
  group: THREE.Group,
  room: RoomRect,
  tex: THREE.CanvasTexture,
  alongX: boolean,
  ox = 0,
): void {
  const { x, z, w, d, wing } = room
  let tx = x
  let tz = z
  let rotY = Math.PI
  if (wing === 'north') {
    tx = x + ox
    tz = z - d * 0.18
    rotY = Math.PI // face courtyard (−z)
  } else if (wing === 'south') {
    tx = x + ox
    tz = z + d * 0.18
    rotY = 0
  } else if (wing === 'east') {
    tx = x - w * 0.18
    tz = z + ox
    rotY = Math.PI / 2
  } else {
    tx = x + w * 0.18
    tz = z + ox
    rotY = -Math.PI / 2
  }
  const tw = 2.6
  const th = 1.7
  group.add(box(alongX ? 0.14 : tw + 0.18, th + 0.18, alongX ? tw + 0.18 : 0.14, black, tx, 1.6, tz))
  // Nudge plane in front of the bezel so the chart texture is visible
  const fx = Math.sin(rotY) * 0.1
  const fz = Math.cos(rotY) * 0.1
  screenPlane(group, tw, th, tex, tx + fx, 1.6, tz + fz, rotY)
  group.add(box(0.22, 0.75, 0.22, silver, tx, 0.55, tz))
  group.add(box(0.85, 0.1, 0.5, silver, tx, 0.16, tz))
}

function traderKit(room: RoomRect, group: THREE.Group, facing: number, alongX: boolean): void {
  const { desk } = room
  const up = panelTexture('chart-up')
  const down = panelTexture('chart-down')
  const deskScreen = panelTexture('desktop')

  // Dual desk monitors
  if (alongX) {
    monitor(group, desk.x + facing * 0.35, 1.35, desk.z - 0.55, facing, true, up, 1.05, 0.72)
    monitor(group, desk.x + facing * 0.35, 1.35, desk.z + 0.45, facing, true, deskScreen, 1.05, 0.72)
  } else {
    monitor(group, desk.x - 0.55, 1.35, desk.z + facing * 0.35, facing, false, up, 1.05, 0.72)
    monitor(group, desk.x + 0.45, 1.35, desk.z + facing * 0.35, facing, false, deskScreen, 1.05, 0.72)
  }

  // Huge freestanding chart TVs facing courtyard (visible from orbit)
  courtyardFacingTV(group, room, up, alongX, -0.9)
  courtyardFacingTV(group, room, down, alongX, 0.95)

  // Full-wall chart strip on the tall back wall
  const a = wallFace(room, alongX ? -1.3 : -1.5)
  const b = wallFace(room, alongX ? 1.3 : 1.5)
  const mid = wallFace(room, 0)
  if (alongX) group.add(box(0.12, 1.8, 4.0, black, mid.x, 1.9, mid.z))
  else group.add(box(4.0, 1.8, 0.12, black, mid.x, 1.9, mid.z))
  screenPlane(
    group,
    1.8,
    1.55,
    up,
    a.x + Math.sin(a.rotY) * 0.08,
    1.9,
    a.z + Math.cos(a.rotY) * 0.08,
    a.rotY,
  )
  screenPlane(
    group,
    1.8,
    1.55,
    down,
    b.x + Math.sin(b.rotY) * 0.08,
    1.9,
    b.z + Math.cos(b.rotY) * 0.08,
    b.rotY,
  )

  const tick = wallFace(room, 0)
  group.add(box(alongX ? 0.12 : 4.2, 0.22, alongX ? 4.2 : 0.12, glow(0x22c55e, 0x14532d, 0.85), tick.x, 2.85, tick.z))

  const sx = alongX ? room.x : room.x + 2.4
  const sz = alongX ? room.z + (room.wing === 'east' ? -2.2 : 2.2) : room.z - facing * 2.2
  group.add(box(alongX ? 0.7 : 1.6, 0.42, alongX ? 1.6 : 0.7, mat(0x1e293b, 0.8), sx, 0.3, sz))
  group.add(box(alongX ? 0.22 : 1.6, 0.4, alongX ? 1.6 : 0.22, mat(0x334155, 0.8), sx - (alongX ? facing * 0.3 : 0), 0.55, sz))
}

function engineerKit(room: RoomRect, group: THREE.Group, facing: number, alongX: boolean): void {
  const { desk, x, z } = room
  const code = panelTexture('code')
  const deskScreen = panelTexture('desktop')

  // Triple monitors
  if (alongX) {
    for (const oz of [-0.85, 0, 0.85]) {
      monitor(group, desk.x + facing * 0.38, 1.35, desk.z + oz, facing, true, oz === 0 ? code : deskScreen, 0.72, 0.58)
    }
  } else {
    for (const ox of [-0.85, 0, 0.85]) {
      monitor(group, desk.x + ox, 1.35, desk.z + facing * 0.38, facing, false, ox === 0 ? code : deskScreen, 0.72, 0.58)
    }
  }

  // Freestanding code display facing courtyard + wall board
  courtyardFacingTV(group, room, code, alongX, 0)
  const board = wallFace(room, alongX ? -0.5 : -0.55)
  if (alongX) group.add(box(0.1, 1.55, 2.2, mat(0x334155), board.x, 1.75, board.z))
  else group.add(box(2.2, 1.55, 0.1, mat(0x334155), board.x, 1.75, board.z))
  screenPlane(group, 1.9, 1.3, code, board.x, 1.75, board.z, board.rotY)
  // Peg tools
  for (const o of [-0.7, -0.2, 0.3, 0.8]) {
    if (alongX) group.add(box(0.14, 0.1, 0.35, mat(0xf59e0b), board.x + facing * 0.12, 2.55, board.z + o))
    else group.add(box(0.35, 0.1, 0.14, mat(0xf59e0b), board.x + o, 2.55, board.z - facing * 0.12))
  }

  // Server rack with LEDs
  const rack = wallFace(room, alongX ? 1.7 : 1.85)
  group.add(box(alongX ? 0.7 : 0.55, 1.6, alongX ? 0.55 : 0.7, mat(0x1e293b), rack.x, 0.85, rack.z))
  for (let i = 0; i < 6; i++) {
    const led = glow(i % 2 ? 0x22c55e : 0x38bdf8, i % 2 ? 0x14532d : 0x0c4a6e, 0.85)
    if (alongX) group.add(box(0.55, 0.08, 0.08, led, rack.x + facing * 0.18, 0.35 + i * 0.25, rack.z))
    else group.add(box(0.08, 0.08, 0.55, led, rack.x, 0.35 + i * 0.25, rack.z - facing * 0.18))
  }

  // Workbench + PC tower under desk
  if (alongX) {
    group.add(box(1.0, 0.08, 1.5, mat(0xb7c0cc), x - facing * 2.0, 0.88, z + 1.5))
    group.add(box(0.9, 0.7, 1.4, woodDark, x - facing * 2.0, 0.42, z + 1.5))
    group.add(box(0.35, 0.55, 0.55, black, desk.x + facing * 0.2, 0.4, desk.z - 1.15))
    group.add(box(0.12, 0.08, 0.12, glow(0x22c55e, 0x14532d, 0.9), desk.x + facing * 0.35, 0.55, desk.z - 1.15))
  } else {
    group.add(box(1.5, 0.08, 1.0, mat(0xb7c0cc), x + 2.15, 0.88, z - facing * 1.7))
    group.add(box(1.4, 0.7, 0.9, woodDark, x + 2.15, 0.42, z - facing * 1.7))
    group.add(box(0.55, 0.55, 0.35, black, desk.x - 1.15, 0.4, desk.z + facing * 0.2))
    group.add(box(0.12, 0.08, 0.12, glow(0x22c55e, 0x14532d, 0.9), desk.x - 1.15, 0.55, desk.z + facing * 0.35))
  }
}

function financeKit(room: RoomRect, group: THREE.Group, facing: number, alongX: boolean): void {
  const { desk } = room
  const ledger = panelTexture('ledger')
  courtyardFacingTV(group, room, ledger, alongX, 0)
  const board = wallFace(room, 0)
  if (alongX) group.add(box(0.1, 1.5, 2.4, white, board.x, 1.8, board.z))
  else group.add(box(2.4, 1.5, 0.1, white, board.x, 1.8, board.z))
  screenPlane(group, 2.1, 1.25, ledger, board.x, 1.8, board.z, board.rotY)

  monitor(
    group,
    alongX ? desk.x + facing * 0.35 : desk.x,
    1.32,
    alongX ? desk.z : desk.z + facing * 0.35,
    facing,
    alongX,
    panelTexture('desktop'),
    1.0,
    0.68,
  )

  // Filing cabinets
  const c1 = wallFace(room, alongX ? 1.9 : 2.0)
  const c2 = wallFace(room, alongX ? -1.9 : -2.0)
  for (const c of [c1, c2]) {
    group.add(box(alongX ? 0.7 : 0.55, 1.35, alongX ? 0.55 : 0.7, mat(0xe2e8f0), c.x, 0.72, c.z))
    group.add(box(alongX ? 0.65 : 0.5, 0.08, alongX ? 0.5 : 0.65, mat(0x0f766e), c.x, 1.42, c.z))
  }
}

function companionKit(room: RoomRect, group: THREE.Group, facing: number, alongX: boolean, theme: RoomTheme): void {
  const { desk, x, z } = room
  const soft = panelTexture('soft')
  const art = wallFace(room, alongX ? -0.6 : -0.7)
  if (alongX) group.add(box(0.1, 1.3, 1.8, mat(0xfce7f3), art.x, 1.65, art.z))
  else group.add(box(1.8, 1.3, 0.1, mat(0xfce7f3), art.x, 1.65, art.z))
  screenPlane(group, 1.55, 1.1, soft, art.x, 1.65, art.z, art.rotY)

  monitor(
    group,
    alongX ? desk.x + facing * 0.3 : desk.x,
    1.25,
    alongX ? desk.z : desk.z + facing * 0.3,
    facing,
    alongX,
    panelTexture('desktop'),
    0.85,
    0.58,
  )

  const lounge = mat(theme.chair, 0.85)
  if (alongX) {
    smoothSofa(group, x - facing * 0.4, 0.34, z + 1.8, 2.1, 0.85, lounge, false)
    group.add(cyl(0.28, 0.28, 0.32, mat(theme.accent, 0.7), x - facing * 0.4, 0.28, z + 0.2))
  } else {
    smoothSofa(group, x + 2.0, 0.34, z - facing * 0.5, 2.1, 0.85, lounge, true)
    group.add(cyl(0.28, 0.28, 0.32, mat(theme.accent, 0.7), x + 0.4, 0.28, z - facing * 0.5))
  }

  // Extra soft plants
  plant(group, desk.x - 1.2, desk.z + 0.7, 0.7, mat(0xf472b6, 0.7))
}

function defaultKit(room: RoomRect, group: THREE.Group, facing: number, alongX: boolean): void {
  const { desk } = room
  monitor(
    group,
    alongX ? desk.x + facing * 0.35 : desk.x,
    1.32,
    alongX ? desk.z : desk.z + facing * 0.35,
    facing,
    alongX,
    panelTexture('desktop'),
  )
  const shelf = wallFace(room, alongX ? 0.8 : 1.0)
  if (alongX) group.add(box(0.4, 1.5, 1.2, woodDark, shelf.x, 0.85, shelf.z))
  else group.add(box(1.2, 1.5, 0.4, woodDark, shelf.x, 0.85, shelf.z))
}

function whiteboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 320
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, 512, 320)
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 8
  ctx.strokeRect(8, 8, 496, 304)
  ctx.fillStyle = '#ea580c'
  ctx.font = 'bold 28px sans-serif'
  ctx.fillText('DISCIPLINE ABOVE ALL', 28, 58)
  ctx.fillStyle = '#1e293b'
  ctx.font = 'bold 22px sans-serif'
  ;['Process > P&L', 'Risk First.', 'Jangan FOMO.'].forEach((line, i) => {
    ctx.fillText(line, 28, 120 + i * 48)
  })
  ctx.fillStyle = '#94a3b8'
  ctx.font = '18px sans-serif'
  ctx.fillText('— mrlah', 28, 280)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Cursive neon lettering on a transparent canvas (tube-bright core + halo). */
function neonSignTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 2048, 512)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // Script stack — Brush Script / Segoe Script / generic cursive
  ctx.font = "italic 220px 'Brush Script MT', 'Segoe Script', 'Apple Chancery', 'Snell Roundhand', cursive"
  // Wide outer bloom
  ctx.shadowColor = '#ea580c'
  ctx.shadowBlur = 80
  ctx.lineWidth = 10
  ctx.strokeStyle = '#c2410c'
  ctx.strokeText(text, 1024, 270)
  ctx.fillStyle = '#ea580c'
  ctx.fillText(text, 1024, 270)
  // Mid tube glow
  ctx.shadowBlur = 36
  ctx.strokeStyle = '#fb923c'
  ctx.lineWidth = 6
  ctx.strokeText(text, 1024, 270)
  ctx.fillStyle = '#fdba74'
  ctx.fillText(text, 1024, 270)
  // Hot white core (neon gas)
  ctx.shadowBlur = 12
  ctx.shadowColor = '#fff7ed'
  ctx.fillStyle = '#fff7ed'
  ctx.fillText(text, 1024, 270)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/**
 * 3D neon wall sign — thick emissive channel lettering with cursive face,
 * glass-tube depth, and a warm point light.
 */
function neonWallSign(
  group: THREE.Group,
  room: RoomRect,
  alongX: boolean,
  text: string,
): void {
  const tex = neonSignTexture(text)
  const signW = 4.4
  const signH = 1.15
  const depth = 0.1
  const side = sideFace(room, alongX ? -0.15 : 0.1)
  const nx = Math.sin(side.rotY)
  const nz = Math.cos(side.rotY)

  // Dark channel / housing behind the tubes (local: width × height × depth)
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(signW * 0.98, signH * 0.92, depth),
    new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85, metalness: 0.2 }),
  )
  housing.position.set(side.x + nx * 0.04, 1.95, side.z + nz * 0.04)
  housing.rotation.y = side.rotY
  group.add(housing)

  // Emissive “tube body” slab (physical neon thickness)
  const tubeBody = new THREE.Mesh(
    new THREE.BoxGeometry(signW * 0.96, signH * 0.88, depth * 0.7),
    new THREE.MeshStandardMaterial({
      color: 0xea580c,
      emissive: 0xea580c,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.55,
    }),
  )
  tubeBody.position.set(side.x + nx * 0.09, 1.95, side.z + nz * 0.09)
  tubeBody.rotation.y = side.rotY
  group.add(tubeBody)

  // Cursive neon face
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(signW, signH),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  face.position.set(side.x + nx * 0.14, 1.95, side.z + nz * 0.14)
  face.rotation.y = side.rotY
  group.add(face)

  // Soft bloom plane (slightly larger, dimmer)
  const bloom = new THREE.Mesh(
    new THREE.PlaneGeometry(signW * 1.08, signH * 1.15),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  bloom.position.set(side.x + nx * 0.12, 1.95, side.z + nz * 0.12)
  bloom.rotation.y = side.rotY
  group.add(bloom)

  // Warm neon point light so the wall catches the glow
  const light = new THREE.PointLight(0xea580c, 2.2, 6, 1.6)
  light.position.set(side.x + nx * 0.55, 1.95, side.z + nz * 0.55)
  group.add(light)
}

/**
 * mrlah orange trader suite — dual charts + laptop, white L-desk, pendant,
 * whiteboard, dark wood floor accents (reference desk, orange room).
 */
function buildMrlahRoom(room: RoomRect, group: THREE.Group, theme: RoomTheme): void {
  const wing = (room.wing || 'west') as Wing
  const { desk, x, z, w, d } = room
  const facing = facingOf(wing)
  const alongX = alongXOf(wing)
  const orange = mat(theme.accent, 0.55)
  const orangeSoft = mat(0xfb923c, 0.7)
  const darkWood = mat(0x3d2a1c, 0.8)
  const deskWhite = mat(0xf4f4f5, 0.45)
  const deskFrame = mat(0x18181b, 0.35, 0.4)
  const up = panelTexture('chart-up')
  const down = panelTexture('chart-down')
  const deskScreen = panelTexture('desktop')

  // Dark wood floor overlay + orange rug
  group.add(box(w - 0.3, 0.04, d - 0.3, darkWood, x, 0.09, z))
  group.add(box(alongX ? 2.2 : 3.0, 0.035, alongX ? 3.0 : 2.2, orangeSoft, desk.x, 0.12, desk.z))

  // Orange acoustic-ish wall panels on tall walls
  const back = wallFace(room, 0)
  if (alongX) {
    for (const oz of [-1.4, -0.45, 0.45, 1.4]) {
      group.add(box(0.05, 2.2, 0.85, orange, back.x + facing * 0.02, 1.55, back.z + oz))
    }
  } else {
    for (const ox of [-1.4, -0.45, 0.45, 1.4]) {
      group.add(box(0.85, 2.2, 0.05, orange, back.x + ox, 1.55, back.z - facing * 0.02))
    }
  }

  // White L-desk + black frame legs
  if (alongX) {
    group.add(box(1.2, 0.06, 2.9, deskWhite, desk.x, 0.82, desk.z))
    group.add(box(1.05, 0.06, 1.35, deskWhite, desk.x - facing * 0.95, 0.82, desk.z + 0.7))
    for (const [ox, oz] of [
      [0, -1.2],
      [0, 1.2],
      [-facing * 0.95, 0.2],
      [-facing * 0.95, 1.2],
    ] as const) {
      group.add(cyl(0.03, 0.03, 0.78, deskFrame, desk.x + ox, 0.4, desk.z + oz))
    }
    // Cable tray under desk
    group.add(box(0.9, 0.06, 0.12, deskFrame, desk.x, 0.55, desk.z))
    group.add(box(0.7, 0.04, 0.2, mat(0x27272a), desk.x, 0.48, desk.z - 0.3))
  } else {
    group.add(box(2.9, 0.06, 1.2, deskWhite, desk.x, 0.82, desk.z))
    group.add(box(1.35, 0.06, 1.05, deskWhite, desk.x + 0.7, 0.82, desk.z - facing * 0.95))
    for (const [ox, oz] of [
      [-1.2, 0],
      [1.2, 0],
      [0.2, -facing * 0.95],
      [1.2, -facing * 0.95],
    ] as const) {
      group.add(cyl(0.03, 0.03, 0.78, deskFrame, desk.x + ox, 0.4, desk.z + oz))
    }
    group.add(box(0.12, 0.06, 0.9, deskFrame, desk.x, 0.55, desk.z))
    group.add(box(0.2, 0.04, 0.7, mat(0x27272a), desk.x - 0.3, 0.48, desk.z))
  }

  // Triple desk monitors (chart / chart / desktop) — desk-sized, not a wall TV
  const mw = 0.7
  const mh = 0.48
  if (alongX) {
    const mz = [desk.z - 0.72, desk.z, desk.z + 0.72]
    const texes = [up, down, deskScreen]
    mz.forEach((oz, i) => {
      monitor(group, desk.x + facing * 0.28, 1.28, oz, facing, true, texes[i], mw, mh)
    })
    group.add(cyl(0.03, 0.03, 0.42, deskFrame, desk.x + facing * 0.12, 0.98, desk.z))
    group.add(cyl(0.015, 0.015, 1.45, deskFrame, desk.x + facing * 0.22, 1.22, desk.z, 0, 0, Math.PI / 2))
    // Laptop on return
    group.add(box(0.48, 0.02, 0.32, black, desk.x - facing * 0.95, 0.9, desk.z + 0.55))
    group.add(box(0.45, 0.28, 0.02, black, desk.x - facing * 0.95, 1.05, desk.z + 0.38))
    screenPlane(
      group,
      0.4,
      0.24,
      deskScreen,
      desk.x - facing * 0.95 + facing * 0.02,
      1.05,
      desk.z + 0.4,
      facing > 0 ? -Math.PI / 2 : Math.PI / 2,
    )
    group.add(box(0.32, 0.02, 0.65, black, desk.x - facing * 0.18, 0.88, desk.z))
    group.add(box(0.24, 0.015, 0.3, mat(0x0a0a0a), desk.x - facing * 0.12, 0.875, desk.z + 0.5))
    group.add(box(0.07, 0.025, 0.1, mat(0x3f3f46), desk.x - facing * 0.12, 0.89, desk.z + 0.62))
    group.add(box(0.2, 0.02, 0.26, white, desk.x - facing * 0.18, 0.88, desk.z - 0.85))
    group.add(cyl(0.045, 0.04, 0.11, white, desk.x + facing * 0.12, 0.92, desk.z - 1.05))
  } else {
    const mx = [desk.x - 0.72, desk.x, desk.x + 0.72]
    const texes = [up, down, deskScreen]
    mx.forEach((ox, i) => {
      monitor(group, ox, 1.28, desk.z + facing * 0.28, facing, false, texes[i], mw, mh)
    })
    group.add(cyl(0.03, 0.03, 0.42, deskFrame, desk.x, 0.98, desk.z + facing * 0.12))
    group.add(cyl(0.015, 0.015, 1.45, deskFrame, desk.x, 1.22, desk.z + facing * 0.22, Math.PI / 2, 0, 0))
    group.add(box(0.32, 0.02, 0.48, black, desk.x + 0.55, 0.9, desk.z - facing * 0.95))
    group.add(box(0.02, 0.28, 0.45, black, desk.x + 0.38, 1.05, desk.z - facing * 0.95))
    screenPlane(
      group,
      0.4,
      0.24,
      deskScreen,
      desk.x + 0.4,
      1.05,
      desk.z - facing * 0.95 - facing * 0.02,
      facing > 0 ? 0 : Math.PI,
    )
    group.add(box(0.65, 0.02, 0.32, black, desk.x, 0.88, desk.z - facing * 0.18))
    group.add(box(0.3, 0.015, 0.24, mat(0x0a0a0a), desk.x + 0.5, 0.875, desk.z - facing * 0.12))
    group.add(box(0.1, 0.025, 0.07, mat(0x3f3f46), desk.x + 0.62, 0.89, desk.z - facing * 0.12))
    group.add(box(0.26, 0.02, 0.2, white, desk.x - 0.85, 0.88, desk.z - facing * 0.18))
    group.add(cyl(0.045, 0.04, 0.11, white, desk.x - 1.05, 0.92, desk.z + facing * 0.12))
  }

  // Ergonomic chair — black with orange headrest accent
  const cx = alongX ? desk.x - facing * 1.05 : desk.x
  const cz = alongX ? desk.z : desk.z - facing * 1.05
  group.add(cyl(0.26, 0.26, 0.08, black, cx, 0.52, cz))
  group.add(capsule(0.14, 0.55, black, cx, 0.95, cz))
  group.add(capsule(0.1, 0.18, orange, cx, 1.35, cz)) // headrest
  group.add(cyl(0.04, 0.04, 0.4, silver, cx, 0.28, cz))
  group.add(cyl(0.2, 0.2, 0.04, silver, cx, 0.08, cz))
  for (const ang of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
    group.add(sphere(0.04, silver, cx + Math.cos(ang) * 0.2, 0.06, cz + Math.sin(ang) * 0.2, 10))
  }

  // Linear pendant over the triple monitors
  if (alongX) {
    group.add(cyl(0.012, 0.012, 0.4, black, desk.x, 2.4, desk.z - 0.55))
    group.add(cyl(0.012, 0.012, 0.4, black, desk.x, 2.4, desk.z + 0.55))
    group.add(capsule(0.03, 1.35, black, desk.x, 2.18, desk.z, Math.PI / 2, 0, 0))
    group.add(box(0.06, 0.03, 1.25, glow(0xffedd5, 0xea580c, 0.7), desk.x, 2.14, desk.z))
  } else {
    group.add(cyl(0.012, 0.012, 0.4, black, desk.x - 0.55, 2.4, desk.z))
    group.add(cyl(0.012, 0.012, 0.4, black, desk.x + 0.55, 2.4, desk.z))
    group.add(capsule(0.03, 1.35, black, desk.x, 2.18, desk.z, 0, 0, Math.PI / 2))
    group.add(box(1.25, 0.03, 0.06, glow(0xffedd5, 0xea580c, 0.7), desk.x, 2.14, desk.z))
  }

  // Desk whiteboard with discipline quote
  const wb = whiteboardTexture()
  if (alongX) {
    group.add(box(0.04, 0.55, 0.85, white, desk.x + facing * 0.45, 1.05, desk.z - 1.15))
    screenPlane(group, 0.75, 0.48, wb, desk.x + facing * 0.48, 1.05, desk.z - 1.15, facing > 0 ? -Math.PI / 2 : Math.PI / 2)
  } else {
    group.add(box(0.85, 0.55, 0.04, white, desk.x - 1.15, 1.05, desk.z + facing * 0.45))
    screenPlane(group, 0.75, 0.48, wb, desk.x - 1.15, 1.05, desk.z + facing * 0.48, facing > 0 ? 0 : Math.PI)
  }

  // Neon wall sign
  neonWallSign(group, room, alongX, 'Discipline Above All')

  // Tall window glow + city feel
  const win = wallFace(room, alongX ? 1.5 : 1.6)
  const winMat = glow(0xffedd5, 0xfb923c, 0.55)
  if (alongX) group.add(box(0.05, 2.0, 1.6, winMat, win.x, 1.5, win.z))
  else group.add(box(1.6, 2.0, 0.05, winMat, win.x, 1.5, win.z))

  // Plants — corner floor + glass jar on return
  const cornerX = alongX ? x - facing * (w * 0.28) : x - w * 0.3
  const cornerZ = alongX ? z - d * 0.28 : z - facing * (d * 0.28)
  plant(group, cornerX, cornerZ, 1.2, mat(0xea580c, 0.65))
  if (alongX) {
    group.add(cyl(0.07, 0.06, 0.16, mat(0xa8c5c0, 0.3, 0.1), desk.x - facing * 0.95, 0.95, desk.z + 1.05))
    group.add(sphere(0.1, foliage, desk.x - facing * 0.95, 1.12, desk.z + 1.05, 12))
  } else {
    group.add(cyl(0.07, 0.06, 0.16, mat(0xa8c5c0, 0.3, 0.1), desk.x + 1.05, 0.95, desk.z - facing * 0.95))
    group.add(sphere(0.1, foliage, desk.x + 1.05, 1.12, desk.z - facing * 0.95, 12))
  }

  // Orange LED strip under desk front
  if (alongX) {
    group.add(box(0.06, 0.04, 2.4, glow(0xfb923c, 0xea580c, 0.9), desk.x - facing * 0.55, 0.72, desk.z))
  } else {
    group.add(box(2.4, 0.04, 0.06, glow(0xfb923c, 0xea580c, 0.9), desk.x, 0.72, desk.z - facing * 0.55))
  }
}

/** Build a full lived-in profile room interior. */
export function buildProfileDiorama(room: RoomRect, group: THREE.Group, theme: RoomTheme): void {
  if (room.profile?.trim().toLowerCase() === 'mrlah') {
    buildMrlahRoom(room, group, theme)
    return
  }
  const { facing, alongX } = cozyBase(room, group, theme)
  if (theme.decor === 'trader') traderKit(room, group, facing, alongX)
  else if (theme.decor === 'engineer') engineerKit(room, group, facing, alongX)
  else if (theme.decor === 'finance') financeKit(room, group, facing, alongX)
  else if (theme.decor === 'companion') companionKit(room, group, facing, alongX, theme)
  else defaultKit(room, group, facing, alongX)
}
