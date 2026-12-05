/**
 * 自动推理强度调度器（宿主半边）。
 *
 * 调度点仍是 agent/inbox/inserted：turn/start 期间追加 session 会撞上重入检查，
 * pre-step 又已经晚于强度捕获。收件箱插入时还没有任何 append 在发布，是唯一安全且够早的时机。
 *
 * V1.1.1：会话隔离、待处理聚合、降级不破下限、原子状态、三级阈值、禁用态可读。
 */

import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'

import {
  DEFAULT_THRESHOLDS,
  EFFORTS,
  asMode,
  loadState,
  normThresholds,
  resolveMode,
  resolvePolicy,
  resolveThresholds,
  saveState,
  taskOf,
  updateTask,
  writeField,
} from './lib/store.js'
import { analyze } from './lib/features.js'
import { inferWorkflow } from './lib/workflow.js'
import { insightsFor } from './lib/insights.js'
import { clampEffort, decide } from './lib/scheduler.js'

/** 对外暴露的远程方法；日志与注册共用这一份，避免漂移。 */
const REMOTE_METHODS = ['getMode', 'status', 'metrics', 'evaluate', 'explainDecision', 'exportPolicy', 'importPolicy', 'setMode', 'setPolicy', 'setThresholds', 'recordOutcome']

export const name = 'auto-effort'

/** 只等可选的 typert 注入。 */
export const inject = []

/** 插件本地状态目录（日志与状态都在这里）。 */
function stateDir() {
  const override = process.env.DSH_AUTO_EFFORT_LOG
  return override ? path.dirname(override) : path.join(os.homedir(), 'AppData', 'Local', 'dsh-auto-effort')
}

