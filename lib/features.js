/**
 * 特征提取：只从宿主已经给到的消息结构里读取，不读附件正文、不调模型。
 */

/** 重活信号：命中就直接抬到 high。 */
export const HEAVY_SIGNAL = /(重构|实现|设计|分析|排查|架构|调试|修复|迁移|集成|优化)/i

/** 轻活信号：只有输入达到一定长度才抬档，避免「翻译你好」被当成大工程。 */
export const LIGHT_SIGNAL = /(写|撰写|起草|生成|总结|翻译|整理|润色|规划|论文|报告|方案|代码|函数|接口|脚本|大纲|演示|文档|表格|测试)/i

/** 输入里写明的产出规模。 */
export const OUTPUT_ASK = /(\d{2,5})\s*(?:字|词|words?|characters?)/i

/** 续作指令：短，但意味着接着上一件事干。 */
export const CONTINUATION = /^(继续|接着|开始|下一步|往下|按计划|直到完成|全部完成|继续检查|继续开发|继续修复|修复|重试|再次|完善|优化|继续做|做完|收尾|go on|continue|next|proceed|fix|retry)/i

/** 判定为续作的最大长度：太长的消息本身就该按内容评估。 */
const CONTINUATION_MAX = 16

/** 从一条消息里取纯文本。 */
export function textOf(message) {
  const content = message && Array.isArray(message.content) ? message.content : []
  const parts = []
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

/** 附件元数据：只认类型与数量，不读内容。 */
export function attachmentsOf(message) {
  const kinds = []
  const content = message && Array.isArray(message.content) ? message.content : []
  for (const block of content) {
    if (!block) continue
    const type = typeof block.type === 'string' ? block.type : ''
    if (type !== '' && type !== 'text') kinds.push(type)
  }
  const list = message && Array.isArray(message.attachments) ? message.attachments : []
  for (const item of list) {
    const type = item && (item.kind || item.type || item.mimeType)
    kinds.push(typeof type === 'string' ? type : 'attachment')
  }
  return kinds
}

/**
 * 汇总一轮的特征。
 * @param messages 本轮所有待处理消息（已按插入顺序）。
 */
export function analyze(messages) {
  const list = Array.isArray(messages) ? messages.filter(Boolean) : []
  const texts = list.map(textOf)
  const text = texts.join('\n').trim()
  const kinds = list.flatMap(attachmentsOf)

  const continuation = text.length > 0 && text.length <= CONTINUATION_MAX && CONTINUATION.test(text)
  const asked = OUTPUT_ASK.exec(text)
  const outputAsk = asked ? Number(asked[1]) : null

  return {
    count: list.length,
    chars: text.length,
    text,
    continuation,
    heavySignal: HEAVY_SIGNAL.test(text),
    lightSignal: LIGHT_SIGNAL.test(text),
    taskSignal: HEAVY_SIGNAL.test(text) || LIGHT_SIGNAL.test(text),
    outputAsk,
    attachments: { count: kinds.length, kinds: [...new Set(kinds)] },
    question: /[?？]\s*$/.test(text),
  }
}

