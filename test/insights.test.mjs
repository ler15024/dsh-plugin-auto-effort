// V1.6.0：基于真实计数的启发式洞察。
import { insightsFor } from '../lib/insights.js'
import { createChecker } from './helpers.mjs'

const c = createChecker()

const empty = insightsFor({ decisions: { off: 0, low: 0, high: 0, max: 0 }, explicit: 0, held: 0 })
c.check('样本不足先不下结论', empty[0].id, 'insufficient')

const heavy = insightsFor({ decisions: { off: 1, low: 2, high: 15, max: 5 }, explicit: 0, held: 0 })
c.check('高/最高占比告警', heavy.some((i) => i.id === 'heavy-rate'), true)
c.check('告警带数字证据', heavy.find((i) => i.id === 'heavy-rate').evidence.heavy, 20)

const light = insightsFor({ decisions: { off: 30, low: 20, high: 1, max: 0 }, explicit: 0, held: 0 })
c.check('低档为主给提示', light.some((i) => i.id === 'light-rate'), true)

const held = insightsFor({ decisions: { off: 5, low: 5, high: 5, max: 5 }, explicit: 0, held: 10 })
c.check('迟滞频繁给提示', held.some((i) => i.id === 'held-rate'), true)

const explicit = insightsFor({ decisions: { off: 10, low: 5, high: 5, max: 0 }, explicit: 10, held: 0 })
c.check('显式过多给提示', explicit.some((i) => i.id === 'explicit-rate'), true)

const healthy = insightsFor({ decisions: { off: 5, low: 10, high: 5, max: 0 }, explicit: 0, held: 0 })
c.check('正常分布报健康', healthy[0].id, 'healthy')
c.check('每条都有 level', healthy.every((i) => i.level === 'info' || i.level === 'warn'), true)

process.exit(c.done() ? 0 : 1)
