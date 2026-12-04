'use client'

import { create } from 'zustand'
import type { RoomTheme } from '@/lib/hermes/soul'

export type ProfileRow = {
  name: string
  model: string | null
  provider: string | null
  status: 'idle' | 'thinking' | 'meeting'
  theme?: RoomTheme
}

export type MeetingBubble = { speaker: string; text: string }

export type MeetingSummary = {
  id: string
  topic: string
  status: string
  participants: string[]
  currentSpeaker: string | null
  bubble: MeetingBubble | null
} | null

type State = {
  profiles: ProfileRow[]
  meeting: MeetingSummary
  /** Camera focus target (show room) — independent of chat. */
  focused: string | null
  /** Who the chat panel is talking to. */
  chatAgent: string | null
  chatOpen: boolean
  /** Name menu open for this agent (show room / talk). */
  menuAgent: string | null
  gatherOpen: boolean
  error: string | null
  openAgentMenu: (name: string) => void
  closeAgentMenu: () => void
  showRoom: (name: string) => void
  talkTo: (name: string) => void
  setChatOpen: (open: boolean) => void
  setGatherOpen: (open: boolean) => void
  setRoster: (profiles: ProfileRow[], meeting: MeetingSummary) => void
  setError: (error: string | null) => void
}

export const useOffice = create<State>((set) => ({
  profiles: [],
  meeting: null,
  focused: null,
  chatAgent: null,
  chatOpen: false,
  menuAgent: null,
  gatherOpen: false,
  error: null,
  openAgentMenu: (name) => set({ menuAgent: name }),
  closeAgentMenu: () => set({ menuAgent: null }),
  showRoom: (name) => set({ focused: name, menuAgent: null }),
  talkTo: (name) =>
    set({ focused: name, chatAgent: name, chatOpen: true, menuAgent: null }),
  setChatOpen: (open) =>
    set(open ? { chatOpen: true } : { chatOpen: false, chatAgent: null }),
  setGatherOpen: (open) => set({ gatherOpen: open }),
  setRoster: (profiles, meeting) => set({ profiles, meeting }),
  setError: (error) => set({ error }),
}))
