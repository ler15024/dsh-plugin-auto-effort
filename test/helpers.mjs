// 测试脚手架：隔离状态目录、假宿主 context、假 agent。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

/** 每个测试用独立目录，避免读到真实用户状态。 */
export function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-effort-test-'))
  process.env.DSH_AUTO_EFFORT_LOG = path.join(dir, 'activity.log')
  return {
    dir,
    cleanup() {
      try { fs.rmSync(dir, { recursive: true, force: true }) } catch (e) {}
    },
  }
}

/** 加载插件并挂到假 ctx 上。 */
export async function newHost(config = {}) {
  const moduleUrl = new URL('../index.js', import.meta.url).href
  const mod = await import(moduleUrl)
  const handlers = {}
  let provided = null
  const ctx = {
    on(name, fn) { handlers[name] = fn },
    logger: { info() {}, warn() {} },
    provide(name2, api) { provided = api },
    inject(_names, cb) {
      try { cb({ typert: { register() {} } }) } catch (e) {}
    },
  }
  mod.apply(ctx, config)
  return {
    handlers,
    api: provided,
    module: mod,
    emit(name, payload) { if (handlers[name]) handlers[name](payload) },
    state(name, payload) { if (handlers[name]) handlers[name](payload, payload) },
  }
}

/** 假会话：记录 select 调用，可配置异步/拒绝。 */
export function makeAgent(id, cwd, options = {}) {
  const calls = []
  let effort = options.effort || 'low'
  const agent = {
    session: { id, header: { cwd } },
    inbox: { nextTurn: options.pending || [] },
    model: {
      current: () => ({ provider: 'test', model: 'test-model', reasoningEffort: effort }),
      select: (selection) => {
        calls.push(selection.reasoningEffort)
        if (options.reject && options.reject.includes(selection.reasoningEffort)) {
          throw new Error(`${selection.reasoningEffort} unsupported`)
        }
        effort = selection.reasoningEffort
        if (options.async) return Promise.resolve()
        return undefined
      },
    },
  }
  return { agent, calls, get effort() { return effort } }
}

/** 断言小工具。 */
export function createChecker() {
  let failures = 0
  return {
    check(label, actual, expected) {
      const ok = JSON.stringify(actual) === JSON.stringify(expected)
      if (!ok) failures += 1
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (期望 ${JSON.stringify(expected)})`}`)
    },
    done() {
      console.log(failures === 0 ? '\n全部通过' : `\n${failures} 项失败`)
      return failures === 0
    },
  }
}
