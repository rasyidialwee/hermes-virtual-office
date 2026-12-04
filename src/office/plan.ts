/**
 * Full-ring courtyard office — north Pantry/Meeting/Gym, west & east profile
 * wings, south Game/Boss/Sleeping, pool stacked above park in the center, with
 * a walk corridor ring between rooms and the yard.
 *
 * Units are metres.
 */

export type Vec2 = { x: number; z: number }

export type RoomKind =
  | 'profile'
  | 'meeting'
  | 'pantry'
  | 'gym'
  | 'game'
  | 'boss'
  | 'sleeping'
  | 'pool'
  | 'park'
  | 'reception'
  | 'corridor'
  | 'courtyard'

export type AmenityKind = 'pantry' | 'pool' | 'park' | 'gym' | 'game' | 'sleeping' | 'boss'

export type RoomRect = {
  id: string
  kind: RoomKind
  profile?: string
  x: number
  z: number
  w: number
  d: number
  /** Door / entry on the courtyard-facing edge. */
  door: Vec2
  /** Interior wander points. */
  wander: Vec2[]
  /** Desk / primary seat. */
  desk: Vec2
  floorColor: number
  /** Which side of the courtyard this room sits on. */
  wing?: 'north' | 'south' | 'west' | 'east' | 'center'
}

export type OfficePlan = {
  rooms: RoomRect[]
  meetingSeats: Vec2[]
  /** Spots idle agents visit. */
  amenities: Record<AmenityKind, Vec2[]>
  /** Ring waypoints around the courtyard (walk paths). */
  ring: Vec2[]
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
}

const ROOM_W = 7.4
const ROOM_D = 6.6
const GAP = 0.45
const YARD_W = 18
const NORTH_D = 6.8
const SOUTH_D = 6.8
const WALK = 2.6
/** Sketch shows a wider gap on the south side of the yard. */
const SOUTH_WALK = 3.2

const WEST_PREF = ['mt', 'mrlah', 'yaya', 'meonz']
const EAST_PREF = ['sam', 'roku', 'sarah']

const FLOOR_COLORS = [
  0xe8eef5, 0xeef5e8, 0xf5eee8, 0xe8f2f5, 0xf2e8f5, 0xf5f2e8, 0xe8f5f0, 0xf0e8f5,
]

function hashHue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return h
}

function pushRoom(rooms: RoomRect[], room: RoomRect): void {
  rooms.push(room)
}

function norm(name: string): string {
  return name.trim().toLowerCase()
}

/** Prefer sketch order on west/east; leftover names fill west then east. */
function assignWings(profiles: string[]): { west: string[]; east: string[] } {
  const remaining = [...profiles]
  const take = (pref: string[]): string[] => {
    const out: string[] = []
    for (const p of pref) {
      const i = remaining.findIndex((n) => norm(n) === p)
      if (i >= 0) out.push(remaining.splice(i, 1)[0])
    }
    return out
  }
  const west = take(WEST_PREF)
  const east = take(EAST_PREF)
  while (remaining.length) {
    if (west.length <= east.length) west.push(remaining.shift()!)
    else east.push(remaining.shift()!)
  }
  return { west, east }
}

/**
 * Build a full-ring courtyard plan for the given profile names.
 * Pure — covered by scripts/check.ts.
 */
