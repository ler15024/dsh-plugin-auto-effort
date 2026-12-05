// 模糊测试：随机输入不能让决策函数崩溃，返回的档位必须始终合法。
import { analyze } from '../lib/features.js'
import { classify } from '../lib/classify.js'
import { decide } from '../lib/scheduler.js'
import { inferWorkflow } from '../lib/workflow.js'
import { EFFORTS } from '../lib/store.js'
import { insightsFor } from '../lib/insights.js'
import { createChecker } from './helpers.mjs'

const c = createChecker()

// 固定种子的伪随机，保证可复现
let seed = 20261205
function random() {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}

const alphabet = [
  ...'的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动',
  ...'继续修复开始下一步重试完善优化重构实现设计分析总结翻译写代码函数接口脚本打包运行测试',
  ...'0123456789 .,:;!?()[]{}<>/\\|@#$%^&*+=~`\'"',
  '\n', '\t', '😀', '🎯', '中', 'A', 'Z',
]

function randomText() {
  const mode = random()
  if (mode < 0.05) return ''
  if (mode < 0.1) return 'x'.repeat(Math.floor(random() * 4000))
  if (mode < 0.15) return '继续'
  const length = Math.floor(random() * 400)
  let out = ''
  for (let i = 0; i < length; i += 1) out += alphabet[Math.floor(random() * alphabet.length)]
  return out
}

const T = { offTo: 20, lowTo: 400, highTo: 1500 }
let crashes = 0
let invalid = 0

for (let i = 0; i < 500; i += 1) {
  const text = randomText()
  const policy = ['economy', 'balanced', 'quality'][Math.floor(random() * 3)]
  const min = EFFORTS[Math.floor(random() * 4)]
  const max = EFFORTS[Math.floor(random() * 4)]
  const task = random() < 0.5
    ? { active: true, lastEffort: EFFORTS[Math.floor(random() * 4)], complexity: random(), failureStreak: Math.floor(random() * 4), successStreak: Math.floor(random() * 4), phase: 'execution' }
    : null
  try {
    const features = analyze([{ content: [{ type: 'text', text }] }, { content: [{ type: 'image' }] }])
    const kind = classify(features, task, T)
    inferWorkflow(features, kind, random() < 0.5 ? 'D:\\CAD\\x' : 'D:\\src')
    const result = decide({ features, task, thresholds: T, min, max, policy })
    if (!EFFORTS.includes(result.effort)) invalid += 1
    const lo = Math.min(EFFORTS.indexOf(min), EFFORTS.indexOf(max))
    const hi = Math.max(EFFORTS.indexOf(min), EFFORTS.indexOf(max))
    const idx = EFFORTS.indexOf(result.effort)
    if (idx < lo || idx > hi) invalid += 1
  } catch (error) {
    crashes += 1
    if (crashes <= 3) console.log('  崩溃样例：', JSON.stringify(text.slice(0, 40)), String(error.message))
  }
}

c.check('500 次随机输入没有崩溃', crashes, 0)
c.check('返回档位始终在 min..max 之间', invalid, 0)

// 洞察函数对极端计数不崩
const extreme = insightsFor({ decisions: { off: 1e9, low: 0, high: 0, max: 0 }, explicit: 0, held: 0 }, 10)
c.check('极端计数也能给出结论', Array.isArray(extreme) && extreme.length > 0, true)
const zero = insightsFor(null, 10)
c.check('空指标不崩', Array.isArray(zero), true)

process.exit(c.done() ? 0 : 1)
