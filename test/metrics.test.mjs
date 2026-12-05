// V1.5.0：调度指标计数与持久化。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()

function arch(id) {
  return { id, content: [{ type: 'text', text: '设计一套完整的工程架构与模块划分' }] }
}

// 1. 计数：off / high / 显式
{
  const host = await newHost({ downCooldownMs: 0 })
  const a = makeAgent('s1', 'D:\\p', { effort: 'low' })
  host.emit('agent/created', { agent: a.agent })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: '你好' }] } })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: arch('m2') })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm3', content: [{ type: 'text', text: '这次不要思考' }] } })
  const m = (await host.api.metrics()).metrics
  c.check('high 计数为 1', m.decisions.high, 1)
  c.check('off 计数为 1', m.decisions.off, 1)
  c.check('显式指定计数为 1', m.explicit, 1)
  c.check('按类型统计存在架构', m.byType.SYSTEM_ARCHITECTURE >= 1, true)
  c.check('status 也带指标', (await host.api.status({ sessionId: 's1' })).metrics.decisions.high, 1)

  // 2. 重新挂载后指标仍在
  const again = await newHost({ downCooldownMs: 0 })
  c.check('重启后指标保留', (await again.api.metrics()).metrics.decisions.high, 1)
}

// 3. 迟滞计数
{
  const host = await newHost({})
  const a = makeAgent('s2', 'D:\\q', { effort: 'off' })
  host.emit('agent/created', { agent: a.agent })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: arch('n1') })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'n2', content: [{ type: 'text', text: '你好' }] } })
  const m = (await host.api.metrics()).metrics
  c.check('被迟滞挡下的次数为 1', m.held, 1)
}

box.cleanup()
process.exit(c.done() ? 0 : 1)