export function buildPlan(profiles: string[]): OfficePlan {
  const names = [...profiles]
  const n = names.length
  const rooms: RoomRect[] = []
  const { west, east } = assignWings(names)

  const sideCount = Math.max(west.length, east.length, 1)
  const sidePitch = ROOM_W + GAP
  const yardD = Math.max(18, sideCount * sidePitch - GAP + 0.4)
  const yardX = 0
  const yardZ = 0

  // Courtyard slab under the walk ring + amenities
  pushRoom(rooms, {
    id: 'courtyard',
    kind: 'courtyard',
    x: yardX,
    z: yardZ,
    w: YARD_W,
    d: yardD,
    door: { x: 0, z: yardD / 2 },
    wander: [],
    desk: { x: 0, z: 0 },
    floorColor: 0xdce3ec,
    wing: 'center',
  })

  // Corridor ring (distinct walk strips)
  pushRoom(rooms, {
    id: 'corridor-north',
    kind: 'corridor',
    x: yardX,
    z: yardZ + yardD / 2 - WALK / 2,
    w: YARD_W,
    d: WALK,
    door: { x: 0, z: yardZ + yardD / 2 - WALK / 2 },
    wander: [],
    desk: { x: 0, z: yardZ + yardD / 2 - WALK / 2 },
    floorColor: 0xc8d0da,
    wing: 'center',
  })
  pushRoom(rooms, {
    id: 'corridor-south',
    kind: 'corridor',
    x: yardX,
    z: yardZ - yardD / 2 + SOUTH_WALK / 2,
    w: YARD_W,
    d: SOUTH_WALK,
    door: { x: 0, z: yardZ - yardD / 2 + SOUTH_WALK / 2 },
    wander: [],
    desk: { x: 0, z: yardZ - yardD / 2 + SOUTH_WALK / 2 },
    floorColor: 0xc8d0da,
    wing: 'center',
  })
  pushRoom(rooms, {
    id: 'corridor-west',
    kind: 'corridor',
    x: yardX - YARD_W / 2 + WALK / 2,
    z: yardZ,
    w: WALK,
    d: yardD - WALK - SOUTH_WALK,
    door: { x: yardX - YARD_W / 2 + WALK / 2, z: 0 },
    wander: [],
    desk: { x: yardX - YARD_W / 2 + WALK / 2, z: 0 },
    floorColor: 0xc8d0da,
    wing: 'center',
  })
  pushRoom(rooms, {
    id: 'corridor-east',
    kind: 'corridor',
    x: yardX + YARD_W / 2 - WALK / 2,
    z: yardZ,
    w: WALK,
    d: yardD - WALK - SOUTH_WALK,
    door: { x: yardX + YARD_W / 2 - WALK / 2, z: 0 },
    wander: [],
    desk: { x: yardX + YARD_W / 2 - WALK / 2, z: 0 },
    floorColor: 0xc8d0da,
    wing: 'center',
  })

  // Pool (upper) + park (lower), inset from walk ring
  const stackGap = 0.55
  const amenityW = YARD_W - WALK * 2 - 1.0
  const amenityBudget = yardD - WALK - SOUTH_WALK - stackGap
  const poolD = Math.min(amenityBudget * 0.42, 7.5)
  const parkD = Math.min(amenityBudget - poolD, 9.0)
  const poolZ = yardZ + yardD / 2 - WALK - poolD / 2 - 0.2
  const parkZ = yardZ - yardD / 2 + SOUTH_WALK + parkD / 2 + 0.2

  const poolX = yardX
  const poolSpots: Vec2[] = [
    { x: poolX - 1.2, z: poolZ + poolD / 2 + 0.7 },
    { x: poolX + 1.2, z: poolZ + poolD / 2 + 0.7 },
    { x: poolX, z: poolZ - poolD / 2 - 0.7 },
    { x: poolX - amenityW / 2 - 0.1, z: poolZ },
  ]
  pushRoom(rooms, {
    id: 'pool',
    kind: 'pool',
    x: poolX,
    z: poolZ,
    w: amenityW,
    d: poolD,
    door: { x: poolX, z: poolZ + poolD / 2 + 0.55 },
    wander: poolSpots,
    desk: poolSpots[0],
    floorColor: 0x4fa8d8,
    wing: 'center',
  })

  const parkX = yardX
  const parkSpots: Vec2[] = [
    { x: parkX - amenityW / 2 - 0.1, z: parkZ },
    { x: parkX + amenityW / 2 + 0.1, z: parkZ },
    { x: parkX, z: parkZ - parkD / 2 - 0.7 },
    { x: parkX, z: parkZ + parkD / 2 + 0.7 },
  ]
  pushRoom(rooms, {
    id: 'park',
    kind: 'park',
    x: parkX,
    z: parkZ,
    w: amenityW,
    d: parkD,
    door: { x: parkX, z: parkZ + parkD / 2 + 0.45 },
    wander: parkSpots,
    desk: parkSpots[0],
    floorColor: 0x7cb87a,
    wing: 'center',
  })

  // North row: Pantry | Meeting | Gym (flush across yard width with gaps)
  const northZ = yardD / 2 + GAP + NORTH_D / 2
  const rowInner = YARD_W - GAP * 2
  const meetW = rowInner * 0.36
  const sideW = (rowInner - meetW) / 2
  const pantryW = sideW
  const gymW = sideW
  const pantryX = -YARD_W / 2 + pantryW / 2
  const meetX = 0
  const gymX = YARD_W / 2 - gymW / 2

  const pantrySpots: Vec2[] = [
    { x: pantryX - 1.6, z: northZ - 0.6 },
    { x: pantryX + 0.4, z: northZ - 0.6 },
    { x: pantryX + 1.8, z: northZ + 0.8 },
    { x: pantryX - 0.8, z: northZ + 1.2 },
  ]
  pushRoom(rooms, {
    id: 'pantry',
    kind: 'pantry',
    x: pantryX,
    z: northZ,
    w: pantryW,
    d: NORTH_D,
    door: { x: pantryX, z: northZ - NORTH_D / 2 },
    wander: pantrySpots,
    desk: pantrySpots[0],
    floorColor: 0xf3e6d4,
    wing: 'north',
  })

  const meetingSeats: Vec2[] = []
  const seatCount = Math.max(4, Math.min(8, n || 4))
  for (let i = 0; i < seatCount; i++) {
    const ang = (i / seatCount) * Math.PI * 2 - Math.PI / 2
    meetingSeats.push({
      x: meetX + Math.cos(ang) * 2.2,
      z: northZ + Math.sin(ang) * 1.6,
    })
  }
  pushRoom(rooms, {
    id: 'meeting',
    kind: 'meeting',
    x: meetX,
    z: northZ,
    w: meetW,
    d: NORTH_D,
    door: { x: meetX, z: northZ - NORTH_D / 2 },
    wander: meetingSeats.slice(0, 3),
    desk: { x: meetX, z: northZ },
    floorColor: 0xe4ebf5,
    wing: 'north',
  })

  // Spots match equipment: SW treadmills, east treadmills, center benches, cable
  const gymSpots: Vec2[] = [
    { x: gymX - gymW * 0.3, z: northZ - NORTH_D * 0.22 },
    { x: gymX + gymW * 0.3, z: northZ - NORTH_D * 0.05 },
    { x: gymX - 0.2, z: northZ - 0.2 },
    { x: gymX - gymW * 0.08, z: northZ + NORTH_D / 2 - 1.85 },
    { x: gymX + gymW * 0.32, z: northZ + NORTH_D * 0.15 },
  ]
  pushRoom(rooms, {
    id: 'gym',
    kind: 'gym',
    x: gymX,
    z: northZ,
    w: gymW,
    d: NORTH_D,
    door: { x: gymX, z: northZ - NORTH_D / 2 },
    wander: gymSpots,
    desk: gymSpots[0],
    floorColor: 0xe8ece8,
    wing: 'north',
  })

  // South row: Game | Boss | Sleeping (same span as north)
  const southZ = -yardD / 2 - GAP - SOUTH_D / 2
  const gameW = sideW
  const bossW = meetW
  const sleepW = sideW
  const gameX = -YARD_W / 2 + gameW / 2
  const bossX = 0
  const sleepX = YARD_W / 2 - sleepW / 2

  const gameSpots: Vec2[] = [
    { x: gameX - 1.4, z: southZ + 0.8 },
    { x: gameX + 1.2, z: southZ + 0.6 },
    { x: gameX - 0.2, z: southZ - 1.0 },
    { x: gameX + 1.6, z: southZ - 0.8 },
  ]
  pushRoom(rooms, {
    id: 'game',
    kind: 'game',
    x: gameX,
    z: southZ,
    w: gameW,
    d: SOUTH_D,
    door: { x: gameX, z: southZ + SOUTH_D / 2 },
    wander: gameSpots,
    desk: gameSpots[0],
    floorColor: 0xe4e0f0,
    wing: 'south',
  })

  const bossSpots: Vec2[] = [
    { x: bossX - 1.6, z: southZ + 0.6 },
    { x: bossX + 1.6, z: southZ + 0.6 },
    { x: bossX, z: southZ - 1.2 },
    { x: bossX + 0.8, z: southZ + 1.2 },
  ]
  pushRoom(rooms, {
    id: 'boss',
    kind: 'boss',
    x: bossX,
    z: southZ,
    w: bossW,
    d: SOUTH_D,
    door: { x: bossX, z: southZ + SOUTH_D / 2 },
    wander: bossSpots,
    desk: { x: bossX, z: southZ - 0.6 },
    floorColor: 0xf0e8dc,
    wing: 'south',
  })

  const sleepSpots: Vec2[] = [
    { x: sleepX - 1.5, z: southZ + 0.5 },
    { x: sleepX + 1.4, z: southZ + 0.5 },
    { x: sleepX - 1.2, z: southZ - 1.1 },
    { x: sleepX + 1.2, z: southZ - 1.1 },
  ]
  pushRoom(rooms, {
    id: 'sleeping',
    kind: 'sleeping',
    x: sleepX,
    z: southZ,
    w: sleepW,
    d: SOUTH_D,
    door: { x: sleepX, z: southZ + SOUTH_D / 2 },
    wander: sleepSpots,
    desk: sleepSpots[0],
    floorColor: 0xe8eef5,
    wing: 'south',
  })

  // West / east profile wings
  const placeSide = (list: string[], wing: 'west' | 'east') => {
    const count = list.length
    if (!count) return
    const pitch = yardD / count
    const x =
      wing === 'west'
        ? -YARD_W / 2 - GAP - ROOM_D / 2
        : YARD_W / 2 + GAP + ROOM_D / 2
    for (let i = 0; i < count; i++) {
      // top → bottom (high z → low z), matching sketch
      const z = yardD / 2 - pitch / 2 - i * pitch
      addProfile(rooms, list[i], x, z, wing, true)
    }
  }
  placeSide(west, 'west')
  placeSide(east, 'east')

  // Ring on corridor midlines
  const hw = YARD_W / 2 - WALK / 2
  const hdN = yardD / 2 - WALK / 2
  const hdS = yardD / 2 - SOUTH_WALK / 2
  const ring: Vec2[] = [
    { x: -hw, z: -hdS },
    { x: 0, z: -hdS },
    { x: hw, z: -hdS },
    { x: hw, z: 0 },
    { x: hw, z: hdN },
    { x: 0, z: hdN },
    { x: -hw, z: hdN },
    { x: -hw, z: 0 },
  ]

  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const r of rooms) {
    minX = Math.min(minX, r.x - r.w / 2)
    maxX = Math.max(maxX, r.x + r.w / 2)
    minZ = Math.min(minZ, r.z - r.d / 2)
    maxZ = Math.max(maxZ, r.z + r.d / 2)
  }
  minX -= 3
  maxX += 3
  minZ -= 4
  maxZ += 3

  return {
    rooms,
    meetingSeats,
    amenities: {
      pantry: pantrySpots,
      pool: poolSpots,
      park: parkSpots,
      gym: gymSpots,
      game: gameSpots,
      sleeping: sleepSpots,
      boss: bossSpots,
    },
    ring,
    bounds: { minX, maxX, minZ, maxZ },
  }
}

