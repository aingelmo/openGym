import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { strengthExerciseRows, strengthExerciseRowsForMuscle, primaryMuscleOf } from './strength-exercises.js'
import { strengthOf } from './recovery.ts'
import { registerCustom } from './exercises.ts'

const DAY = 86400000
const NOW = Date.UTC(2026, 7, 8, 12) // 2026-08-08 12:00 UTC

const CUSTOMS = [
  { id: 'bench', n: 'Bench Press', tg: 'chest', mg: 'triceps', sm: ['deltoids'] },
  { id: 'squat', n: 'Squat', tg: 'quadriceps', mg: 'glutes' },
  { id: 'fly', n: 'Cable Crossovers', tg: 'deltoids', mg: 'chest' },
  { id: 'pushdown', n: 'Triceps Pushdown', tg: 'triceps' },
  { id: 'undone', n: 'Undone Lift', tg: 'upper-back' },
  { id: 'stretch', n: 'Chest Stretch', tg: 'chest' },
]

beforeEach(() => registerCustom(CUSTOMS))
afterEach(() => registerCustom([]))

function workout(dayAgo, entries) {
  const d = new Date(NOW - dayAgo * DAY)
  const iso = d.toISOString().slice(0, 10)
  return { id: 'x' + iso, d: iso, start: NOW - dayAgo * DAY, unit: 'kg', entries }
}

const bench = { id: 'bench', n: 'Bench Press', muscleWeights: { chest: 1, triceps: 0.4, deltoids: 0.4 }, sets: [
  { phase: 'warmup', w: 40, r: 8, done: true, unit: 'kg' },
  { phase: 'work', w: 80, r: 8, done: true, unit: 'kg' },
  { phase: 'work', w: 85, r: 6, done: true, unit: 'kg' },
] }
// est 85x6 -> 102.0 ; 80x8 -> 101.3 ; warmup 40x8 -> 50.7 (must never win)

const squat = { id: 'squat', n: 'Squat', muscleWeights: { quadriceps: 1, glutes: 0.4 }, sets: [
  { phase: 'work', w: 100, r: 5, done: true, unit: 'kg' },
] }
// est 100x5 -> 116.7 ; trained 30 days ago -> quadriceps decayed (30d - 14d = 16d / 28d half-life)

const fly = { id: 'fly', n: 'Cable Crossovers', muscleWeights: { chest: 0.4, deltoids: 1 }, sets: [
  { phase: 'work', w: 20, r: 12, done: true, unit: 'kg' },
] }
// est 20x12 -> 28 ; chest is SECONDARY here

const pushdown = { id: 'pushdown', n: 'Triceps Pushdown', muscleWeights: { triceps: 1 }, sets: [
  { phase: 'work', w: 30, r: 10, done: true, unit: 'kg' },
] }
// est 30x10 -> 40

const undone = { id: 'undone', n: 'Undone Lift', muscleWeights: { 'upper-back': 1 }, sets: [
  { phase: 'work', w: 200, r: 5, done: false, unit: 'kg' },
] }

const noLoad = { id: 'stretch', n: 'Chest Stretch', muscleWeights: { chest: 0.4 }, sets: [
  { phase: 'work', w: 0, r: 10, done: true },
] }

const unitState = (workouts) => ({ unit: 'kg', workouts })

