// AE-002：会话隔离。指定 sessionId 时不得回落 lastAgent，也不得写坏别的会话。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({})

const a = makeAgent('session-a', 'D:\\workspace-a')
const b = makeAgent('session-b', 'D:\\workspace-b')
host.emit('agent/created', { agent: a.agent })
host.emit('agent/created', { agent: b.agent })

// 1. 指定会话写入只影响该会话
const setA = await host.api.setMode({ scope: 'session', mode: 'manual', sessionId: 'session-a' })
c.check('会话 A 写入成功', setA.ok, true)
c.check('会话 A 生效', (await host.api.status({ sessionId: 'session-a' })).mode, 'manual')
c.check('会话 B 不受影响', (await host.api.status({ sessionId: 'session-b' })).mode, 'auto')
c.check('全局不受影响', (await host.api.status({})).mode, 'auto')

// 2. 不存在的会话：结构化错误，且不写入任何地方
const missing = await host.api.setMode({ scope: 'session', mode: 'manual', sessionId: 'nope' })
c.check('未知会话返回 SESSION_NOT_FOUND', missing.error, 'SESSION_NOT_FOUND')
c.check('未知会话 status 也是错误', (await host.api.status({ sessionId: 'nope' })).error, 'SESSION_NOT_FOUND')
c.check('未知会话没有污染会话 A', (await host.api.status({ sessionId: 'session-a' })).mode, 'manual')

// 3. 无 sessionId 的会话级写入必须失败，不能悄悄写全局
const noId = await host.api.setMode({ scope: 'session', mode: 'manual' })
c.check('缺 sessionId 返回 SESSION_NOT_FOUND', noId.error, 'SESSION_NOT_FOUND')
c.check('全局仍为 auto', (await host.api.status({})).mode, 'auto')

// 4. 工作区写入只影响该工作区
const wsA = await host.api.setMode({ scope: 'workspace', mode: 'manual', sessionId: 'session-a' })
c.check('会话 A 工作区写入成功', wsA.ok, true)
c.check('会话 B 仍走全局 auto', (await host.api.status({ sessionId: 'session-b' })).mode, 'auto')

// 5. 销毁后不能再引用
host.emit('agent/disposed', { agent: a.agent })
const disposed = await host.api.status({ sessionId: 'session-a' })
c.check('销毁后返回 SESSION_NOT_FOUND', disposed.error, 'SESSION_NOT_FOUND')
const disposedWrite = await host.api.setMode({ scope: 'session', mode: 'auto', sessionId: 'session-a' })
c.check('销毁后写入被拒', disposedWrite.error, 'SESSION_NOT_FOUND')

// 6. 无效枚举
c.check('非法 mode 被拒', (await host.api.setMode({ scope: 'global', mode: 'fast' })).error, 'INVALID_MODE')
c.check('非法 scope 被拒', (await host.api.setMode({ scope: 'universe', mode: 'auto' })).error, 'INVALID_SCOPE')

box.cleanup()
process.exit(c.done() ? 0 : 1)
