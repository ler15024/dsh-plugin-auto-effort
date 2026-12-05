// 重启后自检：确认新版宿主真的加载了，而不是只看文件修改时间。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const dir = path.join(os.homedir(), 'AppData', 'Local', 'dsh-auto-effort')
const logFile = path.join(dir, 'activity.log')
const stateFile = path.join(dir, 'state.json')

const checks = []
function check(name, ok, detail) {
  checks.push({ name, ok, detail })
}

// 1. 日志里最近一次 boot 的版本
let bootLine = null
try {
  const lines = fs.readFileSync(logFile, 'utf8').trim().split('\n')
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i].includes('boot ')) { bootLine = lines[i]; break }
  }
} catch (error) {
  check('日志存在', false, String(error.message))
}
if (bootLine) {
  const version = /boot (v[\w.\-]+)/.exec(bootLine)
  check('找到启动记录', true, bootLine.slice(0, 120))
  check('启动版本是 2.x', Boolean(version && version[1].startsWith('v2')), version ? version[1] : 'unknown')
  let pkgVersion = null
  try {
    pkgVersion = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8').replace(/^\uFEFF/, '')).version
  } catch (error) {
    pkgVersion = null
  }
  check('启动版本与 package.json 一致', Boolean(version && pkgVersion && version[1].slice(1) === pkgVersion), (version ? version[1] : 'unknown') + ' vs ' + pkgVersion)
}

// 2. 远程接口注册：读实际注册的那一行，按方法数判断，不写死字符串。
let registeredList = null
try {
  const lines = fs.readFileSync(logFile, 'utf8').trim().split('\n')
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const hit = /remote registered: autoEffort\/\{(.+)\}/.exec(lines[i])
    if (hit) { registeredList = hit[1].split(','); break }
  }
} catch (e) {}
const REQUIRED = ['status', 'evaluate', 'setMode', 'setThresholds']
const missing = registeredList === null ? REQUIRED : REQUIRED.filter((name) => !registeredList.includes(name))
check('远程接口已注册', registeredList !== null, registeredList ? '实际 ' + registeredList.length + ' 个：' + registeredList.join(', ') : '没有注册记录')
check('关键方法齐全', missing.length === 0, missing.length === 0 ? '全部存在' : '缺少 ' + missing.join(', '))

// 3. 状态版本
try {
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  check('状态版本为 2', state.version === 2, 'version=' + state.version)
  check('状态含 metrics', Boolean(state.metrics), JSON.stringify(state.metrics && state.metrics.decisions))
  check('状态含 capabilities', Boolean(state.capabilities), Object.keys(state.capabilities || {}).join(', ') || '空')
  // 标签可能滞后，但状态是代码写出来的：有这些字段就说明运行的是 V1.6 / V1.7 之后的实现。
  check('证据：按工作流统计存在', Boolean(state.metrics && state.metrics.byWorkflow), JSON.stringify(state.metrics && state.metrics.byWorkflow))
  const capModels = Object.keys(state.capabilities || {})
  check('证据：能力表有模型记录', capModels.length > 0, capModels.join(', ') || '空')
  const supported = capModels.map((m) => (state.capabilities[m].supported || []).join('/')).join(' | ')
  check('证据：能力表记录了支持档位', supported.length > 0, supported)
} catch (error) {
  check('状态文件可读', false, String(error.message))
}

// 4. 是否还有旧的 provide 报错
try {
  const text = fs.readFileSync(logFile, 'utf8')
  const lastBootIndex = text.lastIndexOf('boot v')
  const tail = lastBootIndex >= 0 ? text.slice(lastBootIndex) : text
  check('启动后无 provide 报错', !tail.includes('provide failed'), tail.includes('provide failed') ? '仍有报错' : '干净')
} catch (e) {}

for (const c of checks) {
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? ' — ' + c.detail : ''}`)
}
const failed = checks.filter((c) => !c.ok).length
console.log(failed === 0 ? '\n运行时自检通过' : `\n${failed} 项未通过`)
process.exit(failed === 0 ? 0 : 1)


