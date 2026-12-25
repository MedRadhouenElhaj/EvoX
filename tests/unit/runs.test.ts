import { expect, it } from 'vitest'
import { FORMS, type FormId } from '../../src/data/forms'
import { ELDERS } from '../../src/data/species'
import { Sim } from '../../src/sim/sim'
import { RunBot, STEP } from './bot'

const RUNS: FormId[][] = [['armored1', 'armored2', 'armored3'], ['amphibious1', 'amphibious2', 'amphibious3'], ['venomous1', 'venomous2', 'venomous3'], ['ember1', 'ember2', 'ember3'], ['winged1', 'winged2', 'winged3'],
  ['ember1', 'winged1', 'cinderwing', 'cinderwing3'], ['armored1', 'venomous1', 'thornshell', 'thornshell3']]
it.concurrent.each(RUNS.map(g => [g[g.length - 1], g] as const))('a fresh player grows into %s and wins', { timeout: 120_000 }, (last, goals) => {
  const s = new Sim(undefined, 3), bot = new RunBot(s, goals), log: string[] = []; let deaths = 0
  for (let t = 0; t < 3600 && !s.progress.victory; t += STEP) {
    s.step(STEP, bot.input())
    for (const e of s.drain()) { if (e.type === 'death') deaths++; if (e.type === 'evolve') log.push(`${FORMS[e.form].name} ${(t / 60).toFixed(1)}m`) }
  }
  console.log('RUN', log.join(', '), s.progress.victory ? `won ${(s.time / 60).toFixed(1)}m` : 'NO WIN', `deaths ${deaths}`, JSON.stringify(s.progress.diet), s.progress.elders.join(), s.progress.form, s.progress.health.toFixed(0), `at ${s.player.x.toFixed(0)},${s.player.z.toFixed(0)}`)
  expect(s.progress.purchased).toContain(last); expect(s.progress.victory).toBe(true); expect(s.progress.elders).toHaveLength(ELDERS.length)
})
