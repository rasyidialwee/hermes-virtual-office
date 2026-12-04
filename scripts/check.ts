/**
 * Lightweight invariants for the simple office.
 * Run: npm run check
 */
import assert from 'node:assert/strict'
import { officeChatArgs } from '../src/lib/hermes/chat'
import { parseMeetingReply } from '../src/lib/hermes/meeting'
import { providersToModels } from '../src/lib/hermes/profiles'
import { themeFromSoul } from '../src/lib/hermes/soul'
import { buildPlan, pathToAmenity, roomsOverlap } from '../src/office/plan'

let passed = 0
function ok(label: string) {
  passed++
  console.log(`  ✓ ${label}`)
}

console.log('plan')
for (const n of [1, 2, 3, 5, 7, 12]) {
  const names = Array.from({ length: n }, (_, i) => `agent${i + 1}`)
  const plan = buildPlan(names)
  const profiles = plan.rooms.filter((r) => r.kind === 'profile')
  assert.equal(profiles.length, n, `expected ${n} profile rooms`)
  assert.ok(plan.rooms.some((r) => r.kind === 'meeting'), 'has meeting room')
  assert.ok(plan.rooms.some((r) => r.kind === 'pantry'), 'has pantry')
  assert.ok(plan.rooms.some((r) => r.kind === 'gym'), 'has gym')
  assert.ok(plan.rooms.some((r) => r.kind === 'game'), 'has game room')
  assert.ok(plan.rooms.some((r) => r.kind === 'boss'), 'has boss room')
  assert.ok(plan.rooms.some((r) => r.kind === 'sleeping'), 'has sleeping room')
  assert.ok(plan.rooms.some((r) => r.kind === 'pool'), 'has pool')
  assert.ok(plan.rooms.some((r) => r.kind === 'park'), 'has park')
  assert.ok(!plan.rooms.some((r) => r.kind === 'reception'), 'no reception')
  assert.ok(plan.rooms.some((r) => r.kind === 'courtyard'), 'has courtyard')
  const corridors = plan.rooms.filter((r) => r.kind === 'corridor')
  assert.equal(corridors.length, 4, 'four corridor strips')
  assert.ok(plan.meetingSeats.length >= 4, 'meeting seats')
  assert.ok(plan.amenities.pantry.length >= 2, 'pantry spots')
  assert.ok(plan.amenities.pool.length >= 2, 'pool spots')
  assert.ok(plan.amenities.park.length >= 2, 'park spots')
  assert.ok(plan.amenities.gym.length >= 2, 'gym spots')
  assert.ok(plan.amenities.game.length >= 2, 'game spots')
  assert.ok(plan.ring.length >= 4, 'courtyard ring')

  const eastCorr = plan.rooms.find((r) => r.id === 'corridor-east')!
  const westCorr = plan.rooms.find((r) => r.id === 'corridor-west')!
  for (const r of profiles) {
    assert.ok(r.wing === 'west' || r.wing === 'east', `${r.profile} on side wing`)
    const corr = r.wing === 'east' ? eastCorr : westCorr
    const doorToCorr = Math.abs(r.door.x - corr.x)
    assert.ok(doorToCorr < corr.w / 2 + 0.6, `${r.profile} door near ${corr.id}`)
  }

  for (let i = 0; i < plan.rooms.length; i++) {
    for (let j = i + 1; j < plan.rooms.length; j++) {
      assert.equal(
        roomsOverlap(plan.rooms[i], plan.rooms[j]),
        false,
        `overlap ${plan.rooms[i].id} vs ${plan.rooms[j].id} (n=${n})`,
      )
    }
  }
  for (const r of profiles) {
    assert.ok(r.wander.length >= 2, `${r.profile} wander points`)
    assert.ok(Number.isFinite(r.desk.x) && Number.isFinite(r.desk.z), `${r.profile} desk`)
    const path = pathToAmenity(plan, r.profile!, 'pantry')
    assert.ok(path.length >= 3, `${r.profile} path to pantry`)
    const gymPath = pathToAmenity(plan, r.profile!, 'gym')
    assert.ok(gymPath.length >= 3, `${r.profile} path to gym`)
  }
  ok(`n=${n} ring courtyard layout`)
}

