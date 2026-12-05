// V1.6.0：工作流识别（路径与文本线索）。
import { inferWorkflow } from '../lib/workflow.js'
import { classify } from '../lib/classify.js'
import { analyze } from '../lib/features.js'
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const c = createChecker()

function flow(text, cwd) {
  const features = analyze([{ content: [{ type: 'text', text }] }])
  return inferWorkflow(features, classify(features, null), cwd)
}

c.check('架构任务 → SOFTWARE', flow('设计工程架构').workflow, 'SOFTWARE')
c.check('写作任务 → DOCUMENT', flow('写一份项目报告').workflow, 'DOCUMENT')
c.check('问候 → CHAT', flow('你好').workflow, 'CHAT')
c.check('数学分析 → RESEARCH', flow('证明这个命题').workflow, 'RESEARCH')
c.check('CAD 文本线索', flow('画一张装配图纸').workflow, 'CAD')
c.check('CAD 路径线索', flow('实现一个函数', 'D:\\CAD\\proj').workflow, 'CAD')
c.check('数据线索', flow('清洗这个 excel 表格').workflow, 'DATA')

// 会话语境里也记录
const box = sandbox()
const host = await newHost({ downCooldownMs: 0 })
const a = makeAgent('s1', 'D:\\App\\src')
host.emit('agent/created', { agent: a.agent })
host.emit('agent/inbox/inserted', { agent: a.agent, message: { id: 'm1', content: [{ type: 'text', text: '重构这个模块的依赖' }] } })
const status = await host.api.status({ sessionId: 's1' })
c.check('决策记录工作流', status.decision.workflow, 'SOFTWARE')
c.check('任务记录工作流', status.task.workflow, 'SOFTWARE')
c.check('指标按工作流分桶', status.metrics.byWorkflow.SOFTWARE >= 1, true)
box.cleanup()

process.exit(c.done() ? 0 : 1)
