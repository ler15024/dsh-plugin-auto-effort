// V1.3.0：用户显式指定档位，优先于分类与阈值，但仍受上下限保护。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({})

const a = makeAgent('s1', 'D:\\p', { effort: 'low' })
host.emit('agent/created', { agent: a.agent })

// 1. 显式最高：2 个字也直接到 max
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: '本次使用最高推理' }] } })
c.check('显式最高 → max', a.effort, 'max')
c.check('决策原因是 explicit', (await host.api.status({ sessionId: 's1' })).decision.reason, 'explicit')

// 2. 显式关闭思考：长文本也要压到 off
const longText = '这是一段很长的说明文字。'.repeat(80)
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm2', content: [{ type: 'text', text: longText + '这次不要思考' }] } })
c.check('显式不思考 → off', a.effort, 'off')

// 3. 正文里的 max 不算指令
const b = makeAgent('s2', 'D:\\q', { effort: 'low' })
host.emit('agent/created', { agent: b.agent })
b.agent.model.current = () => ({ provider: 't', model: 'm', reasoningEffort: 'off' })
host.emit('agent/inbox/inserted', { agent: b.agent, message: { id: 'n1', content: [{ type: 'text', text: '这段代码里 max 值是多少' }] } })
const plain = await host.api.status({ sessionId: 's2' })
c.check('普通提及不触发覆盖', plain.decision.reason !== 'explicit', true)
c.check('仍按分类处理（代码类）', plain.decision.kind.type, 'CODE_GENERATION')

// 4. 显式指令也要服从上下限
const limited = await newHost({ min: 'high', max: 'max' })
const d = makeAgent('s3', 'D:\\r', { effort: 'max' })
limited.emit('agent/created', { agent: d.agent })
limited.emit('agent/inbox/inserted', { agent: d.agent, message: { id: 'p1', content: [{ type: 'text', text: '这次不要思考' }] } })
c.check('min=high 时显式 off 被夹回 high', d.effort, 'high')

box.cleanup()
process.exit(c.done() ? 0 : 1)