function addProfile(
  rooms: RoomRect[],
  name: string,
  x: number,
  z: number,
  wing: 'north' | 'south' | 'west' | 'east',
  rotated = false,
): void {
  const w = rotated ? ROOM_D : ROOM_W
  const d = rotated ? ROOM_W : ROOM_D
  let door: Vec2
  let desk: Vec2
  let wander: Vec2[]

  if (wing === 'north') {
    door = { x, z: z - d / 2 }
    desk = { x: x - 1.2, z: z + 1.1 }
    wander = [
      { x: x - 2.0, z: z - 1.2 },
      { x: x + 2.0, z: z - 1.0 },
      { x: x + 1.5, z: z + 1.6 },
      { x: x, z: z + 0.2 },
    ]
  } else if (wing === 'east') {
    door = { x: x - w / 2, z }
    desk = { x: x + 1.0, z: z - 1.0 }
    wander = [
      { x: x - 1.0, z: z - 2.0 },
      { x: x - 1.0, z: z + 2.0 },
      { x: x + 1.6, z: z + 0.8 },
      { x: x + 0.4, z },
    ]
  } else if (wing === 'west') {
    door = { x: x + w / 2, z }
    desk = { x: x - 1.0, z: z + 1.0 }
    wander = [
      { x: x + 1.0, z: z - 2.0 },
      { x: x + 1.0, z: z + 2.0 },
      { x: x - 1.6, z: z - 0.8 },
      { x: x - 0.4, z },
    ]
  } else {
    door = { x, z: z + d / 2 }
    desk = { x: x - 1.2, z: z - 1.1 }
    wander = [
      { x: x - 2.0, z: z + 1.2 },
      { x: x + 2.0, z: z + 1.0 },
      { x: x + 1.5, z: z - 1.6 },
      { x: x, z: z - 0.2 },
    ]
  }

  pushRoom(rooms, {
    id: `room-${name}`,
    kind: 'profile',
    profile: name,
    x,
    z,
    w,
    d,
    door,
    wander,
    desk,
    floorColor: FLOOR_COLORS[hashHue(name) % FLOOR_COLORS.length],
    wing,
  })
}

