// V1.2.0：任务分类与复杂度评分。
import { classify, floorFor, capFor } from '../lib/classify.js'
import { analyze } from '../lib/features.js'
import { decide } from '../lib/scheduler.js'
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const c = createChecker()
const T = { offTo: 20, lowTo: 400, highTo: 1500 }

function kindOf(text, task) {
  return classify(analyze([{ content: [{ type: 'text', text }] }]), task, T)
}

function run(text, options = {}) {
  return decide({
    features: analyze([{ content: [{ type: 'text', text }] }]),
    task: options.task || null,
    thresholds: T,
    min: 'off',
    max: 'max',
    policy: 'balanced',
  })
}

// 类型识别
c.check('架构类', kindOf('设计一套完整的工程系统架构').type, 'SYSTEM_ARCHITECTURE')
c.check('重构类', kindOf('重构这个工程的模块依赖').type, 'REFACTOR')
c.check('调试类', kindOf('这段代码报错 TypeError 无法定位').type, 'DEBUGGING')
c.check('数学类', kindOf('证明这个不等式成立').type, 'MATHEMATICAL_REASONING')
c.check('翻译类', kindOf('翻译你好').type, 'TRANSLATION')
c.check('总结类', kindOf('总结一下这段会议记录').type, 'SUMMARIZATION')
c.check('确定性执行', kindOf('运行 npm test 并报告结果').type, 'DETERMINISTIC_EXECUTION')
c.check('打包属于确定性执行', kindOf('生成安装包').type, 'DETERMINISTIC_EXECUTION')
c.check('确定性执行保持低档', run('运行 npm test 并报告结果').effort, 'off')
c.check('代码类', kindOf('实现一个缓存函数').type, 'CODE_GENERATION')
c.check('短问答', kindOf('你好').type, 'QUICK_QA')
c.check('空输入', kindOf('').type, 'TRIVIAL')

// 复杂度与档位下限
const arch = run('设计一套完整的工程系统架构')
c.check('架构类直接到 high', arch.effort, 'high')
c.check('决策结果带类型', arch.kind.type, 'SYSTEM_ARCHITECTURE')
c.check('架构复杂度不低于 0.75', arch.kind.complexity >= 0.75, true)

const bug = run('这段代码报错 TypeError 无法定位')
c.check('调试类到 high', bug.effort, 'high')

c.check('翻译短句保持 off', run('翻译你好').effort, 'off')
c.check('问候保持 off', run('你好').effort, 'off')

// 轻任务封顶：长文本不必然 max
const longSummary = run('总结一下：' + '内容'.repeat(1600))
c.check('超长总结被控制在 high', longSummary.effort, 'high')
c.check('封顶证据存在', longSummary.evidence.some((line) => line.includes('封顶')), true)

// 续作继承任务复杂度
const cont = run('继续', { task: { active: true, lastEffort: 'high', complexity: 0.9 } })
c.check('续作继承复杂度', cont.kind.complexity >= 0.9, true)

// floorFor / capFor 纯函数
c.check('0.9 的下限是 high', floorFor(0.9), 'high')
c.check('0.6 的下限是 low', floorFor(0.6), 'low')
c.check('0.3 无下限', floorFor(0.3), null)

// 远程 evaluate 也能拿到分类
const box = sandbox()
const host = await newHost({})
const a = makeAgent('s1', 'D:\\p')
host.emit('agent/created', { agent: a.agent })
const evaluated = await host.api.evaluate({ sessionId: 's1', text: '重构整个工程的依赖关系并补齐测试' })
c.check('evaluate 返回类型', evaluated.kind.type, 'REFACTOR')
c.check('evaluate 不改档位', a.effort, 'low')
box.cleanup()

process.exit(c.done() ? 0 : 1)
