// AE-001：续作指令继承任务上下文，不因字数短而降档；无上下文时保守回退。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({ downCooldownMs: 0 }) // 关掉降档冷却，专注测继承语义

const a = makeAgent('s1', 'D:\\proj', { effort: 'low' })
host.emit('agent/created', { agent: a.agent })

// 1. 先造出一个复杂任务：长文本 + 任务动词
const long = '请设计一套完整的工程重构系统，包含模块拆分、依赖治理、回滚方案与验收标准。'.repeat(6)
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: long }] } })
c.check('复杂任务升到 high', a.effort, 'high')

// 2. 短续作继承上次档位
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm2', content: [{ type: 'text', text: '继续' }] } })
c.check('「继续」不因 2 字降档', a.effort, 'high')

host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm3', content: [{ type: 'text', text: '修复' }] } })
c.check('「修复」保持继承', a.effort, 'high')

// 3. 没有任务上下文的会话：续作保守取 low，不虚构复杂任务
const b = makeAgent('s2', 'D:\\other', { effort: 'off' })
host.emit('agent/created', { agent: b.agent })
host.emit('agent/inbox/inserted', { agent: b.agent, message: { id: 'n1', content: [{ type: 'text', text: '继续' }] } })
c.check('无上下文续作取 low', b.effort, 'low')

// 4. 新话题（长句、非续作）按内容重新评估，不永久继承
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm4', content: [{ type: 'text', text: '今天天气怎么样' }] } })
c.check('新话题不再继承工程档位', a.effort, 'off')

box.cleanup()
process.exit(c.done() ? 0 : 1)

