// V1.3.0：迟滞。降档要等冷却，升档立即生效，显式指令不受限。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const c = createChecker()

function archMessage(id) {
  return { id, content: [{ type: 'text', text: '设计一套完整的工程架构，包含模块划分与依赖治理' }] }
}

// 1. 默认配置：高 → 低被冷却挡住
{
  const box = sandbox()
  const host = await newHost({})
  const a = makeAgent('s1', 'D:\\p', { effort: 'off' })
  host.emit('agent/created', { agent: a.agent })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: archMessage('m1') })
  c.check('架构任务升到 high', a.effort, 'high')
  const view = await host.api.status({ sessionId: 's1' })
  c.check('status 暴露推荐档位', view.recommended, 'high')
  c.check('status 暴露实际档位', view.applied, 'high')
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm2', content: [{ type: 'text', text: '你好' }] } })
  c.check('90 秒内不降档', a.effort, 'high')
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm3', content: [{ type: 'text', text: '这次不要思考' }] } })
  c.check('显式指令无视冷却', a.effort, 'off')
  box.cleanup()
}

// 2. 关闭冷却：允许立即降档
{
  const box = sandbox()
  const host = await newHost({ downCooldownMs: 0 })
  const a = makeAgent('s1', 'D:\\p', { effort: 'off' })
  host.emit('agent/created', { agent: a.agent })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: archMessage('m1') })
  c.check('先升到 high', a.effort, 'high')
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm2', content: [{ type: 'text', text: '你好' }] } })
  c.check('冷却为 0 时可以降档', a.effort, 'off')
  box.cleanup()
}

// 3. 升档不被延迟：off → 架构任务立刻 high
{
  const box = sandbox()
  const host = await newHost({})
  const a = makeAgent('s1', 'D:\\p', { effort: 'off' })
  host.emit('agent/created', { agent: a.agent })
  host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: '你好' }] } })
  c.check('问候保持 off', a.effort, 'off')
  host.emit('agent/inbox/inserted', { agent: a.agent, message: archMessage('m2') })
  c.check('升档立即生效', a.effort, 'high')
  box.cleanup()
}

process.exit(c.done() ? 0 : 1)

