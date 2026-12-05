/**
 * 任务分类：判断这是什么活、有多难，并给出可解释的命中项。
 *
 * 只用规则与宿主已给的结构，不调模型、不读附件正文。
 * 复杂度是 0..1 的分数，作为调度的辅助维度；长度阈值仍是显式的四档切点。
 */

export const TASK_TYPES = [
  'TRIVIAL',
  'QUICK_QA',
  'TRANSLATION',
  'SUMMARIZATION',
  'TEXT_GENERATION',
  'CODE_GENERATION',
  'CODE_REVIEW',
  'DEBUGGING',
  'PROFESSIONAL_ANALYSIS',
  'MATHEMATICAL_REASONING',
  'REFACTOR',
  'SYSTEM_ARCHITECTURE',
  'CONTINUATION',
  'DETERMINISTIC_EXECUTION',
  'UNKNOWN',
]

/** 各类型的基准复杂度。 */
const BASE = {
  TRIVIAL: 0.05,
  QUICK_QA: 0.15,
  TRANSLATION: 0.3,
  SUMMARIZATION: 0.35,
  TEXT_GENERATION: 0.4,
  CODE_GENERATION: 0.6,
  CODE_REVIEW: 0.65,
  DEBUGGING: 0.75,
  PROFESSIONAL_ANALYSIS: 0.65,
  MATHEMATICAL_REASONING: 0.8,
  REFACTOR: 0.8,
  SYSTEM_ARCHITECTURE: 0.9,
  CONTINUATION: 0.6,
  DETERMINISTIC_EXECUTION: 0.15,
  UNKNOWN: 0.4,
}

const DETERMINISTIC = /(运行|执行|跑一下|跑一遍|打包|转换|复制|格式化|生成安装包|npm |git |node |python )/i
const ARCH = /(架构|系统设计|技术选型|模块划分|整体设计|蓝图|architecture|system design)/
const REFACTOR = /(重构|改造|迁移|拆分|合并模块|refactor|migrate)/
const DEBUG = /(报错|异常|崩溃|排查|定位|复现|不工作|失败原因|bug|error|stack ?trace|debug)/
const MATH = /(证明|推导|积分|微分|概率|期望|矩阵|复杂度分析|定理|lemma|proof|derive)/
const REVIEW = /(审查|评审|review|点评|代码质量)/
const ANALYSIS = /(分析|评估|权衡|对比|调研|可行性|benchmark|性能瓶颈)/
const CODE = /(代码|函数|接口|脚本|实现|算法|api|class|模块|单元测试)/
const TRANSLATE = /(翻译|译成|译为|translate)/
const SUMMARY = /(总结|摘要|归纳|提炼|summar)/i
const WRITE = /(写|撰写|起草|作文|文案|邮件|稿子|报告|论文)/

/** 取文本里命中的第一条类型规则。 */
function detectType(features) {
  const text = features.text || ''
  const signals = []
  if (features.continuation) return { type: 'CONTINUATION', signals: ['续作指令'] }
  if (DETERMINISTIC.test(text)) return { type: 'DETERMINISTIC_EXECUTION', signals: ['确定性执行'] }
  if (ARCH.test(text)) return { type: 'SYSTEM_ARCHITECTURE', signals: ['架构/系统设计'] }
  if (REFACTOR.test(text)) return { type: 'REFACTOR', signals: ['重构/迁移'] }
  if (DEBUG.test(text)) return { type: 'DEBUGGING', signals: ['报错/故障排查'] }
  if (MATH.test(text)) return { type: 'MATHEMATICAL_REASONING', signals: ['数学推导/证明'] }
  if (REVIEW.test(text)) return { type: 'CODE_REVIEW', signals: ['审查/评审'] }
  if (TRANSLATE.test(text)) return { type: 'TRANSLATION', signals: ['翻译'] }
  if (SUMMARY.test(text)) return { type: 'SUMMARIZATION', signals: ['总结/摘要'] }
  if (ANALYSIS.test(text)) return { type: 'PROFESSIONAL_ANALYSIS', signals: ['分析/评估'] }
  if (CODE.test(text)) return { type: 'CODE_GENERATION', signals: ['代码/实现'] }
  if (WRITE.test(text)) return { type: 'TEXT_GENERATION', signals: ['写作'] }
  if (features.chars > 0 && features.chars <= 12) return { type: 'QUICK_QA', signals: ['短问答'] }
  if (features.chars === 0) return { type: 'TRIVIAL', signals: ['空输入'] }
  return { type: 'UNKNOWN', signals: ['未命中规则'] }
}

/**
 * @param features analyze() 的结果
 * @param task     任务上下文（可为空）
 * @param thresholds 当前生效切点，用于长度加权
 */
export function classify(features, task, thresholds = { offTo: 20, lowTo: 400, highTo: 1500 }) {
  const detected = detectType(features)
  const signals = detected.signals.slice()
  let complexity = BASE[detected.type] ?? BASE.UNKNOWN

  if (features.chars >= thresholds.lowTo) {
    complexity += 0.1
    signals.push(`长度 ${features.chars} 字`)
  }
  if (features.attachments.count >= 2) {
    complexity += 0.1
    signals.push(`附件 ${features.attachments.count} 个`)
  }
  if (features.outputAsk !== null && features.outputAsk >= 2000) {
    complexity += 0.1
    signals.push(`产出 ${features.outputAsk} 字`)
  }
  if (task && task.failureStreak >= 2) {
    complexity += 0.15
    signals.push(`连续失败 ${task.failureStreak} 次`)
  }
  if (task && task.active && typeof task.complexity === 'number' && detected.type === 'CONTINUATION') {
    complexity = Math.max(complexity, task.complexity)
    signals.push(`继承任务复杂度 ${complexity.toFixed(2)}`)
  }

  complexity = Math.max(0, Math.min(1, Math.round(complexity * 100) / 100))
  return { type: detected.type, complexity, signals }
}

/** 复杂度对应的档位下限；低于 0.55 不设下限。 */
export function floorFor(complexity) {
  if (complexity >= 0.75) return 'high'
  if (complexity >= 0.55) return 'low'
  return null
}

/** 轻任务封顶：长文本也不必然推到 max。 */
export function capFor(kind) {
  const light = ['TRIVIAL', 'QUICK_QA', 'TRANSLATION', 'SUMMARIZATION', 'DETERMINISTIC_EXECUTION']
  if (!light.includes(kind.type)) return null
  return kind.complexity < 0.5 ? 'high' : null
}

