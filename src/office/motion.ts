/**
 * Per-agent motion: idle agents wander their room or visit pantry / pool / park;
 * busy agents (thinking / meeting) stay at or return to their desk.
 */
import type { AgentAvatar } from './avatar'
import type { AmenityKind, OfficePlan, Vec2 } from './plan'
import { pathToAmenity, pathToHome, pathToMeeting } from './plan'

export type MotionMode =
  | 'wander'
  | 'toLeisure'
  | 'atLeisure'
  | 'toMeeting'
  | 'seated'
  | 'toHome'

export type AgentMotion = {
  name: string
  mode: MotionMode
  x: number
  z: number
  path: Vec2[]
  pathI: number
  wait: number
  seatIndex: number
  wanderI: number
  amenity: AmenityKind | null
  busy: boolean
}

const WALK_SPEED = 2.2
const ROOM_PAUSE = [2.0, 5.5] as const
const LEISURE_PAUSE = [5.0, 12.0] as const
const AMENITIES: AmenityKind[] = ['pantry', 'pool', 'park', 'gym', 'game', 'sleeping', 'boss']

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

function randBetween(a: number, b: number): number {
  return a + Math.random() * (b - a)
}

function roomPause(): number {
  return randBetween(ROOM_PAUSE[0], ROOM_PAUSE[1])
}

function leisurePause(): number {
  return randBetween(LEISURE_PAUSE[0], LEISURE_PAUSE[1])
}

export type SpawnStatus = 'idle' | 'thinking' | 'meeting'

/** Collect walkable stand spots across campus (amenities + ring + room). */
function campusSpots(plan: OfficePlan, name: string): Array<{ spot: Vec2; amenity: AmenityKind | null }> {
  const out: Array<{ spot: Vec2; amenity: AmenityKind | null }> = []
  for (const kind of AMENITIES) {
    for (const spot of plan.amenities[kind]) out.push({ spot, amenity: kind })
  }
  for (const spot of plan.ring) out.push({ spot, amenity: null })
  const room = plan.rooms.find((r) => r.profile === name)
  if (room) {
    for (const spot of room.wander) out.push({ spot, amenity: null })
    out.push({ spot: room.desk, amenity: null })
  }
  return out
}

/**
 * Spawn by activity: thinking → desk, meeting → seat, idle → random campus spot.
 */
export function createMotion(
  plan: OfficePlan,
  name: string,
  status: SpawnStatus = 'idle',
): AgentMotion {
  const room = plan.rooms.find((r) => r.profile === name)
  const desk = room?.desk ?? { x: 0, z: 0 }

  if (status === 'thinking') {
    return {
      name,
      mode: 'wander',
      x: desk.x,
      z: desk.z,
      path: [],
      pathI: 0,
      wait: roomPause() + Math.random() * 2,
      seatIndex: 0,
      wanderI: 0,
      amenity: null,
      busy: true,
    }
  }

  if (status === 'meeting' && plan.meetingSeats.length) {
    const seatIndex = Math.floor(Math.random() * plan.meetingSeats.length)
    const seat = plan.meetingSeats[seatIndex]
    return {
      name,
      mode: 'seated',
      x: seat.x,
      z: seat.z,
      path: [],
      pathI: 0,
      wait: 0,
      seatIndex,
      wanderI: 0,
      amenity: null,
      busy: true,
    }
  }

  // Idle (or unknown): anywhere — amenity, ring, or own room
  const options = campusSpots(plan, name)
  const pick = options.length
    ? options[Math.floor(Math.random() * options.length)]
    : { spot: desk, amenity: null as AmenityKind | null }
  const atAmenity = pick.amenity !== null
  return {
    name,
    mode: atAmenity ? 'atLeisure' : 'wander',
    x: pick.spot.x,
    z: pick.spot.z,
    path: [],
    pathI: 0,
    wait: atAmenity ? leisurePause() : roomPause() + Math.random() * 3,
    seatIndex: 0,
    wanderI: 0,
    amenity: pick.amenity,
    busy: false,
  }
}

export function setBusy(plan: OfficePlan, m: AgentMotion, busy: boolean): void {
  if (m.busy === busy) return
  m.busy = busy
  if (busy) {
    // Abort leisure and head home to the desk.
    if (m.mode === 'toLeisure' || m.mode === 'atLeisure' || m.mode === 'wander') {
      m.mode = 'toHome'
      m.path = pathToHome(plan, m.name, { x: m.x, z: m.z })
      m.pathI = 0
      m.wait = 0
      m.amenity = null
    }
  }
}

export function sendToMeeting(plan: OfficePlan, m: AgentMotion, seatIndex: number): void {
  m.seatIndex = seatIndex
  m.mode = 'toMeeting'
  m.path = pathToMeeting(plan, m.name, seatIndex)
  m.pathI = 0
  m.wait = 0
  m.amenity = null
  m.busy = true
}

