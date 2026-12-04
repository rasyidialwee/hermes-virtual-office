/**
 * Low-poly person: body + head + arms, shirt color hashed from the profile name.
 * CSS2D name label and optional speech bubble are attached as Object3D children
 * whose DOM is managed by CSS2DRenderer in Office3D.
 */
import * as THREE from 'three'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'

export function shirtColor(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  const hue = h % 360
  const c = new THREE.Color().setHSL(hue / 360, 0.45, 0.48)
  return c.getHex()
}

export type AgentAvatar = {
  name: string
  root: THREE.Group
  label: CSS2DObject
  bubble: CSS2DObject
  setBubble: (text: string | null) => void
  setStatus: (status: 'idle' | 'thinking' | 'meeting') => void
  faceYaw: (yaw: number) => void
  setOnSelect: (fn: ((name: string) => void) | null) => void
}

export function createAvatar(name: string, accent?: number, title?: string): AgentAvatar {
  const root = new THREE.Group()
  root.name = `avatar-${name}`
  root.userData.profile = name

  const shirt = accent ?? shirtColor(name)
  const skin = 0xe9c19a
  const pants = 0x3a4554

  const bodyMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.7 })
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 })
  const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.75 })

  // Legs
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.16), pantsMat)
  legL.position.set(-0.1, 0.225, 0)
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.16), pantsMat)
  legR.position.set(0.1, 0.225, 0)
  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.24), bodyMat)
  torso.position.set(0, 0.7, 0)
  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat)
  head.position.set(0, 1.1, 0)
  // Arms
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), bodyMat)
  armL.position.set(-0.3, 0.7, 0)
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), bodyMat)
  armR.position.set(0.3, 0.7, 0)

  // Large click capsule. Must stay object.visible=true — Three.js skips
  // raycasts against visible=false. Opacity 0 keeps it unseen.
  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.7, 1.6, 10),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  )
  hit.position.set(0, 0.8, 0)
  hit.userData.profile = name

  for (const m of [legL, legR, torso, head, armL, armR, hit]) {
    m.castShadow = m !== hit
    m.receiveShadow = m !== hit
    m.userData.profile = name
    root.add(m)
  }

  // Name + role label (also clickable — CSS2D sits above the WebGL canvas)
  const labelEl = document.createElement('div')
  labelEl.className = 'avatar-label'
  labelEl.innerHTML = title
    ? `<span class="avatar-name">${name}</span><span class="avatar-role">${title}</span>`
    : `<span class="avatar-name">${name}</span>`
  labelEl.title = `${name} — show room or talk`
  labelEl.style.pointerEvents = 'auto'
  labelEl.style.cursor = 'pointer'
  if (accent != null) {
    labelEl.style.borderColor = `#${accent.toString(16).padStart(6, '0')}`
  }
  let onSelect: ((name: string) => void) | null = null
  const fire = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
    onSelect?.(name)
  }
  labelEl.addEventListener('pointerup', fire)
  labelEl.addEventListener('click', fire)
  const label = new CSS2DObject(labelEl)
  label.position.set(0, 1.85, 0)
  root.add(label)

  // Speech bubble
  const bubbleEl = document.createElement('div')
  bubbleEl.className = 'avatar-bubble'
  bubbleEl.style.display = 'none'
  const bubble = new CSS2DObject(bubbleEl)
  bubble.position.set(0, 1.85, 0)
  root.add(bubble)

  function setBubble(text: string | null) {
    if (!text) {
      bubbleEl.style.display = 'none'
      bubbleEl.textContent = ''
      return
    }
    bubbleEl.textContent = text.length > 90 ? text.slice(0, 87) + '…' : text
    bubbleEl.style.display = 'block'
  }

  function setStatus(status: 'idle' | 'thinking' | 'meeting') {
    labelEl.dataset.status = status
    const role = title ? `<span class="avatar-role">${title}</span>` : ''
    if (status === 'thinking') {
      labelEl.innerHTML = `<span class="avatar-name">${name} · …</span>${role}`
    } else if (status === 'meeting') {
      labelEl.innerHTML = `<span class="avatar-name">${name} · meeting</span>${role}`
    } else {
      labelEl.innerHTML = `<span class="avatar-name">${name}</span>${role}`
    }
  }

  function faceYaw(yaw: number) {
    root.rotation.y = yaw
  }

  function setOnSelect(fn: ((name: string) => void) | null) {
    onSelect = fn
  }

  return { name, root, label, bubble, setBubble, setStatus, faceYaw, setOnSelect }
}