/** Nearest ring node to a point. */
function nearestRing(plan: OfficePlan, p: Vec2): Vec2 {
  let best = plan.ring[0]
  let bestD = Infinity
  for (const n of plan.ring) {
    const d = Math.hypot(n.x - p.x, n.z - p.z)
    if (d < bestD) {
      bestD = d
      best = n
    }
  }
  return best
}

/** Walk home room → ring → amenity spot. */
export function pathToAmenity(
  plan: OfficePlan,
  profile: string,
  kind: AmenityKind,
  spotIndex = 0,
): Vec2[] {
  const room = plan.rooms.find((r) => r.profile === profile)
  const spots = plan.amenities[kind]
  if (!room || !spots.length) return []
  const spot = spots[spotIndex % spots.length]
  const a = nearestRing(plan, room.door)
  const b = nearestRing(plan, spot)
  return [{ ...room.door }, { ...a }, { ...b }, { ...spot }]
}

export function pathToMeeting(
  plan: OfficePlan,
  profile: string,
  seatIndex: number,
): Vec2[] {
  const room = plan.rooms.find((r) => r.profile === profile)
  const meeting = plan.rooms.find((r) => r.kind === 'meeting')
  if (!room || !meeting) return []
  const seat = plan.meetingSeats[seatIndex % plan.meetingSeats.length]
  const a = nearestRing(plan, room.door)
  const b = nearestRing(plan, meeting.door)
  return [{ ...room.door }, { ...a }, { ...b }, { ...meeting.door }, { ...seat }]
}

