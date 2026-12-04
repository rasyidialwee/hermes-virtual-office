# Hermes Office

A simple isometric virtual office for [Hermes Agent](https://github.com/NousResearch/Hermes-Agent) profiles.

- Each profile gets its own glass-walled room
- Click an avatar to chat with that profile (memory via Hermes sessions)
- Gather several profiles into the meeting room and let them talk turn-by-turn
- Optional per-profile model picker; meeting minutes saved under `data/meetings/`

## Quick start

```bash
cp .env.example .env.local
# set HERMES_BIN if needed
npm install
npm run dev
```

Open http://127.0.0.1:3001

## Scripts

```bash
npm run typecheck
npm run check
npm run build
```

## How it talks to Hermes

All agent I/O goes through the CLI:

```bash
hermes -p <profile> chat -q "<message>" -Q
hermes -p <profile> chat --resume <session_id> -q "<message>" -Q
```

Profiles are discovered from `~/.hermes/profiles/*/config.yaml` (plus the install `default` profile). Set `HIDDEN_PROFILES=default` (the default) to keep the install profile off the floor.

## Meeting loop

1. Pick participants and a topic → **Gather**
2. Avatars walk to the meeting room
3. Round-robin turns over the CLI; agents may reply `PASS` or `TO: Name`
4. Minutes (Decisions / Action Items / Risks) are written to `data/meetings/<id>.md`
5. Avatars walk home

## Stack

Next.js 15 · React 19 · Three.js (orthographic isometric) · zustand
