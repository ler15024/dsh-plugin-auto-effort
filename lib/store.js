/**
 * 状态存储：版本化结构、原子写入、损坏隔离、旧版迁移、三级解析。
 *
 * V1 的形态是 { global:'auto', workspaces:{k:'manual'}, sessions:{...}, thresholds:{...} }
 * V2 统一成每层一个对象，字段可以单独覆盖（模式、阈值、策略）。
 */

import fs from 'node:fs'
import path from 'node:path'

export const STATE_VERSION = 2

/** 默认阈值：三个切点划分 off / low / high / max。 */
export const DEFAULT_THRESHOLDS = { offTo: 20, lowTo: 400, highTo: 1500 }

export const EFFORTS = ['off', 'low', 'high', 'max']

/** 空状态。 */
export function defaultState() {
  return {
    version: STATE_VERSION,
    global: { mode: 'auto' },
    workspaces: {},
    sessions: {},
    tasks: {},
    thresholds: { global: { ...DEFAULT_THRESHOLDS }, workspaces: {}, sessions: {} },
    metrics: { decisions: { off: 0, low: 0, high: 0, max: 0 }, explicit: 0, held: 0, byType: {}, byWorkflow: {} },
    capabilities: {},
    meta: { savedAt: 0, migratedFrom: null },
  }
}

/** 只认 auto / manual。 */
export function asMode(value, fallback = null) {
  return value === 'manual' || value === 'auto' ? value : fallback
}

/** 阈值：三个切点严格递增，非法值退回 fallback。 */
export function normThresholds(raw, fallback = DEFAULT_THRESHOLDS) {
  const base = fallback || DEFAULT_THRESHOLDS
  const count = (value, f) => (Number.isFinite(value) && value >= 0 ? Math.round(value) : f)
  const offTo = count(raw && raw.offTo, base.offTo)
  const lowTo = Math.max(offTo + 1, count(raw && raw.lowTo, base.lowTo))
  const highTo = Math.max(lowTo + 1, count(raw && raw.highTo, base.highTo))
  return { offTo, lowTo, highTo }
}

/** 把 V1 状态迁移到 V2。 */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object') return defaultState()
  if (raw.version === STATE_VERSION) {
    const state = defaultState()
    state.global = { mode: asMode(raw.global && raw.global.mode, 'auto') }
    for (const [key, value] of Object.entries(raw.workspaces || {})) {
      const mode = asMode(value && value.mode, null)
      if (mode !== null) state.workspaces[key] = { mode }
    }
    for (const [key, value] of Object.entries(raw.sessions || {})) {
      const mode = asMode(value && value.mode, null)
      if (mode !== null) state.sessions[key] = { mode }
    }
    state.tasks = raw.tasks && typeof raw.tasks === 'object' ? raw.tasks : {}
    const t = raw.thresholds || {}
    state.thresholds.global = normThresholds(t.global)
    for (const [key, value] of Object.entries(t.workspaces || {})) state.thresholds.workspaces[key] = normThresholds(value)
    for (const [key, value] of Object.entries(t.sessions || {})) state.thresholds.sessions[key] = normThresholds(value)
    state.metrics = raw.metrics || state.metrics
    state.capabilities = raw.capabilities && typeof raw.capabilities === 'object' ? raw.capabilities : {}
    state.meta = { savedAt: raw.meta && raw.meta.savedAt ? raw.meta.savedAt : 0, migratedFrom: raw.meta ? raw.meta.migratedFrom || null : null }
    return state
  }

  // V1：模式是裸字符串，阈值只有全局一份。
  const state = defaultState()
  state.global = { mode: asMode(raw.global, 'auto') }
  for (const [key, value] of Object.entries(raw.workspaces || {})) {
    const mode = asMode(value, null)
    if (mode !== null) state.workspaces[key] = { mode }
  }
  for (const [key, value] of Object.entries(raw.sessions || {})) {
    const mode = asMode(value, null)
    if (mode !== null) state.sessions[key] = { mode }
  }
  state.thresholds.global = normThresholds(raw.thresholds)
  state.meta.migratedFrom = raw.version === undefined ? 1 : Number(raw.version)
  return state
}

