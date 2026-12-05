/**
 * 决策：把特征 + 任务上下文 + 阈值 + 策略，折算成一个档位和可解释的理由。
 * 纯函数，不碰宿主、不发请求，方便单测与回放。
 */

import { EFFORTS } from './store.js'
import { capFor, classify, floorFor } from './classify.js'

const indexOf = (effort) => Math.max(0, EFFORTS.indexOf(effort))
const up = (effort, steps = 1) => EFFORTS[Math.min(EFFORTS.length - 1, indexOf(effort) + steps)]
const down = (effort, steps = 1) => EFFORTS[Math.max(0, indexOf(effort) - steps)]

/** 夹到用户允许的上下限，且永不越界。 */
export function clampEffort(effort, min, max) {
  const lo = Math.min(indexOf(min), indexOf(max))
  const hi = Math.max(indexOf(min), indexOf(max))
  return EFFORTS[Math.min(hi, Math.max(lo, indexOf(effort)))]
}

/** 策略偏向：经济优先更容易降档，质量优先更容易升档。 */
const POLICY_BIAS = { economy: -1, balanced: 0, quality: 1, manual: 0 }

/** 把长度落到四段里。 */
export function bandFor(chars, thresholds) {
  if (chars < thresholds.offTo) return 'off'
  if (chars < thresholds.lowTo) return 'low'
  if (chars < thresholds.highTo) return 'high'
  return 'max'
}

/**
 * @param input {features, task, thresholds, min, max, policy}
 * @returns {effort, reason, evidence[]}
 */
export function decide({ features, task, thresholds, min, max, policy }) {
  const evidence = []
  const kind = classify(features, task, thresholds)
  evidence.push(`任务类型 ${kind.type}（复杂度 ${kind.complexity}）`)
  // 用户显式指定优先：不参与分类与阈值，但仍受上下限保护。
  if (features.explicit && features.explicit.effort) {
    const forced = clampEffort(features.explicit.effort, min, max)
    return {
      effort: forced,
      reason: 'explicit',
      evidence: [`用户显式指定「${features.explicit.phrase}」→ ${features.explicit.effort}`],
      kind,
    }
  }

  let effort = 'off'
  let reason = 'length'

  const continuation = features.continuation === true
  const hasTask = Boolean(task && task.active)

  if (continuation && hasTask && task.lastEffort) {
    // 续作：继承任务上次档位，不按字数降档（AE-001）。
    effort = task.lastEffort
    reason = 'continuation'
    evidence.push(`续作指令「${features.text}」，继承上次档位 ${task.lastEffort}`)
  } else if (continuation && !hasTask) {
    // 没有可靠任务上下文：保守回退到 low，不虚构复杂任务。
    effort = 'low'
    reason = 'continuation-unknown'
    evidence.push('续作指令但无任务上下文，保守取 low')
  } else {
    effort = bandFor(features.chars, thresholds)
    reason = 'length'
    evidence.push(`长度 ${features.chars} 字 → ${effort}`)
  }

  // 重活动词直接抬到 high；轻活动词要求输入本身有点分量。
  const mechanical = kind.type === 'DETERMINISTIC_EXECUTION'
  if (!mechanical && features.heavySignal && indexOf(effort) < indexOf('high')) {
    effort = 'high'
    evidence.push('命中重活动词 → 至少 high')
    if (reason === 'length') reason = 'task-signal'
  } else if (!mechanical && features.lightSignal && features.chars >= 12 && indexOf(effort) < indexOf('high')) {
    effort = 'high'
    evidence.push(`轻活动词且输入 ${features.chars} 字 → 升到 high`)
    if (reason === 'length') reason = 'task-signal'
  }

  // 产出字数只作辅助特征，不直接等于难度。
  if (features.outputAsk !== null) {
    if (features.outputAsk >= 2000 && indexOf(effort) < indexOf('max')) {
      effort = 'max'
      evidence.push(`要求产出 ${features.outputAsk} 字 → 升到 max`)
      if (reason === 'length') reason = 'output-size'
    } else if (features.outputAsk >= 200 && indexOf(effort) < indexOf('high')) {
      effort = 'high'
      evidence.push(`要求产出 ${features.outputAsk} 字 → 升到 high`)
      if (reason === 'length') reason = 'output-size'
    }
  }

  // 多附件只加一档，且不因附件本身直接到顶。
  if (features.attachments.count >= 3) {
    effort = up(effort, 1)
    evidence.push(`附件 ${features.attachments.count} 个 → 升一档`)
  }

  // 连续失败升档；连续成功且处于执行阶段才允许降档。
  if (task && task.failureStreak >= 2) {
    effort = up(effort, 1)
    evidence.push(`连续失败 ${task.failureStreak} 次 → 升一档`)
    if (reason === 'continuation') reason = 'escalation'
  } else if (task && task.successStreak >= 3 && task.phase === 'execution' && indexOf(effort) > indexOf('off')) {
    effort = down(effort, 1)
    evidence.push('连续成功 3 次且处于执行阶段 → 降一档')
  }

  // 策略偏向。
  const bias = POLICY_BIAS[policy] ?? 0
  if (bias > 0) effort = up(effort, bias)
  else if (bias < 0) effort = down(effort, -bias)
  if (bias !== 0) evidence.push(`策略 ${policy} → 偏 ${bias > 0 ? '强' : '弱'}一档`)

  // 分类下限/上限：重活至少 high，轻活长文本不必然 max。
  const floor = floorFor(kind.complexity)
  if (floor && indexOf(effort) < indexOf(floor)) {
    effort = floor
    evidence.push(`${kind.type} 复杂度 ${kind.complexity} → 下限 ${floor}`)
  }
  const cap = capFor(kind)
  if (cap && indexOf(effort) > indexOf(cap)) {
    effort = cap
    evidence.push(`${kind.type} 属轻任务 → 封顶 ${cap}`)
  }

  const clamped = clampEffort(effort, min, max)
  if (clamped !== effort) {
    evidence.push(`被上下限夹到 ${clamped}（min=${min} max=${max}）`)
    reason = 'clamp'
  }

  return { effort: clamped, reason, evidence, kind }
}



