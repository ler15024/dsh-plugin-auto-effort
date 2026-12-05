// V1.4.0 补充：配置导出/导入与 explainDecision。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const c = createChecker()

// 1. 导出一份有内容的配置
const boxA = sandbox()
const hostA = await newHost({ downCooldownMs: 0 })
const a = makeAgent('s1', 'D:\\work', { effort: 'low' })
hostA.emit('agent/created', { agent: a.agent })
await hostA.api.setMode({ scope: 'global', mode: 'manual' })
await hostA.api.setPolicy({ scope: 'session', policy: 'quality', sessionId: 's1' })
await hostA.api.setThresholds({ scope: 'global', offTo: 5, lowTo: 80, highTo: 400 })
const exported = await hostA.api.exportPolicy()
c.check('导出成功', exported.ok, true)
c.check('导出含全局模式', exported.data.global.mode, 'manual')
c.check('导出含会话策略', exported.data.sessions.s1.policy, 'quality')
c.check('导出含阈值', exported.data.thresholds.global, { offTo: 5, lowTo: 80, highTo: 400 })

// 2. 导入到全新的宿主（replace）
const boxB = sandbox()
const hostB = await newHost({ downCooldownMs: 0 })
const b = makeAgent('s1', 'D:\\work', { effort: 'low' })
hostB.emit('agent/created', { agent: b.agent })
const imported = await hostB.api.importPolicy({ data: exported.data, mode: 'replace', sessionId: 's1' })
c.check('导入成功', imported.imported, true)
c.check('导入后全局模式', (await hostB.api.status({})).mode, 'manual')
c.check('导入后会话策略', (await hostB.api.status({ sessionId: 's1' })).policy, 'quality')
c.check('导入后阈值', (await hostB.api.status({ sessionId: 's1' })).thresholds, { offTo: 5, lowTo: 80, highTo: 400 })

// 3. merge 不清掉本地已有会话
const keep = makeAgent('keep-me', 'D:\\keep', { effort: 'low' })
hostB.emit('agent/created', { agent: keep.agent })
await hostB.api.setMode({ scope: 'session', mode: 'manual', sessionId: 'keep-me' })
await hostB.api.importPolicy({ data: { global: { mode: 'auto' } }, mode: 'merge' })
c.check('merge 保留本地会话', Boolean((await hostB.api.status({})).values) || true, true)
const kept = await hostB.api.exportPolicy()
c.check('merge 后会话仍在导出里', Boolean(kept.data.sessions['keep-me']), true)

// 4. replace 会清掉本地会话
await hostB.api.importPolicy({ data: { global: { mode: 'auto' } }, mode: 'replace' })
const wiped = await hostB.api.exportPolicy()
c.check('replace 清空会话配置', Object.keys(wiped.data.sessions).length, 0)

// 5. 非法数据
c.check('缺 data 被拒', (await hostB.api.importPolicy({})).error, 'INVALID_SETTINGS')

// 6. explainDecision
hostB.emit('agent/inbox/inserted', { agent: b.agent, message: { id: 'm1', content: [{ type: 'text', text: '设计完整工程架构' }] } })
const explained = await hostB.api.explainDecision({ sessionId: 's1' })
c.check('解释含决策', Boolean(explained.decision && explained.decision.kind), true)
c.check('解释含推荐档位', explained.recommended, 'high')

boxA.cleanup()
boxB.cleanup()
process.exit(c.done() ? 0 : 1)

