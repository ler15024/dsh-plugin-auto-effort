// V1.7.0：能力学习——被拒绝的档位记下来，下次直接跳过。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({ max: 'max' })

const a = makeAgent('s1', 'D:\\p', { effort: 'low', reject: ['max'] })
host.emit('agent/created', { agent: a.agent })

// 1. 想要 max，被拒后回退 high
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: '本次使用最高推理' }] } })
c.check('max 被拒后落到 high', a.effort, 'high')
const afterOne = await host.api.status({ sessionId: 's1' })
c.check('记录 max 不支持', Boolean(afterOne.modelCapability.rejected.max), true)
c.check('记录 high 支持', afterOne.modelCapability.supported.includes('high'), true)

// 2. 下一次直接跳过 max，不再重复尝试
a.calls.length = 0
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm2', content: [{ type: 'text', text: 'x'.repeat(2000) }] } })
c.check('第二次不再尝试 max', a.calls.includes('max'), false)
c.check('第二次最终仍是 high', a.effort, 'high')

// 3. 能力表持久化
const reloaded = await newHost({ max: 'max' })
const r1 = makeAgent('s1', 'D:\\p', { effort: 'low' })
reloaded.emit('agent/created', { agent: r1.agent })
const again = await reloaded.api.status({ sessionId: 's1' })
c.check('重启后仍记得 max 不支持', Boolean(again.modelCapability && again.modelCapability.rejected && again.modelCapability.rejected.max), true)

box.cleanup()
process.exit(c.done() ? 0 : 1)