/** 读取状态；损坏时隔离旧文件并返回默认值。 */
export function loadState(dir) {
  const file = path.join(dir, 'state.json')
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch (error) {
    return { state: defaultState(), warning: null, existed: false }
  }
  try {
    const parsed = JSON.parse(text)
    const state = migrate(parsed)
    const migrated = parsed.version !== STATE_VERSION
    return { state, warning: migrated ? `migrated from v${parsed.version ?? 1}` : null, existed: true }
  } catch (error) {
    // 损坏隔离：改名留档，主文件回落到默认值，避免带着坏状态继续扩大自动权限。
    let warning = `state corrupted: ${String(error && error.message ? error.message : error)}`
    try {
      const quarantine = path.join(dir, `state.corrupt-${Date.now()}.json`)
      fs.renameSync(file, quarantine)
      warning += ` (moved to ${path.basename(quarantine)})`
    } catch (renameError) {
      warning += ' (quarantine failed)'
    }
    return { state: defaultState(), warning, existed: true }
  }
}

/** 原子写入：先写临时文件，再改名替换；保留上一份为 state.backup.json。 */
export function saveState(dir, state) {
  const file = path.join(dir, 'state.json')
  const tmp = path.join(dir, `state.tmp-${process.pid}.json`)
  const backup = path.join(dir, 'state.backup.json')
  const payload = JSON.stringify({ ...state, meta: { ...(state.meta || {}), savedAt: Date.now() } }, null, 2)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(tmp, payload, 'utf8')
  try {
    if (fs.existsSync(file)) fs.copyFileSync(file, backup)
  } catch (error) {
    /* 备份失败不阻塞写入 */
  }
  fs.renameSync(tmp, file)
  return Date.now()
}

/** 解析某一层字段：会话 > 工作区 > 全局。 */
function pickField(state, sessionId, workspaceKey, read) {
  if (sessionId && state.sessions[sessionId] && read(state.sessions[sessionId]) !== undefined) {
    return { value: read(state.sessions[sessionId]), source: 'session' }
  }
  if (workspaceKey && state.workspaces[workspaceKey] && read(state.workspaces[workspaceKey]) !== undefined) {
    return { value: read(state.workspaces[workspaceKey]), source: 'workspace' }
  }
  return { value: read(state.global), source: 'global' }
}

/** 生效模式。 */
export function resolveMode(state, sessionId, workspaceKey) {
  const found = pickField(state, sessionId, workspaceKey, (layer) => (layer && layer.mode ? layer.mode : undefined))
  return { mode: found.value || 'auto', source: found.source }
}

/** 生效阈值。 */
export function resolveThresholds(state, sessionId, workspaceKey) {
  const t = state.thresholds
  if (sessionId && t.sessions[sessionId]) return { thresholds: normThresholds(t.sessions[sessionId]), source: 'session' }
  if (workspaceKey && t.workspaces[workspaceKey]) return { thresholds: normThresholds(t.workspaces[workspaceKey]), source: 'workspace' }
  return { thresholds: normThresholds(t.global), source: 'global' }
}

/** 生效策略：manual 之外的调度策略。 */
export function resolvePolicy(state, sessionId, workspaceKey) {
  const found = pickField(state, sessionId, workspaceKey, (layer) => (layer && layer.policy ? layer.policy : undefined))
  return { policy: found.value || 'balanced', source: found.source }
}

/** 写入某一层字段；scope 为 session/workspace/global。 */
export function writeField(state, scope, key, field, value) {
  if (scope === 'session') {
    if (!key) return false
    state.sessions[key] = { ...(state.sessions[key] || {}), [field]: value }
    return true
  }
  if (scope === 'workspace') {
    if (!key) return false
    state.workspaces[key] = { ...(state.workspaces[key] || {}), [field]: value }
    return true
  }
  state.global = { ...(state.global || {}), [field]: value }
  return true
}

/** 任务上下文：记录复杂度、阶段、上次档位与失败计数。 */
export function taskOf(state, sessionId) {
  if (!sessionId) return null
  return state.tasks[sessionId] || null
}

/** 更新任务上下文。 */
export function updateTask(state, sessionId, patch) {
  if (!sessionId) return null
  const previous = state.tasks[sessionId] || {}
  const next = { ...previous, ...patch, updatedAt: Date.now() }
  state.tasks[sessionId] = next
  return next
}
