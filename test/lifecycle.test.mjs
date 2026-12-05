// V1.9.0：生命周期与竞态。销毁后不得写入，旧异步结果不得覆盖新决策。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({ downCooldownMs: 0 })

// 1. 异步 select 过程中销毁 Agent：结果被丢弃，不报错
{
  const a = makeAgent('s1', 'D:\\p', { effort: 'low', async: true })
  host.emit('agent/created', { agent: a.agent })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: '设计完整工程架构' }] } })
  host.emit('agent/disposed', { agent: a.agent })
  await new Promise((resolve) => setTimeout(resolve, 20))
  const status = await host.api.status({ sessionId: 's1' })
  c.check('销毁后会话不可见', status.error, 'SESSION_NOT_FOUND')
}

// 2. 快速两条消息：后一条决策生效，前一条的异步结果不得覆盖
{
  const b = makeAgent('s2', 'D:\\q', { effort: 'off', async: true })
  host.emit('agent/created', { agent: b.agent })
  host.emit('agent/inbox/inserted', { agent: b.agent, message: { id: 'n1', content: [{ type: 'text', text: '设计完整工程架构' }] } })
  host.emit('agent/inbox/inserted', { agent: b.agent, message: { id: 'n2', content: [{ type: 'text', text: '你好' }] } })
  await new Promise((resolve) => setTimeout(resolve, 30))
  c.check('最终档位来自最后一条决策', b.effort, 'off')
}

// 3. 重复的同一决策不重复下发
{
  const d = makeAgent('s3', 'D:\\z', { effort: 'low' })
  host.emit('agent/created', { agent: d.agent })
  const message = { id: 'p1', content: [{ type: 'text', text: '设计完整工程架构' }] }
  host.emit('agent/inbox/inserted', { agent: d.agent, message })
  const first = d.calls.length
  host.emit('agent/inbox/inserted', { agent: d.agent, message })
  c.check('相同决策不重复调用 select', d.calls.length, first)
}

box.cleanup()
process.exit(c.done() ? 0 : 1)
