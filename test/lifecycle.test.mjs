// V1.9.0：生命周期与竞态。销毁后不得写入，旧异步结果不得覆盖新决策。
import { fileURLToPath } from 'node:url'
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


// 4. 没有 agent/created 的会话（启动后恢复）也要能调度
{
  const e = makeAgent('s4', 'D:\\restored', { effort: 'low' })
  // 注意：不 emit agent/created
  host.emit('agent/inbox/inserted', { agent: e.agent, message: { id: 'q1', content: [{ type: 'text', text: '设计完整工程架构' }] } })
  const fs = await import('node:fs')
  const log = fs.readFileSync(process.env.DSH_AUTO_EFFORT_LOG, 'utf8')
  c.check('补登记日志出现', log.includes('register on inbox: s4'), true)
  c.check('未注册的会话也能下发档位', e.effort, 'high')
}

// 5. 启动日志版本与 package.json 一致
{
  const fs = await import('node:fs')
  const path = await import('node:path')
  const log = fs.readFileSync(process.env.DSH_AUTO_EFFORT_LOG, 'utf8')
  const pkg = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8').replace(/^\uFEFF/, ''))
  c.check('boot 行版本正确', log.includes('boot v' + pkg.version), true)
}
box.cleanup()
process.exit(c.done() ? 0 : 1)


