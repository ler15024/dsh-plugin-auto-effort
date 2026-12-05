// V1.3.1 回归：调度只发生在 inbox 插入；turn/start 只观测，不得触发 select。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({ downCooldownMs: 0 })
const a = makeAgent('s1', 'D:\\p', { effort: 'low' })
host.emit('agent/created', { agent: a.agent })

// 1. turn/start 不应产生任何档位变更
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: '你好' }] } })
const callsAfterInbox = a.calls.length
c.check('inbox 触发一次决策', callsAfterInbox >= 1, true)

host.handlers['session/event']({ id: 's1' }, { type: 'turn/start', data: { turn: 1 } })
c.check('turn/start 不调用 select', a.calls.length, callsAfterInbox)

// 2. turn/start 只记录观测日志
const log = await import('node:fs').then((fs) => fs.readFileSync(process.env.DSH_AUTO_EFFORT_LOG, 'utf8'))
c.check('日志里出现 effective 观测行', /turn 1 effective/.test(log), true)

// 3. 其他事件类型完全忽略
host.handlers['session/event']({ id: 's1' }, { type: 'message/assistant' })
c.check('未知事件不触发选择', a.calls.length, callsAfterInbox)


// 4. 未登记会话的 turn/start 只记诊断，不崩、不写状态
host.handlers['session/event']({ id: 'ghost' }, { type: 'turn/start', data: { turn: 9 } })
const log2 = await import('node:fs').then((fs) => fs.readFileSync(process.env.DSH_AUTO_EFFORT_LOG, 'utf8'))
c.check('未登记会话记录诊断', /observer skipped: session ghost/.test(log2), true)
box.cleanup()
process.exit(c.done() ? 0 : 1)

