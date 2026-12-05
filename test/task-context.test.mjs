// V1.2.1：任务上下文的落库、阶段推断、失败计数驱动的续作升档。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({ downCooldownMs: 0 }) // 冷却另测，这里只看任务上下文

const a = makeAgent('s1', 'D:\\proj', { effort: 'low' })
host.emit('agent/created', { agent: a.agent })

// 1. 架构任务：记录类型、复杂度、阶段
host.emit('agent/inbox/inserted', {
  agent: a.agent,
  message: { id: 'm1', content: [{ type: 'text', text: '设计一套完整的工程架构，包含模块划分与依赖治理方案' }] },
})
const afterArch = await host.api.status({ sessionId: 's1' })
c.check('任务类型落库', afterArch.task.type, 'SYSTEM_ARCHITECTURE')
c.check('任务复杂度落库', afterArch.task.complexity >= 0.75, true)
c.check('阶段推断为架构', afterArch.task.phase, 'architecture')
c.check('任务标记为活跃', afterArch.task.active, true)
c.check('实际档位为 high', a.effort, 'high')

// 2. recordOutcome 失败两次 → 连续失败计数
await host.api.recordOutcome({ sessionId: 's1', ok: false, reason: '测试失败' })
await host.api.recordOutcome({ sessionId: 's1', ok: false, reason: '仍然失败' })
const afterFail = await host.api.status({ sessionId: 's1' })
c.check('连续失败计数为 2', afterFail.task.failureStreak, 2)
c.check('成功计数清零', afterFail.task.successStreak, 0)

// 3. 续作继承并因失败升一档
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm2', content: [{ type: 'text', text: '继续' }] } })
c.check('失败两次后续作升到 max', a.effort, 'max')

// 4. 成功后计数回落
await host.api.recordOutcome({ sessionId: 's1', ok: true })
const afterOk = await host.api.status({ sessionId: 's1' })
c.check('成功后失败计数清零', afterOk.task.failureStreak, 0)
c.check('成功计数为 1', afterOk.task.successStreak, 1)

// 5. 任务结束后不再继承
await host.api.recordOutcome({ sessionId: 's1', ok: true, finished: true })
const afterFinish = await host.api.status({ sessionId: 's1' })
c.check('任务结束标记', afterFinish.task.active, false)
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm3', content: [{ type: 'text', text: '继续' }] } })
c.check('任务结束后续作回到保守 low', a.effort, 'low')

// 6. 新话题重写任务类型
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm4', content: [{ type: 'text', text: '今天天气怎么样' }] } })
const afterTopic = await host.api.status({ sessionId: 's1' })
c.check('新话题改写任务类型', afterTopic.task.type, 'QUICK_QA')

box.cleanup()
process.exit(c.done() ? 0 : 1)