/** 追加一行 JSONL 诊断日志；写失败不影响主流程。 */
function note(line) {
  try {
    const dir = stateDir()
    try {
      fs.mkdirSync(dir, { recursive: true })
    } catch (error) {
      /* ignore */
    }
    const file = process.env.DSH_AUTO_EFFORT_LOG || path.join(dir, 'activity.log')
    fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`)
  } catch (error) {
    /* ignore */
  }
}

/** 配置默认值。 */
function settingsOf(config) {
  const raw = config ?? {}
  const effort = (value, fallback) => (EFFORTS.includes(value) ? value : fallback)
  const policy = ['economy', 'balanced', 'quality', 'manual'].includes(raw.policy) ? raw.policy : 'balanced'
  // 策略也可以由状态覆盖（三级继承），这里只是插件默认值。
  return {
    enabled: raw.enabled === undefined ? true : raw.enabled !== false,
    min: effort(raw.min, 'off'),
    max: effort(raw.max, 'max'),
    policy,
    thresholds: normThresholds({ offTo: raw.offTo, lowTo: raw.lowTo, highTo: raw.highTo }, DEFAULT_THRESHOLDS),
    upCooldownMs: Number.isFinite(raw.upCooldownMs) && raw.upCooldownMs >= 0 ? raw.upCooldownMs : 0,
    downCooldownMs: Number.isFinite(raw.downCooldownMs) && raw.downCooldownMs >= 0 ? raw.downCooldownMs : 90000,
  }
}

/** 由任务类型推断工程阶段。 */
function phaseFor(type) {
  if (type === 'SYSTEM_ARCHITECTURE') return 'architecture'
  if (type === 'REFACTOR') return 'implementation'
  if (type === 'CODE_GENERATION') return 'implementation'
  if (type === 'DEBUGGING') return 'debugging'
  if (type === 'CODE_REVIEW') return 'verification'
  if (type === 'CONTINUATION') return null
  return 'execution'
}

/** 结构化错误。 */
function fail(code, detail) {
  return { ok: false, error: code, detail: detail || null }
}

export function apply(ctx, config) {
  const settings = settingsOf(config)
  const agents = new Map() // sessionId -> agent
  const decisions = new Map() // sessionId -> 最近一次决策
  const runtime = new Map() // sessionId -> { effort, at } 实际下发记录，用于迟滞
  const COOLDOWN_UP_MS = settings.upCooldownMs // 升档冷却：默认 0，不拖延必要的提升
  const COOLDOWN_DOWN_MS = settings.downCooldownMs // 降档冷却：默认 90 秒，避免来回抖动
  const URGENT_JUMP = 2 // 连升两级视为紧急，跳过冷却

  /** 迟滞门：决定这次是否真的下发，或者先保持上一档。 */
  function gateEffort(sessionId, wanted, now) {
    const previous = runtime.get(sessionId)
    if (!previous || !previous.effort) return { effort: wanted, held: false }
    if (previous.effort === wanted) return { effort: wanted, held: false }
    const from = EFFORTS.indexOf(previous.effort)
    const to = EFFORTS.indexOf(wanted)
    if (from < 0 || to < 0) return { effort: wanted, held: false }
    const elapsed = now - previous.at
    if (to > from) {
      if (to - from >= URGENT_JUMP) return { effort: wanted, held: false }
      return elapsed >= COOLDOWN_UP_MS
        ? { effort: wanted, held: false }
        : { effort: previous.effort, held: true }
    }
    return elapsed >= COOLDOWN_DOWN_MS
      ? { effort: wanted, held: false }
      : { effort: previous.effort, held: true }
  }
  let opSeq = 0 // 决策版本号，防止旧异步结果覆盖新状态

  const loaded = loadState(stateDir())
  const state = loaded.state
  if (loaded.warning) note(`state: ${loaded.warning}`)

  function persist() {
    try {
      saveState(stateDir(), state)
      return null
    } catch (error) {
      note(`persist failed: ${String(error)}`)
      return String(error)
    }
  }

  // 迁移后立刻落盘，避免每次启动都走一遍迁移。
  if (loaded.warning && loaded.warning.startsWith('migrated')) {
    const failure = persist()
    note(failure ? `migration save failed: ${failure}` : 'state migrated and saved')
  }

  /**
   * 会话上下文。明确给了 sessionId 就只认那个会话，绝不用 lastAgent 顶替（AE-002）。
   */
  function contextOf(options) {
    const wanted = options && options.sessionId ? String(options.sessionId) : ''
    if (wanted === '') {
      const explicitWorkspace = options && options.workspaceKey ? String(options.workspaceKey) : ''
      return { agent: null, sessionId: null, workspaceKey: explicitWorkspace, error: null }
    }
    const agent = agents.get(wanted) || null
    if (agent === null) return { agent: null, sessionId: wanted, workspaceKey: '', error: 'SESSION_NOT_FOUND' }
    const session = agent.session || null
    const cwd = session && session.header && typeof session.header.cwd === 'string' ? session.header.cwd : ''
    return { agent, sessionId: wanted, workspaceKey: cwd, error: null }
  }

  /** 记一笔调度指标；只记宿主真实发生的事。 */
  function count(decision, held) {
    const metrics = state.metrics || (state.metrics = { decisions: { off: 0, low: 0, high: 0, max: 0 }, explicit: 0, held: 0, byType: {} })
    if (decision.reason === 'explicit') metrics.explicit += 1
    else if (held) metrics.held += 1
    else if (decision.effort) metrics.decisions[decision.effort] = (metrics.decisions[decision.effort] || 0) + 1
    const type = decision.kind && decision.kind.type ? decision.kind.type : 'UNKNOWN'
    metrics.byType[type] = (metrics.byType[type] || 0) + 1
    metrics.byWorkflow = metrics.byWorkflow || {}
    const flowName = decision.workflow || 'UNKNOWN'
    metrics.byWorkflow[flowName] = (metrics.byWorkflow[flowName] || 0) + 1
  }

  /** 一次状态快照。 */
  function snapshot(options) {
    const ctxInfo = contextOf(options)
    const mode = resolveMode(state, ctxInfo.sessionId, ctxInfo.workspaceKey)
    const tier = resolveThresholds(state, ctxInfo.sessionId, ctxInfo.workspaceKey)
    const policyNow = resolvePolicy(state, ctxInfo.sessionId, ctxInfo.workspaceKey)
    let effort = null
    let model = null
    let provider = null
    try {
      const current = ctxInfo.agent && ctxInfo.agent.model ? ctxInfo.agent.model.current() : null
      if (current) {
        effort = current.reasoningEffort ?? null
        model = current.model ?? null
        provider = current.provider ?? null
      }
    } catch (error) {
      /* ignore */
    }
    // 有些适配器的 current() 不带 reasoningEffort；退回最近一次真正下发的档位，
    // 保证 GUI 不会一直显示占位符。
    if (effort === null && ctxInfo.sessionId && runtime.has(ctxInfo.sessionId)) {
      effort = runtime.get(ctxInfo.sessionId).effort || null
    }
    const decision = ctxInfo.sessionId ? decisions.get(ctxInfo.sessionId) || null : null
    const tierValues = {
      global: state.thresholds.global,
      workspace: ctxInfo.workspaceKey ? state.thresholds.workspaces[ctxInfo.workspaceKey] || null : null,
      session: ctxInfo.sessionId ? state.thresholds.sessions[ctxInfo.sessionId] || null : null,
    }
    return {
      ok: ctxInfo.error === null,
      error: ctxInfo.error,
      enabled: settings.enabled,
      mode: mode.mode,
      source: mode.source,
      values: {
        global: state.global.mode || 'auto',
        workspace: ctxInfo.workspaceKey && state.workspaces[ctxInfo.workspaceKey] ? state.workspaces[ctxInfo.workspaceKey].mode || null : null,
        session: ctxInfo.sessionId && state.sessions[ctxInfo.sessionId] ? state.sessions[ctxInfo.sessionId].mode || null : null,
      },
      thresholds: tier.thresholds,
      thresholdsSource: tier.source,
      policy: policyNow.policy,
      policySource: policyNow.source,
      policyValues: {
        global: state.global.policy || null,
        workspace: ctxInfo.workspaceKey && state.workspaces[ctxInfo.workspaceKey] ? state.workspaces[ctxInfo.workspaceKey].policy || null : null,
        session: ctxInfo.sessionId && state.sessions[ctxInfo.sessionId] ? state.sessions[ctxInfo.sessionId].policy || null : null,
      },
      thresholdValues: tierValues,
      preset: presetOf(tier.thresholds),
      limits: { min: settings.min, max: settings.max, policy: settings.policy },
      sessionId: ctxInfo.sessionId,
      workspaceKey: ctxInfo.workspaceKey || null,
      effort,
      provider,
      model,
      levels: EFFORTS,
      task: ctxInfo.sessionId ? taskOf(state, ctxInfo.sessionId) : null,
      decision,
      recommended: decision ? decision.effort : null,
      metrics: state.metrics,
      insights: insightsFor(state.metrics),
      modelCapability: { model, supported: capabilityOf(model).supported, rejected: capabilityOf(model).rejected || {} },
      applied: ctxInfo.sessionId && runtime.has(ctxInfo.sessionId) ? runtime.get(ctxInfo.sessionId).effort : null,
      boot: { migrated: loaded.warning || null },
    }
  }

  /** 三个切点匹配预设。 */
  function presetOf(t) {
    const presets = {
      conservative: { offTo: 20, lowTo: 400, highTo: 1500 },
      active: { offTo: 5, lowTo: 80, highTo: 400 },
      aggressive: { offTo: 2, lowTo: 30, highTo: 120 },
    }
    for (const [key, value] of Object.entries(presets)) {
      if (value.offTo === t.offTo && value.lowTo === t.lowTo && value.highTo === t.highTo) return key
    }
    return 'custom'
  }

  // ------------------------------------------------------------ 远程接口
  const remote = {
    async getMode() {
      return { mode: state.global.mode || 'auto' }
    },
    async status(options) {
      return snapshot(options)
    },
    /** 只读指标：每档决策次数、显式指定与迟滞次数、按任务类型分布。 */
    async metrics() {
      return { ok: true, metrics: state.metrics, insights: insightsFor(state.metrics) }
    },
    /** 纯评估：不写状态、不改档位，供面板与外部模块试算。 */
    async evaluate(options) {
      const input = options || {}
      const features = analyze([{ content: [{ type: 'text', text: String(input.text || '') }] }])
      const tier = resolveThresholds(state, input.sessionId || null, input.workspaceKey || null)
      const task = taskOf(state, input.sessionId || null)
      const policyNow = resolvePolicy(state, input.sessionId || null, input.workspaceKey || null)
      const result = decide({
        features,
        task,
        thresholds: tier.thresholds,
        min: settings.min,
        max: settings.max,
        policy: input.policy || policyNow.policy,
      })
      return { ok: true, features, ...result, thresholds: tier.thresholds, thresholdsSource: tier.source }
    },
    async setMode(options) {
      const input = options || {}
      const scope = input.scope ? String(input.scope) : 'global'
      const mode = asMode(input.mode, null)
      if (mode === null) return fail('INVALID_MODE')
      if (scope !== 'session' && scope !== 'workspace' && scope !== 'global') return fail('INVALID_SCOPE')
      const info = contextOf(input)
      if (scope === 'session' && !info.sessionId) return fail('SESSION_NOT_FOUND')
      if (scope === 'session' && info.error) return fail('SESSION_NOT_FOUND')
      if (scope === 'workspace' && !info.workspaceKey) return fail('WORKSPACE_NOT_FOUND')
      const key = scope === 'session' ? info.sessionId : scope === 'workspace' ? info.workspaceKey : null
      if (!writeField(state, scope, key, 'mode', mode)) return fail('INVALID_SCOPE')
      // 手动→自动：保留当前实际档位作为下一轮起点，不重置。
      if (mode === 'auto' && info.agent) {
        try {
          const current = info.agent.model.current()
          if (current && current.reasoningEffort) {
            updateTask(state, info.sessionId, { lastEffort: current.reasoningEffort, manualEffort: current.reasoningEffort })
          }
        } catch (error) {
          /* ignore */
        }
      }
      persist()
      note(`setMode scope=${scope} mode=${mode} session=${info.sessionId || '-'} workspace=${info.workspaceKey || '-'}`)
      return snapshot(input)
    },
    /** 写入某层策略。 */
    async setPolicy(options) {
      const input = options || {}
      const scope = input.scope ? String(input.scope) : 'global'
      const policy = ['economy', 'balanced', 'quality', 'manual'].includes(input.policy) ? input.policy : null
      if (policy === null) return fail('INVALID_POLICY')
      if (!['session', 'workspace', 'global'].includes(scope)) return fail('INVALID_SCOPE')
      const info = contextOf(input)
      if (scope === 'session' && (!info.sessionId || info.error)) return fail('SESSION_NOT_FOUND')
      if (scope === 'workspace' && !info.workspaceKey) return fail('WORKSPACE_NOT_FOUND')
      const key = scope === 'session' ? info.sessionId : scope === 'workspace' ? info.workspaceKey : null
      if (!writeField(state, scope, key, 'policy', policy)) return fail('INVALID_SCOPE')
      persist()
      note(`setPolicy scope=${scope} policy=${policy}`)
      return snapshot(input)
    },
    async setThresholds(options) {
      const input = options || {}
      const scope = input.scope ? String(input.scope) : 'global'
      if (scope !== 'session' && scope !== 'workspace' && scope !== 'global') return fail('INVALID_SCOPE')
      const info = contextOf(input)
      if (scope === 'session' && (!info.sessionId || info.error)) return fail('SESSION_NOT_FOUND')
      if (scope === 'workspace' && !info.workspaceKey) return fail('WORKSPACE_NOT_FOUND')
      const next = normThresholds(input, DEFAULT_THRESHOLDS)
      if (scope === 'session') state.thresholds.sessions[info.sessionId] = next
      else if (scope === 'workspace') state.thresholds.workspaces[info.workspaceKey] = next
      else state.thresholds.global = next
      persist()
      note(`setThresholds scope=${scope} ${next.offTo}/${next.lowTo}/${next.highTo}`)
      return snapshot(input)
    },
    /** 导出可携带的配置快照（不含运行时指标与任务上下文）。 */
    async exportPolicy() {
      return {
        ok: true,
        data: {
          version: 1,
          exportedAt: new Date().toISOString(),
          global: state.global,
          workspaces: state.workspaces,
          sessions: state.sessions,
          thresholds: state.thresholds,
        },
      }
    },
    /** 导入配置。mode=merge 合并到现有配置，replace 全量替换。 */
    async importPolicy(options) {
      const input = options || {}
      const data = input.data
      if (!data || typeof data !== 'object') return fail('INVALID_SETTINGS', 'data 必须是对象')
      const mode = input.mode === 'replace' ? 'replace' : 'merge'
      const next = { global: { ...state.global }, workspaces: { ...state.workspaces }, sessions: { ...state.sessions }, thresholds: { ...state.thresholds } }
      if (mode === 'replace') {
        next.workspaces = {}
        next.sessions = {}
      }
      const readMode = (value) => (value === 'auto' || value === 'manual' ? value : null)
      const readPolicy = (value) => (['economy', 'balanced', 'quality', 'manual'].includes(value) ? value : null)
      const obj = (value) => (value && typeof value === 'object' ? value : null)

      const g = obj(data.global)
      if (g) {
        const m = readMode(g.mode)
        if (m) next.global.mode = m
        const p = readPolicy(g.policy)
        if (p) next.global.policy = p
      }
      for (const [key, value] of Object.entries(obj(data.workspaces) || {})) {
        const layer = {}
        const m = readMode(value && value.mode)
        if (m) layer.mode = m
        const p = readPolicy(value && value.policy)
        if (p) layer.policy = p
        if (Object.keys(layer).length > 0) next.workspaces[key] = { ...(mode === 'merge' ? next.workspaces[key] || {} : {}), ...layer }
      }
      for (const [key, value] of Object.entries(obj(data.sessions) || {})) {
        const layer = {}
        const m = readMode(value && value.mode)
        if (m) layer.mode = m
        const p = readPolicy(value && value.policy)
        if (p) layer.policy = p
        if (Object.keys(layer).length > 0) next.sessions[key] = { ...(mode === 'merge' ? next.sessions[key] || {} : {}), ...layer }
      }
      const t = obj(data.thresholds)
      if (t) {
        if (t.global) next.thresholds.global = normThresholds(t.global, state.thresholds.global)
        for (const [key, value] of Object.entries(obj(t.workspaces) || {})) next.thresholds.workspaces[key] = normThresholds(value, state.thresholds.global)
        for (const [key, value] of Object.entries(obj(t.sessions) || {})) next.thresholds.sessions[key] = normThresholds(value, state.thresholds.global)
      }

      state.global = next.global
      state.workspaces = next.workspaces
      state.sessions = next.sessions
      state.thresholds = next.thresholds
      persist()
      note('importPolicy mode=' + mode + ' sessions=' + Object.keys(next.sessions).length)
      return { ...snapshot(input), imported: true, mode }
    },
    /** 一次决策的可解释快照。 */
    async explainDecision(options) {
      const snap = snapshot(options)
      return {
        ok: snap.ok,
        error: snap.error,
        mode: snap.mode,
        policy: snap.policy,
        thresholds: snap.thresholds,
        decision: snap.decision,
        task: snap.task,
        recommended: snap.recommended,
        applied: snap.applied,
      }
    },
    /** 外部模块（如 DSH-WC）回传任务结果，用于升/降档反馈。 */
    async recordOutcome(options) {
      const input = options || {}
      const info = contextOf(input)
      if (!info.sessionId) return fail('SESSION_NOT_FOUND')
      if (info.error) return fail(info.error)
      const task = taskOf(state, info.sessionId) || { active: true, failureStreak: 0, successStreak: 0 }
      const ok = input.ok === true
      updateTask(state, info.sessionId, {
        active: input.finished === true ? false : task.active !== false,
        phase: typeof input.phase === 'string' ? input.phase : task.phase || 'implementation',
        failureStreak: ok ? 0 : (task.failureStreak || 0) + 1,
        successStreak: ok ? (task.successStreak || 0) + 1 : 0,
        lastOutcome: ok ? 'pass' : 'fail',
        lastOutcomeReason: typeof input.reason === 'string' ? input.reason.slice(0, 200) : null,
      })
      persist()
      note(`outcome session=${info.sessionId} ok=${ok} failureStreak=${ok ? 0 : (task.failureStreak || 0) + 1}`)
      return snapshot(input)
    },
  }
  Object.defineProperty(remote, 'typertRemote', {
    value: Object.freeze({ service: remote, serviceKey: 'autoEffort', namespace: 'autoEffort' }),
  })
  const remoteParam = (parameter) => ({ name: parameter, wire: parameter, source: 'json', codec: { mode: 'src-json' } })
  const remoteInvocation = (method, parameters) => ({
    id: name + '#autoEffort/' + method,
    service: 'autoEffort',
    namespace: 'autoEffort',
    method,
    invocation: { kind: 'direct' },
    parameters: parameters.map(remoteParam),
    result: { mode: 'src-json' },
  })
  const contribution = {
    package: name,
    face: 'host',
    schemas: [],
    model: { services: [], events: [], objects: [] },
    invocations: REMOTE_METHODS.map((method) => remoteInvocation(method, ['options'])),
  }
  try {
    if (typeof ctx.provide === 'function') ctx.provide('autoEffort', remote)
  } catch (error) {
    note(`provide skipped: ${String(error)}`)
  }
  try {
    const register = (typert) => {
      try {
        typert.typert.register(contribution)
        note('remote registered: autoEffort/{' + REMOTE_METHODS.join(',') + '}')
      } catch (error) {
        note(`remote register failed: ${String(error)}`)
      }
    }
    if (typeof ctx.inject === 'function') ctx.inject(['typert'], register)
    else {
      const typert = typeof ctx.get === 'function' ? ctx.get('typert') : undefined
      if (typert) register(typert)
    }
  } catch (error) {
    note(`inject failed: ${String(error)}`)
  }

  // ------------------------------------------------------------ 事件
  ctx.on('agent/created', ({ agent }) => {
    if (agent && agent.session) agents.set(agent.session.id, agent)
  })

  ctx.on('agent/disposed', ({ agent }) => {
    if (!agent || !agent.session) return
    agents.delete(agent.session.id)
    decisions.delete(agent.session.id)
    opSeq += 1 // 旧异步结果全部作废
  })

  /** 一轮待处理消息：真实 nextTurn + 当前消息，按 id 去重。 */
  function pendingOf(agent, message) {
    const pending = Array.isArray(agent.inbox && agent.inbox.nextTurn) ? agent.inbox.nextTurn.slice() : []
    if (message && !pending.some((item) => item && item.id !== undefined && item.id === message.id)) pending.push(message)
    const seen = new Set()
    return pending.filter((item) => {
      if (!item) return false
      if (item.id === undefined) return true
      if (seen.has(item.id)) return false
      seen.add(item.id)
      return true
    })
  }

  /** 当前模型的能力记录：{ supported: [], rejected: { level: reason } }。 */
  function capabilityOf(model) {
    if (!model) return { supported: [], rejected: {} }
    const table = state.capabilities || (state.capabilities = {})
    const entry = table[model] || { supported: [], rejected: {} }
    table[model] = entry
    return entry
  }

  /** 已经确认不支持的档位直接跳过，避免每次重复失败。 */
  function isRejected(model, effort) {
    const entry = capabilityOf(model)
    return Boolean(entry.rejected && entry.rejected[effort])
  }

  /** 只试用户允许区间内的档位，绝不突破 min（AE-004）。 */
  function candidatesFor(wanted, min, max) {
    const target = clampEffort(wanted, min, max)
    const list = [target]
    for (let i = EFFORTS.indexOf(target) - 1; i >= 0; i -= 1) {
      const level = EFFORTS[i]
      if (EFFORTS.indexOf(level) < EFFORTS.indexOf(min)) break
      list.push(level)
    }
    return list
  }

  function applyEffort(agent, wanted, min, max, label) {
    const version = ++opSeq
    const sessionId = agent.session ? agent.session.id : null
    const candidates = candidatesFor(wanted, min, max)
    const attempt = (index, retried) => {
      if (version !== opSeq) return note(`${label} stale decision dropped`)
      if (!agents.has(sessionId)) return note(`${label} agent disposed, skip`)
      if (index >= candidates.length) {
        note(`${label} give up: no supported level in [${min},${max}]`)
        return
      }
      const effort = candidates[index]
      try {
        const current = agent.model.current()
        if (isRejected(current && current.model, effort)) {
          note(`${label} skip ${effort}: 该模型已标记不支持`)
          attempt(index + 1, false)
          return
        }
        if (current && current.reasoningEffort === effort) {
          note(`${label} keep ${effort}`)
          return
        }
        const result = agent.model.select({ provider: current.provider, model: current.model, reasoningEffort: effort })
        const settle = () => {
          if (version !== opSeq) return
          note(`${label} accepted ${effort}`)
          runtime.set(sessionId, { effort, at: Date.now() })
          try {
            const currentModel = agent.model.current()
            const cap = capabilityOf(currentModel && currentModel.model)
            cap.supported = [...new Set([...(cap.supported || []), effort])]
            if (cap.rejected) delete cap.rejected[effort]
          } catch (e) {
            /* ignore */
          }
          updateTask(state, sessionId, { lastEffort: effort, active: true })
          persist()
        }
        if (result && typeof result.then === 'function') {
          result.then(settle).catch((error) => onError(error, index, retried))
          return
        }
        settle()
      } catch (error) {
        onError(error, index, retried)
      }
      function onError(error, currentIndex, alreadyRetried) {
        const reason = String(error && error.message ? error.message : error).slice(0, 160)
        if (!alreadyRetried && /reenter/i.test(reason)) {
          setTimeout(() => attempt(currentIndex, true), 0)
          return
        }
        note(`${label} rejected ${candidates[currentIndex]}: ${reason}`)
        try {
          const currentModel = agent.model.current()
          const cap = capabilityOf(currentModel && currentModel.model)
          cap.rejected = cap.rejected || {}
          cap.rejected[candidates[currentIndex]] = reason.slice(0, 120)
        } catch (e) {
          /* ignore */
        }
        attempt(currentIndex + 1, false)
      }
    }
    attempt(0, false)
  }

  ctx.on('agent/inbox/inserted', ({ agent, message }) => {
    if (!settings.enabled) return
    if (!agent || !agent.inbox) return
    const sessionId = agent.session ? agent.session.id : null
    // 启动后恢复的会话可能不补发 agent/created；这里补登记，否则会被误判为已销毁。
    if (sessionId && !agents.has(sessionId)) {
      agents.set(sessionId, agent)
      note('register on inbox: ' + sessionId)
    }
    const mode = resolveMode(state, sessionId, agent.session && agent.session.header ? agent.session.header.cwd : '')
    if (mode.mode === 'manual') {
      note(`manual (${sessionId || '-'}): skip ${String(message && message.id)}`)
      decisions.set(sessionId, { effort: null, reason: 'manual', at: Date.now() })
      return
    }

    const pending = pendingOf(agent, message)
    const features = analyze(pending)
    const tier = resolveThresholds(state, sessionId, agent.session && agent.session.header ? agent.session.header.cwd : '')
    const task = taskOf(state, sessionId)
    const policyResolved = resolvePolicy(state, sessionId, agent.session && agent.session.header ? agent.session.header.cwd : '')
    const decision = decide({ features, task, thresholds: tier.thresholds, min: settings.min, max: settings.max, policy: policyResolved.policy })
    const cwd = agent.session && agent.session.header ? agent.session.header.cwd : ''
    const flow = inferWorkflow(features, decision.kind, cwd)
    decision.workflow = flow.workflow
    decision.evidence = [...(decision.evidence || []), `工作流 ${flow.workflow}${flow.signals.length ? '（' + flow.signals.join('、') + '）' : ''}`]

    const previous = decisions.get(sessionId)
    decisions.set(sessionId, {
      effort: decision.effort,
      kind: decision.kind,
      workflow: decision.workflow,
      reason: decision.reason,
      evidence: decision.evidence,
      chars: features.chars,
      messages: features.count,
      at: Date.now(),
    })
    // 任务上下文落库：类型、复杂度、阶段；续作时据此继承（V1.2.1）。
    updateTask(state, sessionId, {
      active: true,
      type: decision.kind.type,
      complexity: decision.kind.complexity,
      phase: phaseFor(decision.kind.type) || (task && task.phase) || 'execution',
      workflow: flow.workflow,
    })

    if (previous && previous.effort === decision.effort && previous.reason === decision.reason) {
      note(`inbox:${String(message && message.id)} keep ${decision.effort} (${decision.reason})`)
      return
    }
    note(`inbox:${String(message && message.id)} ${decision.effort} (${decision.reason}) chars=${features.chars} msgs=${features.count}`)

    // 用户显式指定不参与迟滞；自动决策才需要防抖。
    const gated = decision.reason === 'explicit'
      ? { effort: decision.effort, held: false }
      : gateEffort(sessionId, decision.effort, Date.now())
    if (gated.held) {
      note(`hold ${gated.effort} (want ${decision.effort}, reason=${decision.reason})`)
      count(decision, true)
      persist()
      return
    }
    count(decision, false)
    applyEffort(agent, gated.effort, settings.min, settings.max, `inbox:${String(message && message.id)}`)
  })

  // 观测：回合真正开始时记录实际档位，作为"确实生效"的证据。
  ctx.on('session/event', (session, event) => {
    if (!event || event.type !== 'turn/start') return
    const agent = agents.get(session.id)
    const turn = event.data && event.data.turn !== undefined ? event.data.turn : event.turn
    if (!agent) {
      // 说明这个会话没有登记过：只记一行诊断，避免每回合静默失明。
      note(`turn ${String(turn)} observer skipped: session ${session.id} not registered`)
      return
    }
    try {
      const current = agent.model.current()
      note(`turn ${String(turn)} effective ${current && current.reasoningEffort ? current.reasoningEffort : 'adapter default'}`)
    } catch (error) {
      note(`turn ${String(turn)} read failed: ${String(error)}`)
    }
  })

  // 版本号从 package.json 同目录读取，避免日志里的自称和实际版本对不上。
  let bootVersion = 'unknown'
  try {
      // fileURLToPath 能处理 Windows 盘符与百分号转义；之前手撸 pathname，遇到空格目录就失败。
      const here = path.dirname(fileURLToPath(import.meta.url))
      const pkg = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))
    bootVersion = pkg.version || 'unknown'
  } catch (error) {
    bootVersion = 'unknown'
  }
  note(`boot v${bootVersion} settings=${JSON.stringify(settings)} state=${JSON.stringify({ global: state.global, sessions: Object.keys(state.sessions).length })}`)
}






