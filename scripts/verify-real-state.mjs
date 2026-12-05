// 重启前预检：用真实 state.json 的副本跑一遍新宿主，确认迁移与启动不会炸。
// 不修改用户真实状态。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const realDir = path.join(os.homedir(), 'AppData', 'Local', 'dsh-auto-effort')
const realState = path.join(realDir, 'state.json')

if (!fs.existsSync(realState)) {
  console.log('没有真实状态文件，跳过（首次安装属于正常情况）')
  process.exit(0)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-effort-real-'))
fs.copyFileSync(realState, path.join(tmp, 'state.json'))
process.env.DSH_AUTO_EFFORT_LOG = path.join(tmp, 'activity.log')

const { apply } = await import(pathToFileURL(path.join(here, '..', 'index.js')).href)
const handlers = {}
let api = null
const ctx = {
  on(name, fn) { handlers[name] = fn },
  logger: { info() {}, warn() {} },
  provide(name, value) { api = value },
  inject(_names, cb) { try { cb({ typert: { register() {} } }) } catch (e) {} },
}

apply(ctx, {})

let failures = 0
function check(label, ok, detail) {
  if (!ok) failures += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail !== undefined ? ' — ' + detail : ''}`)
}

const status = await api.status({})
check('启动后可读状态', status && typeof status === 'object', status && status.error)
check('全局模式被保留或回落到 auto', ['auto', 'manual'].includes(status.mode), status.mode)
check('阈值结构完整', Boolean(status.thresholds && typeof status.thresholds.offTo === 'number'), JSON.stringify(status.thresholds))
check('指标容器存在', Boolean(status.metrics && status.metrics.decisions), JSON.stringify(status.metrics && status.metrics.decisions))
check('能力表是对象', status.modelCapability !== undefined, JSON.stringify(status.modelCapability))
check('启动日志无报错', !fs.readFileSync(path.join(tmp, 'activity.log'), 'utf8').includes('failed'), '已检查')

// 模拟一条决策，确认事件链路在真实状态上也能跑
const agent = {
  session: { id: 'probe-session', header: { cwd: 'D:\\probe' } },
  inbox: { nextTurn: [] },
  model: {
    current: () => ({ provider: 'probe', model: 'probe-model', reasoningEffort: 'low' }),
    select: (sel) => { agent.selected = sel.reasoningEffort },
  },
}
handlers['agent/created']({ agent })
handlers['agent/inbox/inserted']({ agent, message: { id: 'probe', content: [{ type: 'text', text: '设计一套完整的工程架构' }] } })
check('真实状态上仍能调度', agent.selected === 'high', agent.selected)

const written = JSON.parse(fs.readFileSync(path.join(tmp, 'state.json'), 'utf8'))
check('写回版本为 2', written.version === 2, written.version)
check('写回带 metrics', Boolean(written.metrics), 'ok')
check('写回带 capabilities', Boolean(written.capabilities), 'ok')

fs.rmSync(tmp, { recursive: true, force: true })
console.log(failures === 0 ? '\n真实状态预检通过' : `\n${failures} 项失败`)
process.exit(failures === 0 ? 0 : 1)

