/**
 * 工作流识别：判断这轮属于聊天、软件、CAD、文档还是研究，只作调度参考与统计维度。
 * 无法判断时返回 UNKNOWN，不臆造项目类型。
 */

export const WORKFLOWS = ['CHAT', 'SOFTWARE', 'CAD', 'DOCUMENT', 'RESEARCH', 'DATA', 'UNKNOWN']

/** 路径线索。 */
const PATH_CAD = /(cad|图纸|dwg|solidworks|autocad|建模)/i
const PATH_CODE = /(程序|源码|src|repo|project|工程|桌面|desktop|dev)/i
const PATH_DOC = /(文档|doc|报告|论文|paper)/i

const TEXT_CAD = /(cad|图纸|建模|工程图|装配|公差)/i
const TEXT_DATA = /(csv|excel|表格|数据清洗|统计|sql|数据集)/i

/**
 * @param features analyze() 结果
 * @param kind     classify() 结果
 * @param cwd      会话工作目录（可能为空）
 */
export function inferWorkflow(features, kind, cwd) {
  const text = features.text || ''
  const path = typeof cwd === 'string' ? cwd : ''
  const signals = []

  if (TEXT_CAD.test(text) || PATH_CAD.test(path)) {
    return { workflow: 'CAD', signals: ['CAD 线索'] }
  }
  if (TEXT_DATA.test(text)) {
    return { workflow: 'DATA', signals: ['数据/表格线索'] }
  }

  const type = kind && kind.type ? kind.type : 'UNKNOWN'
  if (['CODE_GENERATION', 'CODE_REVIEW', 'DEBUGGING', 'REFACTOR', 'SYSTEM_ARCHITECTURE', 'DETERMINISTIC_EXECUTION'].includes(type)) {
    signals.push('代码类任务')
    if (PATH_CODE.test(path)) signals.push('工程目录')
    return { workflow: 'SOFTWARE', signals }
  }
  if (['TEXT_GENERATION', 'SUMMARIZATION', 'TRANSLATION'].includes(type)) {
    signals.push('文本类任务')
    if (PATH_DOC.test(path)) signals.push('文档目录')
    return { workflow: 'DOCUMENT', signals }
  }
  if (type === 'MATHEMATICAL_REASONING' || type === 'PROFESSIONAL_ANALYSIS') {
    return { workflow: 'RESEARCH', signals: ['推理/分析类任务'] }
  }
  if (type === 'QUICK_QA' || type === 'TRIVIAL' || type === 'CONTINUATION') {
    return { workflow: 'CHAT', signals: ['闲聊/续作'] }
  }
  return { workflow: 'UNKNOWN', signals: [] }
}
