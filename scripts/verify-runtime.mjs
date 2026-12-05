// 重启后自检：确认新版宿主真的加载了，而不是只看文件修改时间。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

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
}

// 2. 远程接口注册
let registered = false
try {
  registered = fs.readFileSync(logFile, 'utf8').includes('remote registered: autoEffort/{getMode,status,metrics,evaluate,setMode,setPolicy,setThresholds,recordOutcome}')
} catch (e) {}
check('远程接口已注册', registered, registered ? '包含全部 8 个方法' : '日志里没找到完整注册行')

// 3. 状态版本
try {
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  check('状态版本为 2', state.version === 2, 'version=' + state.version)
  check('状态含 metrics', Boolean(state.metrics), JSON.stringify(state.metrics && state.metrics.decisions))
  check('状态含 capabilities', Boolean(state.capabilities), Object.keys(state.capabilities || {}).join(', ') || '空')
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
