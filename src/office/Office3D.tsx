'use client'

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { buildOffice } from './build'
import { createAvatar, type AgentAvatar } from './avatar'
import { buildPlan, type OfficePlan } from './plan'
import {
  applyMotion,
  createMotion,
  sendHome,
  sendToMeeting,
  setBusy,
  tickMotion,
  type AgentMotion,
} from './motion'

import type { RoomTheme } from '@/lib/hermes/soul'

export type LiveProfile = {
  name: string
  status: 'idle' | 'thinking' | 'meeting'
  theme?: RoomTheme
}

export type LiveMeeting = {
  id: string
  status: string
  participants: string[]
  currentSpeaker: string | null
  bubble: { speaker: string; text: string } | null
} | null

type Props = {
  profiles: LiveProfile[]
  meeting: LiveMeeting
  focusName?: string | null
  onSelect: (name: string) => void
}

const CLICK_PX = 6

export default function Office3D({ profiles, meeting, focusName, onSelect }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const focusRef = useRef(focusName)
  focusRef.current = focusName

  const stateRef = useRef<{
    profilesKey: string
    meetingId: string | null
    meetingActive: boolean
    plan: OfficePlan | null
    avatars: Map<string, AgentAvatar>
    motions: Map<string, AgentMotion>
    scene: THREE.Scene | null
    office: THREE.Group | null
    focusRoom: (name: string | null | undefined) => void
  }>({
    profilesKey: '',
    meetingId: null,
    meetingActive: false,
    plan: null,
    avatars: new Map(),
    motions: new Map(),
    scene: null,
    office: null,
    focusRoom: () => {},
  })

  useEffect(() => {
    const st = stateRef.current
    for (const p of profiles) {
      st.avatars.get(p.name)?.setStatus(p.status)
      const motion = st.motions.get(p.name)
      if (motion && st.plan) {
        // thinking = at desk working; meeting status is handled by gather walk
        const busy = p.status === 'thinking'
        if (p.status !== 'meeting') setBusy(st.plan, motion, busy)
      }
    }
    if (meeting?.bubble) {
      for (const [name, av] of st.avatars) {
        if (name === meeting.bubble!.speaker) av.setBubble(meeting.bubble!.text)
        else if (meeting.currentSpeaker !== name) av.setBubble(null)
      }
    } else {
      for (const av of st.avatars.values()) av.setBubble(null)
    }

    const active =
      !!meeting &&
      (meeting.status === 'gathering' ||
        meeting.status === 'running' ||
        meeting.status === 'minutes')
    if (st.plan) {
      if (active && (!st.meetingActive || st.meetingId !== meeting!.id)) {
        st.meetingActive = true
        st.meetingId = meeting!.id
        meeting!.participants.forEach((name, i) => {
          const m = st.motions.get(name)
          if (m) sendToMeeting(st.plan!, m, i)
        })
      } else if (!active && st.meetingActive) {
        st.meetingActive = false
        st.meetingId = null
        for (const m of st.motions.values()) {
          if (m.mode === 'toMeeting' || m.mode === 'seated') sendHome(st.plan!, m)
        }
      }
    }
  }, [profiles, meeting])

  useEffect(() => {
    stateRef.current.focusRoom(focusName)
  }, [focusName])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xdde5ef)
    stateRef.current.scene = scene

    const aspect = host.clientWidth / Math.max(1, host.clientHeight)
    const frustum = 10
    const camera = new THREE.OrthographicCamera(
      -frustum * aspect,
      frustum * aspect,
      frustum,
      -frustum,
      0.1,
      400,
    )
    camera.position.set(22, 24, 22)
    camera.lookAt(0, 0, 0)
    camera.zoom = 1.8
    camera.updateProjectionMatrix()

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(host.clientWidth, host.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.touchAction = 'none'
    host.appendChild(renderer.domElement)

    const labelRenderer = new CSS2DRenderer()
    labelRenderer.setSize(host.clientWidth, host.clientHeight)
    labelRenderer.domElement.className = 'office-labels'
    labelRenderer.domElement.style.position = 'absolute'
    labelRenderer.domElement.style.inset = '0'
    // none on the layer — labels opt back in with pointer-events: auto
    labelRenderer.domElement.style.pointerEvents = 'none'
    host.appendChild(labelRenderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.enableRotate = true
    controls.enablePan = true
    controls.enableZoom = true
    controls.screenSpacePanning = true
    controls.minPolarAngle = 0.35
    controls.maxPolarAngle = Math.PI / 2 - 0.12
    controls.minZoom = 0.35
    controls.maxZoom = 5.5
    controls.zoomSpeed = 1.2
    controls.panSpeed = 0.9
    controls.rotateSpeed = 0.7
    // Left = orbit (new view), right / two-finger = pan, wheel = zoom
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    }
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    }

    const hemi = new THREE.HemisphereLight(0xf0f5ff, 0xb8c0cc, 0.85)
    scene.add(hemi)
    const sun = new THREE.DirectionalLight(0xffffff, 1.05)
    sun.position.set(12, 22, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.left = -45
    sun.shadow.camera.right = 45
    sun.shadow.camera.top = 45
    sun.shadow.camera.bottom = -45
    scene.add(sun)

    // Click vs drag: only select when the pointer barely moved
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let downX = 0
    let downY = 0
    let downButton = -1

    function pickAvatar(clientX: number, clientY: number): string | null {
      const rect = renderer.domElement.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const roots = [...stateRef.current.avatars.values()].map((a) => a.root)
      const hits = raycaster.intersectObjects(roots, true)
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object
        while (obj) {
          if (obj.userData.profile) return String(obj.userData.profile)
          obj = obj.parent
        }
      }
      return null
    }

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX
      downY = e.clientY
      downButton = e.button
    }

    const onPointerUp = (e: PointerEvent) => {
      if (downButton !== 0 || e.button !== 0) return
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > CLICK_PX) return
      const name = pickAvatar(e.clientX, e.clientY)
      if (name) onSelectRef.current(name)
    }

    // Stop the browser context menu so right-drag pan works
    const onContextMenu = (e: Event) => e.preventDefault()

    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('contextmenu', onContextMenu)

    const clock = new THREE.Clock()
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, clock.getDelta())
      controls.update()
      const st = stateRef.current
      if (st.plan) {
        for (const m of st.motions.values()) {
          tickMotion(st.plan, m, dt)
          const av = st.avatars.get(m.name)
          if (av) applyMotion(av, m, dt)
        }
      }
      renderer.render(scene, camera)
      labelRenderer.render(scene, camera)
    }
    tick()

    const onResize = () => {
      const w = host.clientWidth
      const h = host.clientHeight
      const a = w / Math.max(1, h)
      camera.left = -frustum * a
      camera.right = frustum * a
      camera.top = frustum
      camera.bottom = -frustum
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      labelRenderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    const rebuild = (list: LiveProfile[]) => {
      const st = stateRef.current
      const names = list.map((p) => p.name)
      const themes: Record<string, RoomTheme> = {}
      for (const p of list) {
        if (p.theme) themes[p.name] = p.theme
      }
      // Rebuild when roster OR soul themes change (titles drive door tags / decor).
      const key =
        names.slice().sort().join(',') +
        '|' +
        names
          .map((n) => `${n}:${themes[n]?.decor || ''}:${themes[n]?.title || ''}`)
          .sort()
          .join(',')
      if (key === st.profilesKey && st.office) return
      st.profilesKey = key

      if (st.office) {
        scene.remove(st.office)
        st.office.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose()
        })
      }
      for (const av of st.avatars.values()) {
        av.label.element.remove()
        av.bubble.element.remove()
        scene.remove(av.root)
      }
      st.avatars.clear()
      st.motions.clear()

      const plan = buildPlan(names)
      st.plan = plan
      const office = buildOffice(plan, themes)
      st.office = office
      scene.add(office)

      st.focusRoom = (name) => {
        const room = name ? plan.rooms.find((r) => r.profile === name) : null
        if (room) {
          // Look in through the glass cutaway for that wing
          const dist = 11
          const h = 13
          let px = room.x + dist
          let pz = room.z + dist
          if (room.wing === 'north') {
            px = room.x + dist * 0.85
            pz = room.z - dist // from courtyard / south
          } else if (room.wing === 'east') {
            px = room.x - dist
            pz = room.z + dist * 0.85
          } else if (room.wing === 'west') {
            px = room.x + dist
            pz = room.z + dist * 0.85
          } else if (room.wing === 'south') {
            px = room.x + dist * 0.85
            pz = room.z + dist
          }
          controls.target.set(room.x, 0.7, room.z)
          camera.position.set(px, h, pz)
          camera.zoom = 2.8
        } else {
          const cx = (plan.bounds.minX + plan.bounds.maxX) / 2
          const cz = (plan.bounds.minZ + plan.bounds.maxZ) / 2
          controls.target.set(cx, 0.4, cz)
          camera.position.set(cx + 22, 24, cz + 22)
          camera.zoom = 1.6
        }
        camera.updateProjectionMatrix()
        controls.update()
      }
      // Focus current room if set; otherwise stay on campus overview
      st.focusRoom(focusRef.current || null)

      for (const p of list) {
        const av = createAvatar(p.name, p.theme?.accent, p.theme?.title)
        av.setOnSelect((n) => onSelectRef.current(n))
        av.setStatus(p.status)
        const motion = createMotion(plan, p.name, p.status)
        av.root.position.set(motion.x, 0, motion.z)
        st.avatars.set(p.name, av)
        st.motions.set(p.name, motion)
        scene.add(av.root)
      }
    }

    ;(host as HTMLDivElement & { __rebuild?: (list: LiveProfile[]) => void }).__rebuild = rebuild
    rebuild(profiles)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('contextmenu', onContextMenu)
      controls.dispose()
      renderer.dispose()
      host.innerHTML = ''
      stateRef.current.scene = null
      stateRef.current.office = null
      stateRef.current.avatars.clear()
      stateRef.current.motions.clear()
      stateRef.current.profilesKey = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const host = hostRef.current as (HTMLDivElement & { __rebuild?: (list: LiveProfile[]) => void }) | null
    host?.__rebuild?.(profiles)
  }, [profiles])

  return <div className="office3d" ref={hostRef} />
}
