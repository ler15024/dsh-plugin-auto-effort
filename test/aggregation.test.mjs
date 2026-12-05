// AE-003：同一回合多条待处理消息必须聚合评估，不能只看最后一条。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({})

const a = makeAgent('s1', 'D:\\proj', { effort: 'off' })
host.emit('agent/created', { agent: a.agent })

// 两条待处理：一条普通，一条复杂工程要求
const shortMsg = { id: 'm1', content: [{ type: 'text', text: '你好' }] }
const longMsg = {
  id: 'm2',
  content: [{ type: 'text', text: '另外请设计完整的模块依赖重构方案，并给出回滚与验收标准。'.repeat(4) }],
}
a.agent.inbox.nextTurn = [shortMsg, longMsg]
host.emit('agent/inbox/inserted', { agent: a.agent, message: longMsg })

const status = await host.api.status({ sessionId: 's1' })
c.check('决策记录了聚合条数', status.decision.messages, 2)
c.check('聚合后的字符数大于单条', status.decision.chars > longMsg.content[0].text.length, true)
c.check('复杂内容使档位升到 high', a.effort, 'high')

// 重复入队的同一条消息不应被算两次
a.agent.inbox.nextTurn = [longMsg, longMsg]
host.emit('agent/inbox/inserted', { agent: a.agent, message: longMsg })
c.check('重复消息去重后只算一条', (await host.api.status({ sessionId: 's1' })).decision.messages, 1)

box.cleanup()
process.exit(c.done() ? 0 : 1)
