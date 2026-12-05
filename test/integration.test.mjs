// V1.9.0：多回合工程链路的整体行为，而不是单独函数。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({ downCooldownMs: 0 })
const a = makeAgent('s1', 'D:\\eng', { effort: 'low' })
host.emit('agent/created', { agent: a.agent })

const send = (id, text) => host.emit('agent/inbox/inserted', { agent: a.agent, message: { id, content: [{ type: 'text', text }] } })

// 1. 复杂工程：直接 high
send('m1', '设计一套完整的工程系统，包含模块划分、依赖治理与回滚方案')
c.check('工程立项 → high', a.effort, 'high')

// 2. 短续作：继承，不降档
send('m2', '开始')
c.check('「开始」继承 high', a.effort, 'high')
send('m3', '继续')
c.check('「继续」继承 high', a.effort, 'high')

// 3. 机械执行：允许降档
send('m4', '运行 npm test 并输出结果')
c.check('运行测试降到 off', a.effort, 'off')

// 4. 连续失败后修复：按重活动词回到 high
await host.api.recordOutcome({ sessionId: 's1', ok: false, reason: '测试失败' })
await host.api.recordOutcome({ sessionId: 's1', ok: false, reason: '仍然失败' })
send('m5', '修复这个缺陷')
c.check('失败后修复：重活动词 + 失败升档 → max', a.effort, 'max')

// 5. 成功后回到轻任务
await host.api.recordOutcome({ sessionId: 's1', ok: true })
send('m6', '你好')
c.check('闲聊回到 off', a.effort, 'off')

// 6. 任务结束后不继承
await host.api.recordOutcome({ sessionId: 's1', ok: true, finished: true })
send('m7', '继续')
c.check('任务结束后续作保守 low', a.effort, 'low')

// 7. 整条链路的指标有记录
const metrics = (await host.api.metrics()).metrics
c.check('决策计数非零', metrics.decisions.high >= 2, true)
c.check('按类型有分布', Object.keys(metrics.byType).length >= 2, true)
c.check('按工作流有分布', metrics.byWorkflow.SOFTWARE >= 1, true)

box.cleanup()
process.exit(c.done() ? 0 : 1)

