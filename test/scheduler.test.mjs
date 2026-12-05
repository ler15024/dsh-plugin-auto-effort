// 纯函数决策测试：四段阶梯、任务信号、产出字数、失败升级、上下限、策略偏向。
import { decide, bandFor, clampEffort } from '../lib/scheduler.js'
import { analyze } from '../lib/features.js'
import { createChecker } from './helpers.mjs'

const c = createChecker()
const T = { offTo: 20, lowTo: 400, highTo: 1500 }

function run(text, options = {}) {
  const features = analyze([{ content: [{ type: 'text', text }] }])
  return decide({
    features,
    task: options.task || null,
    thresholds: options.thresholds || T,
    min: options.min || 'off',
    max: options.max || 'max',
    policy: options.policy || 'balanced',
  })
}

// 阶梯边界
c.check('19 字 → off', bandFor(19, T), 'off')
c.check('20 字 → low', bandFor(20, T), 'low')
c.check('400 字 → high', bandFor(400, T), 'high')
c.check('1500 字 → max', bandFor(1500, T), 'max')

// 任务信号
c.check('写作文短句 → high', run('写一篇300字作文').effort, 'high')
c.check('纯问候 → off', run('你好呀').effort, 'off')
c.check('翻译你好 → 不强行 high', run('翻译你好').effort, 'off')
c.check('重构长工程 → high', run('重构这个工程的模块依赖关系，保证测试通过').effort, 'high')

// 产出字数只是辅助
c.check('1000 字总结 → high 而非 max', run('写一篇1000字的活动总结').effort, 'high')
c.check('2000 字报告 → max', run('写一份2000字的报告').effort, 'max')

// 续作继承
c.check('续作继承 high', run('继续', { task: { active: true, lastEffort: 'high' } }).effort, 'high')
c.check('续作无上下文 → low', run('继续').effort, 'low')

// 连续失败升级
c.check('连续失败两次升档', run('继续', { task: { active: true, lastEffort: 'low', failureStreak: 2 } }).effort, 'high')

// 上下限
c.check('min=high 夹住 off', run('你好', { min: 'high' }).effort, 'high')
c.check('max=low 夹住 max', run('x'.repeat(2000), { max: 'low' }).effort, 'low')
c.check('clamp 不越界', clampEffort('max', 'low', 'high'), 'high')

// 策略偏向
c.check('经济策略降一档', run('x'.repeat(500), { policy: 'economy' }).effort, 'low')
c.check('质量策略升一档', run('x'.repeat(500), { policy: 'quality' }).effort, 'max')

// 附件
const withFiles = analyze([{ content: [
  { type: 'text', text: '看看这些' },
  { type: 'image' }, { type: 'image' }, { type: 'file' },
] }])
c.check('三个附件计一档', withFiles.attachments.count, 3)

process.exit(c.done() ? 0 : 1)
