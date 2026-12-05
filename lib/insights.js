/**
 * 启发式洞察：只用插件自己记录到的指标，推断可能的浪费或配置不当。
 * 每条都带数字证据，并区分「已观察」与「疑似」。
 */

/**
 * @param metrics 状态里的 metrics
 * @param window 可选的样本量下限，低于它不下结论
 */
export function insightsFor(metrics, window = 20) {
  const m = metrics || {}
  const decisions = m.decisions || { off: 0, low: 0, high: 0, max: 0 }
  const total = (decisions.off || 0) + (decisions.low || 0) + (decisions.high || 0) + (decisions.max || 0)
  const held = m.held || 0
  const explicit = m.explicit || 0
  const out = []

  if (total < window) {
    return [{ id: 'insufficient', level: 'info', message: `样本不足（${total}/${window}），暂不下结论`, evidence: { total } }]
  }

  const heavy = (decisions.high || 0) + (decisions.max || 0)
  const heavyRate = heavy / total
  if (heavyRate >= 0.7) {
    out.push({
      id: 'heavy-rate',
      level: 'warn',
      message: `高/最高档占 ${(heavyRate * 100).toFixed(0)}%，可能阈值偏激进或任务确实偏重`,
      evidence: { heavy, total, heavyRate: Number(heavyRate.toFixed(2)) },
    })
  }

  const light = (decisions.off || 0) + (decisions.low || 0)
  if (light / total >= 0.9 && decisions.max === 0) {
    out.push({
      id: 'light-rate',
      level: 'info',
      message: `低档占 ${((light / total) * 100).toFixed(0)}%，若偶有返工可考虑调高阈值`,
      evidence: { light, total, max: 0 },
    })
  }

  if (held / total >= 0.2) {
    out.push({
      id: 'held-rate',
      level: 'info',
      message: `迟滞挡下 ${held} 次（占 ${((held / total) * 100).toFixed(0)}%），降档冷却可能偏长`,
      evidence: { held, total },
    })
  }

  if (explicit / total >= 0.3) {
    out.push({
      id: 'explicit-rate',
      level: 'info',
      message: `显式指定 ${explicit} 次，说明自动策略与你的预期有偏差`,
      evidence: { explicit, total },
    })
  }

  if (out.length === 0) {
    out.push({ id: 'healthy', level: 'info', message: '暂未发现明显浪费模式', evidence: { total, held, explicit } })
  }
  return out
}