export function sendHome(plan: OfficePlan, m: AgentMotion): void {
  m.mode = 'toHome'
  m.path = pathToHome(plan, m.name, { x: m.x, z: m.z })
  m.pathI = 0
  m.wait = 0
  m.amenity = null
  m.busy = false
}

function stepAlongPath(m: AgentMotion, dt: number): boolean {
  if (m.pathI >= m.path.length) return true
  const target = m.path[m.pathI]
  const here = { x: m.x, z: m.z }
  const d = dist(here, target)
  if (d < 0.06) {
    m.x = target.x
    m.z = target.z
    m.pathI++
    return m.pathI >= m.path.length
  }
  const step = Math.min(d, WALK_SPEED * dt)
  m.x += ((target.x - m.x) / d) * step
  m.z += ((target.z - m.z) / d) * step
  return false
}

function pickLeisure(plan: OfficePlan, m: AgentMotion): void {
  const kind = AMENITIES[Math.floor(Math.random() * AMENITIES.length)]
  const spots = plan.amenities[kind]
  if (!spots.length) return
  const spotIndex = Math.floor(Math.random() * spots.length)
  m.amenity = kind
  m.mode = 'toLeisure'
  m.path = pathToAmenity(plan, m.name, kind, spotIndex)
  m.pathI = 0
  m.wait = 0
}

function pickRoomWander(plan: OfficePlan, m: AgentMotion): void {
  const room = plan.rooms.find((r) => r.profile === m.name)
  if (!room || room.wander.length === 0) {
    m.wait = roomPause()
    return
  }
  m.wanderI = (m.wanderI + 1) % room.wander.length
  const target = Math.random() < 0.4 ? room.desk : room.wander[m.wanderI]
  m.path = [target]
  m.pathI = 0
}

export function tickMotion(plan: OfficePlan, m: AgentMotion, dt: number): void {
  if (m.mode === 'seated') return

  if (m.mode === 'toMeeting') {
    if (stepAlongPath(m, dt)) {
      m.mode = 'seated'
      m.path = []
    }
    return
  }

  if (m.mode === 'toHome') {
    if (stepAlongPath(m, dt)) {
      m.mode = 'wander'
      m.path = []
      m.wait = roomPause()
      m.amenity = null
    }
    return
  }

  if (m.mode === 'toLeisure') {
    if (stepAlongPath(m, dt)) {
      m.mode = 'atLeisure'
      m.path = []
      m.wait = leisurePause()
    }
    return
  }

  if (m.mode === 'atLeisure') {
    if (m.busy) {
      sendHome(plan, m)
      return
    }
    if (m.wait > 0) {
      m.wait -= dt
      // Small fidget inside the amenity
      if (m.wait <= 0 && m.amenity) {
        const spots = plan.amenities[m.amenity]
        if (spots.length > 1 && Math.random() < 0.45) {
          const spot = spots[Math.floor(Math.random() * spots.length)]
          m.path = [spot]
          m.pathI = 0
          m.mode = 'toLeisure'
          m.wait = 0
          return
        }
      }
      return
    }
    // Done hanging out — go home
    sendHome(plan, m)
    return
  }

  // wander (in own room, or decide to leave)
  if (m.wait > 0) {
    m.wait -= dt
    return
  }

  if (m.path.length === 0) {
    if (m.busy) {
      // Stay near the desk while working
      const room = plan.rooms.find((r) => r.profile === m.name)
      if (room) {
        m.path = [room.desk]
        m.pathI = 0
      } else {
        m.wait = roomPause()
      }
      return
    }

    // Idle: ~40% leave for amenity, otherwise room wander / desk
    const roll = Math.random()
    if (roll < 0.4) {
      pickLeisure(plan, m)
    } else {
      pickRoomWander(plan, m)
    }
  }

  if (m.path.length > 0 && stepAlongPath(m, dt)) {
    m.path = []
    m.wait = roomPause()
  }
}

export function applyMotion(avatar: AgentAvatar, m: AgentMotion, dt: number): void {
  const prevX = avatar.root.position.x
  const prevZ = avatar.root.position.z
  // Pool dip: sink a little when standing in water spots
  const inPool = m.amenity === 'pool' && (m.mode === 'atLeisure' || m.mode === 'toLeisure')
  const baseY = inPool && m.mode === 'atLeisure' ? -0.25 : 0
  avatar.root.position.set(m.x, baseY, m.z)
  const dx = m.x - prevX
  const dz = m.z - prevZ
  if (Math.hypot(dx, dz) > 0.001) {
    avatar.faceYaw(Math.atan2(dx, dz))
  }
  const walking =
    (m.mode === 'wander' ||
      m.mode === 'toMeeting' ||
      m.mode === 'toHome' ||
      m.mode === 'toLeisure') &&
    m.wait <= 0 &&
    m.path.length > 0
  if (walking) {
    avatar.root.position.y = baseY + Math.abs(Math.sin(performance.now() * 0.012)) * 0.04
  }
  void dt
}