describe('strengthExerciseRows', () => {
  it('lists every exercise with an estimate, warm-ups excluded, sorted by expected current 1RM', () => {
    const S = unitState([
      workout(3, [bench]),
      workout(30, [squat]),
      workout(3, [fly, pushdown]),
      workout(2, [undone, noLoad]),
    ])
    const rows = strengthExerciseRows(S, NOW)
    // undone (no completed set) and stretch (no load) have no estimate -> omitted
    expect(rows.map(r => r.id).sort()).toEqual(['bench', 'fly', 'pushdown', 'squat'])
    // strongest expected current first: bench 102 > squat ~78.5 > pushdown 40 > fly 28
    expect(rows[0].id).toBe('bench')
    expect(rows.at(-1).id).toBe('fly')
  })

  it('keeps warm-up sets out of the estimate and reports the date of the best work set', () => {
    const S = unitState([workout(3, [bench])])
    const rows = strengthExerciseRows(S, NOW)
    expect(rows).toHaveLength(1)
    expect(rows[0].est).toBe(102) // 85x6, not 80x8, not the 40x8 warm-up
    expect(rows[0].estDate).toBe('2026-08-05')
    expect(rows[0].primary).toBe('chest')
  })

  it('carries the spread of the formulas around the estimate, for the muted range beside it', () => {
    const rows = strengthExerciseRows(unitState([workout(3, [bench])]), NOW)
    expect(rows[0].spread.low).toBeLessThan(102)
    expect(rows[0].spread.high).toBeGreaterThan(102)
  })

  it('resolves real exercise names from the catalogue even when entries lack a name snapshot', () => {
    // Imported history entries are { id, sets, topW } - no `n` snapshot. The catalogue
    // (or the registered custom) must supply the display name, not the raw id.
    const nameless = { id: 'bench', sets: bench.sets } // no n, no muscleWeights
    const S = unitState([workout(3, [nameless])])
    const rows = strengthExerciseRows(S, NOW)
    expect(rows).toHaveLength(1)
    expect(rows[0].name).toBe('Bench Press')
    expect(rows[0].id).toBe('bench')
    const muscleRows = strengthExerciseRowsForMuscle(S, NOW, 'chest')
    expect(muscleRows[0].name).toBe('Bench Press')
  })

  it('uses nested exercise snapshots for a deleted custom exercise', () => {
    const deleted = {
      id: 'deleted-custom',
      muscleSnapshot: { n: 'Deleted custom', muscleWeights: { chest: 1 } },
      sets: [{ phase: 'work', warmup: true, w: 80, r: 8, done: true, unit: 'kg' }],
    }
    const S = unitState([workout(3, [deleted])])
    const rows = strengthExerciseRows(S, NOW)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'deleted-custom', name: 'Deleted custom', primary: 'chest', est: 101.3 })
    expect(strengthExerciseRowsForMuscle(S, NOW, 'chest')[0].name).toBe('Deleted custom')
  })

  it('applies the exercise own decay to the expected current 1RM', () => {
    const S = unitState([workout(3, [bench]), workout(30, [squat])])
    const rows = strengthExerciseRows(S, NOW)
    const benchRow = rows.find(r => r.id === 'bench')
    const squatRow = rows.find(r => r.id === 'squat')
    // bench last done 3 days ago -> still inside the 14-day full-retention plateau
    expect(benchRow.decay).toBe(1)
    expect(benchRow.current).toBe(102)
    // squat last done 30 days ago -> 16 days past the plateau at a 28-day half-life
    const squatDecay = 0.5 ** (16 / 28)
    expect(squatRow.decay).toBeCloseTo(squatDecay, 4)
    expect(squatRow.current).toBeCloseTo(Math.round(116.7 * squatDecay * 10) / 10, 2)
  })

  it('keeps the exercise own decay even when its muscle is kept fresh by other work', () => {
    // bench last done 30 days ago, but chest is fresh (fly trained 3 days ago): the row
    // speaks for the exercise, so bench still shows its own decline.
    const S = unitState([workout(30, [bench]), workout(3, [fly])])
    const rows = strengthExerciseRows(S, NOW)
    const benchRow = rows.find(r => r.id === 'bench')
    const benchDecay = 0.5 ** (16 / 28)
    expect(benchRow.decay).toBeCloseTo(benchDecay, 4)
    expect(benchRow.current).toBeCloseTo(Math.round(102 * benchDecay * 10) / 10, 2)
  })

  it('uses a later completed duplicate for strength and its saved metadata', () => {
    const preparation = {
      id: 'deleted-duplicate',
      muscleSnapshot: { n: 'Preparation copy', muscleWeights: { chest: 1 } },
      sets: [{ phase: 'warmup', w: 200, r: 5, done: true }],
    }
    const work = {
      id: 'deleted-duplicate',
      muscleSnapshot: { n: 'Working copy', muscleWeights: { back: 1 } },
      sets: [{ phase: 'work', w: 100, r: 5, done: true }],
    }
    const S = unitState([workout(3, [preparation, work])])
    const before = structuredClone(S)
    const row = strengthExerciseRows(S, NOW)[0]
    expect(row).toMatchObject({ id: 'deleted-duplicate', name: 'Working copy', primary: 'back', est: 116.7, current: 116.7 })
    expect(strengthExerciseRowsForMuscle(S, NOW, 'back')[0]).toMatchObject({ id: 'deleted-duplicate', weight: 1 })
    expect(strengthExerciseRowsForMuscle(S, NOW, 'chest')).toEqual([])
    expect(S).toEqual(before)
  })

  it('says whether the row comes from a single measured rep or an estimate, and from which set', () => {
    const single = { id: 'bench', n: 'Bench Press', muscleWeights: { chest: 1 }, sets: [
      { phase: 'work', w: 140, r: 1, done: true, unit: 'kg' },
    ] }
    const [measured] = strengthExerciseRows(unitState([workout(3, [single])]), NOW)
    expect(measured).toMatchObject({ est: 140, measured: true, source: { w: 140, r: 1 } })
    // the existing bench best is 85x6 -> 102.0, an estimate, so `measured` is false
    const [estimated] = strengthExerciseRows(unitState([workout(3, [bench])]), NOW)
    expect(estimated).toMatchObject({ est: 102, measured: false, source: { w: 85, r: 6 } })
    // one rep plus a longer, better estimate: `measured` follows the set that actually won
    const mixed = { id: 'bench', sets: [
      { phase: 'work', w: 100, r: 1, done: true, unit: 'kg' },
      { phase: 'work', w: 85, r: 6, done: true, unit: 'kg' },
    ] }
    expect(strengthExerciseRows(unitState([workout(3, [mixed])]), NOW)[0])
      .toMatchObject({ est: 102, measured: false, source: { w: 85, r: 6 } })
  })

  it('leaves grouped (superset or circuit) entries out of the estimate when asked', () => {
    // The metcon set is heavier on paper (80x10 -> 106.7) than the real single (100x1), and it
    // was done later, so it also owns the default decay date.
    const metcon = { id: 'bench', sg: 'sg1', sets: [{ phase: 'work', w: 80, r: 10, done: true, unit: 'kg' }] }
    const single = { id: 'bench', sets: [{ phase: 'work', w: 100, r: 1, done: true, unit: 'kg' }] }
    const S = unitState([workout(30, [single]), workout(3, [metcon])])
    const before = structuredClone(S)

    const rows = strengthExerciseRows(S, NOW)
    expect(rows[0]).toMatchObject({ est: 106.7, measured: false, decay: 1 })
    // false is the exact current behaviour, not a near miss
    expect(strengthExerciseRows(S, NOW, { excludeCircuits: false })).toEqual(rows)

    const strict = strengthExerciseRows(S, NOW, { excludeCircuits: true })
    expect(strict[0]).toMatchObject({ est: 100, measured: true })
    // the decay date comes from the same filtered history (30 days ago: 16 past the plateau)
    expect(strict[0].decay).toBeCloseTo(0.5 ** (16 / 28), 4)
    // a grouped entry next to a plain one in the SAME workout: the filter drops the entry, not
    // the session, and the muscle list reads the same filtered names and muscles
    const sameDay = unitState([workout(3, [metcon, single])])
    expect(strengthExerciseRows(sameDay, NOW)[0]).toMatchObject({ est: 106.7 })
    expect(strengthExerciseRows(sameDay, NOW, { excludeCircuits: true })[0]).toMatchObject({ est: 100, measured: true, decay: 1 })
    expect(strengthExerciseRowsForMuscle(sameDay, NOW, 'chest', { excludeCircuits: true })[0]).toMatchObject({ est: 100, primary: 'chest' })
    // an exercise whose only work was grouped has no estimate left, so it has no row
    expect(strengthExerciseRows(unitState([workout(3, [metcon])]), NOW, { excludeCircuits: true })).toEqual([])
    expect(S).toEqual(before)
  })

  it('reads the detraining curve from the profile, keeping 14 d / 28 d / 0.5 by default', () => {
    const base = unitState([workout(30, [squat])])
    expect(strengthExerciseRows(base, NOW)[0].decay).toBeCloseTo(0.5 ** (16 / 28), 4)
    expect(strengthOf(base.workouts, NOW).quadriceps).toBeCloseTo(0.5 ** (16 / 28), 4)

    // a profile that detrains slower: 28 days at full strength, a 7-day half-life, a 0.6 floor
    const S = { ...base, strengthDecay: { fullDays: 28, halfLifeDays: 7, floor: 0.6 } }
    const expected = 0.5 ** (2 / 7)
    expect(strengthExerciseRows(S, NOW)[0].decay).toBeCloseTo(expected, 4)
    expect(strengthOf(S.workouts, NOW, { strengthDecay: S.strengthDecay }).quadriceps).toBeCloseTo(expected, 4)
    // the floor is still the floor, just the profile's
    expect(strengthOf(S.workouts, NOW + 400 * DAY, { strengthDecay: S.strengthDecay }).quadriceps).toBe(0.6)
  })

  it('chooses deleted-exercise metadata from the newest workout date', () => {
    const newest = {
      id: 'deleted-by-date',
      muscleSnapshot: { n: 'Newest copy', muscleWeights: { back: 1 } },
      sets: [{ phase: 'work', w: 100, r: 5, done: true }],
    }
    const older = {
      id: 'deleted-by-date',
      muscleSnapshot: { n: 'Older copy', muscleWeights: { chest: 1 } },
      sets: [{ phase: 'work', w: 90, r: 5, done: true }],
    }
    const S = unitState([
      workout(3, [newest]),
      workout(30, [older]),
    ])
    const row = strengthExerciseRows(S, NOW)[0]
    expect(row).toMatchObject({ id: 'deleted-by-date', name: 'Newest copy', primary: 'back' })
    expect(strengthExerciseRowsForMuscle(S, NOW, 'back')[0]).toMatchObject({ name: 'Newest copy', weight: 1 })
    expect(strengthExerciseRowsForMuscle(S, NOW, 'chest')).toEqual([])
  })
})

