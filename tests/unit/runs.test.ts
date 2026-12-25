import { expect, it } from 'vitest'
import { FORMS, type Diet, type FormId } from '../../src/data/forms'
import { Sim } from '../../src/sim/sim'
import { RunBot, STEP } from './bot'

it.each([['beetle', 'armored1', 'armored2'], ['frog', 'amphibious1', 'amphibious2'], ['spider', 'venomous1', 'venomous2']] as [Diet, FormId, FormId][])('a fresh player eating %ss reaches Stage II and wins', { timeout: 60_000 }, (diet, one, two) => {
  const s = new Sim(undefined, 3), bot = new RunBot(s, diet, one, two), log: string[] = []; let deaths = 0
  for (let t = 0; t < 2400 && !s.progress.victory; t += STEP) {
    s.step(STEP, bot.input())
    for (const e of s.drain()) { if (e.type === 'death') deaths++; if (e.type === 'evolve') log.push(`${FORMS[e.form].name} ${(t / 60).toFixed(1)}m`) }
  }
  console.log(diet, log.join(', '), s.progress.victory ? `won ${(s.time / 60).toFixed(1)}m` : 'NO WIN', `deaths ${deaths}`, JSON.stringify(s.progress.diet), s.progress.form, s.progress.health.toFixed(0))
  expect(s.progress.purchased).toContain(two); expect(s.progress.victory).toBe(true); expect(s.progress.elders).toHaveLength(3)
})
