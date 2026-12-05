// 微基准：分类与决策的纯函数耗时，以及状态文件体积。结果写进 docs/BENCHMARK.md。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyze } from '../lib/features.js'
import { classify } from '../lib/classify.js'
import { decide } from '../lib/scheduler.js'
import { defaultState, saveState } from '../lib/store.js'
import { inferWorkflow } from '../lib/workflow.js'
import { insightsFor } from '../lib/insights.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const T = { offTo: 20, lowTo: 400, highTo: 1500 }

const samples = [
  '你好',
  '中间写一篇300字作文',
  '设计一套完整的工程架构，包含模块划分与依赖治理',
  '这段代码报错 TypeError，帮我定位',
  'x'.repeat(600),
  '总结一下：' + '内容'.repeat(800),
]

function time(fn, iterations) {
  const values = []
  for (let i = 0; i < iterations; i += 1) {
    const started = performance.now()
    fn(samples[i % samples.length])
    values.push(performance.now() - started)
  }
  values.sort((a, b) => a - b)
  const at = (p) => values[Math.min(values.length - 1, Math.floor(values.length * p))]
  return {
    p50: Number(at(0.5).toFixed(4)),
    p95: Number(at(0.95).toFixed(4)),
    p99: Number(at(0.99).toFixed(4)),
    max: Number(values[values.length - 1].toFixed(4)),
  }
}

const ITER = Number(process.argv[2]) || 5000

const measured = time((text) => {
  const features = analyze([{ content: [{ type: 'text', text }] }])
  const kind = classify(features, null, T)
  const flow = inferWorkflow(features, kind, 'D:\\proj')
  return decide({ features, task: { active: true, lastEffort: 'high', complexity: kind.complexity }, thresholds: T, min: 'off', max: 'max', policy: 'balanced' })
}, ITER)

const insights = time(() => insightsFor({ decisions: { off: 3, low: 5, high: 6, max: 1 }, explicit: 1, held: 0 }, 5), 2000)

// 状态体积：塞入 200 个会话 + 200 个能力记录
const state = defaultState()
for (let i = 0; i < 200; i += 1) {
  state.sessions['session-' + i] = { mode: i % 2 ? 'auto' : 'manual' }
  state.workspaces['D:\\w' + i] = { mode: 'auto', policy: 'balanced' }
  state.capabilities['model-' + i] = { supported: ['low', 'high'], rejected: { max: 'max unsupported' } }
  state.metrics.decisions.high += 1
}
const dir = fs.mkdtempSync(path.join(here, '..', '.bench-'))
saveState(dir, state)
const bytes = fs.statSync(path.join(dir, 'state.json')).size
fs.rmSync(dir, { recursive: true, force: true })

console.log(JSON.stringify({ iterations: ITER, decide: measured, insights, stateBytes200Sessions: bytes }, null, 2))