describe('strengthExerciseRowsForMuscle', () => {
  it('lists primary and secondary exercises for the tapped muscle, with that muscle decay', () => {
    const S = unitState([workout(3, [bench, fly, pushdown])])
    const rows = strengthExerciseRowsForMuscle(S, NOW, 'chest')
    expect(rows.map(r => r.id).sort()).toEqual(['bench', 'fly'])
    const benchRow = rows.find(r => r.id === 'bench')
    const flyRow = rows.find(r => r.id === 'fly')
    expect(benchRow.weight).toBe(1)
    expect(benchRow.primary).toBe('chest')
    expect(flyRow.weight).toBe(0.4)
    expect(flyRow.primary).toBe('front-delts') // a generic shoulder leads with the front head
    expect(flyRow.decay).toBe(1) // chest is at full retention
    expect(flyRow.current).toBe(28)
  })

  it('the tapped muscle filters the list; the row decay stays the exercise own', () => {
    const S = unitState([workout(3, [bench]), workout(30, [fly])])
    const rows = strengthExerciseRowsForMuscle(S, NOW, 'triceps')
    const benchRow = rows.find(r => r.id === 'bench')
    // bench trains triceps secondarily (0.4), so it appears under the tapped triceps -
    // but the decay is bench's own (3 days ago -> full), not triceps' stale muscle value.
    expect(benchRow.weight).toBe(0.4)
    expect(benchRow.primary).toBe('chest')
    expect(benchRow.decay).toBe(1)
    expect(benchRow.current).toBe(102)
  })

  it('returns nothing for a muscle nothing trains', () => {
    const S = unitState([workout(3, [bench])])
    expect(strengthExerciseRowsForMuscle(S, NOW, 'biceps')).toEqual([])
  })

  it('does not expose zero-weight historical mappings as strength rows', () => {
    const zeroMapped = {
      id: 'deleted-zero-mapped',
      muscleSnapshot: { n: 'Zero mapped', muscleWeights: { chest: 1, biceps: 0 } },
      sets: [{ phase: 'work', w: 80, r: 8, done: true, unit: 'kg' }],
    }
    const S = unitState([workout(3, [zeroMapped])])

    expect(strengthExerciseRowsForMuscle(S, NOW, 'chest')).toHaveLength(1)
    expect(strengthExerciseRowsForMuscle(S, NOW, 'biceps')).toEqual([])
  })
})

describe('primaryMuscleOf', () => {
  it('prefers the catalogue, then the logged snapshot, and handles missing metadata', () => {
    expect(primaryMuscleOf({ id: 'bench', muscleWeights: {} }).slug).toBe('chest') // catalogue wins
    expect(primaryMuscleOf({ muscleWeights: { chest: 1, triceps: 0.4 } }).slug).toBe('chest') // snapshot fallback
    expect(primaryMuscleOf({ tg: 'back', mg: 'biceps' }).slug).toBe('lats') // canonicalised: the old "Lats & upper back" reads as both, the lats first
    expect(primaryMuscleOf({})).toBeNull()
    expect(primaryMuscleOf(null)).toBeNull()
  })

  it('never selects an explicit zero as the primary muscle', () => {
    expect(primaryMuscleOf({ muscleWeights: { chest: 0, biceps: 0 } })).toBeNull()
    expect(primaryMuscleOf({ muscleWeights: { chest: 1, biceps: 0 } })).toEqual({ slug: 'chest', weight: 1 })
  })
})