/** From anywhere back to the profile desk via ring. */
export function pathToHome(plan: OfficePlan, profile: string, from?: Vec2): Vec2[] {
  const room = plan.rooms.find((r) => r.profile === profile)
  if (!room) return []
  const start = from ?? { x: 0, z: 0 }
  const a = nearestRing(plan, start)
  const b = nearestRing(plan, room.door)
  return [{ ...a }, { ...b }, { ...room.door }, { ...room.desk }]
}

const OPEN_KINDS = new Set<RoomKind>(['courtyard', 'pool', 'park', 'corridor'])

/** True when two enclosed rooms overlap. Open yard zones are ignored. */
export function roomsOverlap(a: RoomRect, b: RoomRect, pad = 0.05): boolean {
  if (OPEN_KINDS.has(a.kind) || OPEN_KINDS.has(b.kind)) return false
  const ax0 = a.x - a.w / 2 + pad
  const ax1 = a.x + a.w / 2 - pad
  const az0 = a.z - a.d / 2 + pad
  const az1 = a.z + a.d / 2 - pad
  const bx0 = b.x - b.w / 2 + pad
  const bx1 = b.x + b.w / 2 - pad
  const bz0 = b.z - b.d / 2 + pad
  const bz1 = b.z + b.d / 2 - pad
  return ax0 < bx1 && ax1 > bx0 && az0 < bz1 && az1 > bz0
}
