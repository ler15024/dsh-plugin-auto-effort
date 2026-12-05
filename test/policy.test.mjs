// V1.4.0：策略三级继承与对调度的影响。
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const box = sandbox()
const c = createChecker()
const host = await newHost({})

const a = makeAgent('s1', 'D:\\work-a', { effort: 'low' })
const b = makeAgent('s2', 'D:\\work-b', { effort: 'low' })
const c3 = makeAgent('s3', 'D:\\work-a', { effort: 'low' })
host.emit('agent/created', { agent: a.agent })
host.emit('agent/created', { agent: b.agent })
host.emit('agent/created', { agent: c3.agent })

// 1. 默认均衡
const base = await host.api.status({ sessionId: 's1' })
c.check('默认策略 balanced', base.policy, 'balanced')
c.check('来源是全局', base.policySource, 'global')
c.check('三层原值都是空', base.policyValues, { global: null, workspace: null, session: null })

// 2. 工作区写质量
const ws = await host.api.setPolicy({ scope: 'workspace', policy: 'quality', sessionId: 's1' })
c.check('工作区策略写入成功', ws.ok, true)
c.check('同工作区另一会话跟随', (await host.api.status({ sessionId: 's3' })).policy, 'quality')
c.check('别的会话不受影响', (await host.api.status({ sessionId: 's2' })).policySource, 'global')
c.check('策略来源为工作区', (await host.api.status({ sessionId: 's1' })).policySource, 'workspace')

// 3. 会话覆盖为经济
await host.api.setPolicy({ scope: 'session', policy: 'economy', sessionId: 's1' })
c.check('会话覆盖优先', (await host.api.status({ sessionId: 's1' })).policy, 'economy')
c.check('同工作区另一会话仍是质量', (await host.api.status({ sessionId: 's3' })).policy, 'quality')

// 4. 策略影响评估结果（同样 500 字）
const text = 'x'.repeat(500)
const eco = await host.api.evaluate({ sessionId: 's1', text })
const qua = await host.api.evaluate({ sessionId: 's2', text })
c.check('经济策略下 500 字只到 low', eco.effort, 'low')
c.check('质量策略下 500 字到 high 以上', qua.effort === 'high' || qua.effort === 'max', true)

// 5. 非法输入
c.check('非法策略被拒', (await host.api.setPolicy({ scope: 'global', policy: 'fast' })).error, 'INVALID_POLICY')
c.check('会话缺 id 被拒', (await host.api.setPolicy({ scope: 'session', policy: 'quality' })).error, 'SESSION_NOT_FOUND')
c.check('非法作用域被拒', (await host.api.setPolicy({ scope: 'universe', policy: 'quality' })).error, 'INVALID_SCOPE')

box.cleanup()
process.exit(c.done() ? 0 : 1)