{
  const plan = buildPlan(['mt', 'mrlah', 'yaya', 'meonz', 'sam', 'roku', 'sarah'])
  const west = plan.rooms.filter((r) => r.wing === 'west').map((r) => r.profile)
  const east = plan.rooms.filter((r) => r.wing === 'east').map((r) => r.profile)
  assert.deepEqual(west, ['mt', 'mrlah', 'yaya', 'meonz'])
  assert.deepEqual(east, ['sam', 'roku', 'sarah'])
  ok('sketch wing assignment')
}

console.log('meeting reply parser')
{
  assert.deepEqual(parseMeetingReply('PASS'), { kind: 'pass', text: 'PASS', handoff: null })
  assert.deepEqual(parseMeetingReply('pass.'), { kind: 'pass', text: 'PASS', handoff: null })
  const h = parseMeetingReply('TO: sarah\nI think we should ship Friday.')
  assert.equal(h.kind, 'speech')
  assert.equal(h.handoff, 'sarah')
  assert.match(h.text, /ship Friday/)
  const p = parseMeetingReply('TO: roku PASS')
  assert.equal(p.kind, 'pass')
  assert.equal(p.handoff, 'roku')
  const s = parseMeetingReply('Looks good to me.')
  assert.equal(s.kind, 'speech')
  assert.equal(s.handoff, null)
  ok('PASS / TO: / speech')
}

console.log('chat CLI args')
{
  assert.deepEqual(officeChatArgs('sarah', 'hi'), ['-p', 'sarah', 'chat', '-q', 'hi', '-Q'])
  assert.deepEqual(officeChatArgs('sarah', 'hi', 'sess_1'), [
    '-p',
    'sarah',
    'chat',
    '--resume',
    'sess_1',
    '-q',
    'hi',
    '-Q',
  ])
  ok('officeChatArgs shape')
}

console.log('model catalogue')
{
  const models = providersToModels([
    { name: 'alpha', base_url: 'http://x', model: 'm1', models: { m2: {}, m1: {} } },
    { name: '', base_url: 'http://y', model: 'skip' },
    { name: 'beta', base_url: '', model: 'skip2' },
  ])
  assert.deepEqual(
    models.map((m) => m.model).sort(),
    ['m1', 'm2'],
  )
  ok('providersToModels')
}

console.log('soul themes')
{
  const trader = themeFromSoul('mt', '# SOUL\n> Aku MT. Disciplined trader.\nRisk-aware. Never FOMO. Stop loss wajib.')
  assert.equal(trader.decor, 'trader')
  assert.equal(trader.title, 'Trader')
  const mrlah = themeFromSoul('mrlah', '# SOUL\n> Trader. Discipline above all.')
  assert.equal(mrlah.decor, 'trader')
  assert.equal(mrlah.accent, 0xea580c)
  const eng = themeFromSoul(
    'roku',
    '# SOUL.md — SENIOR SOFTWARE ENGINEER\nLaravel, TypeScript, Docker. Maintainable code.',
  )
  assert.equal(eng.decor, 'engineer')
  assert.match(eng.title, /Engineer/i)
  const fin = themeFromSoul('sam', '# SAM\nPersonal financial advisor. Debt freedom. AKPK. Ringgit.')
  assert.equal(fin.decor, 'finance')
  const love = themeFromSoul('sarah', '# Sarah\nAwak panggil I Sarah. I your girlfriend — warm, flirty, sayang.')
  assert.equal(love.decor, 'companion')
  ok('themeFromSoul decor mapping')
}

console.log(`\n${passed} checks passed`)
