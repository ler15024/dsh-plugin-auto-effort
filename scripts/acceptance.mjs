// 一键验收：把真机验收的所有判据合成一条命令。
// 只读，不修改插件或状态。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const dir = path.join(os.homedir(), 'AppData', 'Local', 'dsh-auto-effort')
const logFile = path.join(dir, 'activity.log')
const stateFile = path.join(dir, 'state.json')

const results = []
const check = (group, name, ok, detail) => results.push({ group, name, ok, detail })

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))
const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : ''
const lines = log.trim().split('\n')

// 最近一次启动之后的内容
let bootIndex = -1
for (let i = lines.length - 1; i >= 0; i -= 1) {
  if (/\sboot v/.test(lines[i])) { bootIndex = i; break }
}
const sinceBoot = bootIndex >= 0 ? lines.slice(bootIndex) : []
const bootLine = bootIndex >= 0 ? lines[bootIndex] : ''

// 1. 启动版本
const versionHit = /boot (v[\w.\-]+)/.exec(bootLine)
check('启动', '找到启动记录', Boolean(bootLine), bootLine.slice(0, 90))
check('启动', '版本等于 package.json', Boolean(versionHit && versionHit[1] === 'v' + pkg.version), (versionHit ? versionHit[1] : 'unknown') + ' vs v' + pkg.version)

// 2. 远程接口
const reg = sinceBoot.map((l) => /remote registered: autoEffort\/\{(.+)\}/.exec(l)).filter(Boolean).pop()
const methods = reg ? reg[1].split(',') : []
const required = ['getMode', 'status', 'metrics', 'evaluate', 'explainDecision', 'exportPolicy', 'importPolicy', 'setMode', 'setPolicy', 'setThresholds', 'recordOutcome']
const missing = required.filter((m) => !methods.includes(m))
check('接口', '11 个方法齐全', missing.length === 0, missing.length ? '缺 ' + missing.join(',') : methods.length + ' 个')

// 3. 状态
let state = null
try { state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) } catch (e) {}
check('状态', '版本为 2', Boolean(state && state.version === 2), state ? String(state.version) : '不可读')
check('状态', '含 metrics', Boolean(state && state.metrics && state.metrics.decisions), JSON.stringify(state && state.metrics && state.metrics.decisions))
check('状态', '含按工作流统计', Boolean(state && state.metrics && state.metrics.byWorkflow), JSON.stringify(state && state.metrics && state.metrics.byWorkflow))
const caps = state ? Object.keys(state.capabilities || {}) : []
check('状态', '能力表有记录', caps.length > 0, caps.join(', '))
const tasks = state ? Object.values(state.tasks || {}) : []
check('状态', '任务含类型/工作流', tasks.some((t) => t && t.type && t.workflow), tasks.length + ' 条任务')

// 4. 调度真实生效
const decisions = sinceBoot.filter((l) => /accepted|keep /.test(l)).length
check('调度', '本轮有决策记录', decisions > 0, decisions + ' 条')
const disposed = sinceBoot.filter((l) => /agent disposed, skip/.test(l)).length
check('调度', '没有误判已销毁', disposed === 0, disposed === 0 ? '干净' : disposed + ' 次（恢复会话未登记）')
const effective = sinceBoot.filter((l) => /effective /.test(l)).length
check('调度', '有 turn effective 观测', effective > 0, effective + ' 条')

// 5. 插件自身
check('插件', '启动后无 provide 报错', !sinceBoot.some((l) => /provide failed/.test(l)), '已检查')
check('插件', '无注册失败', !sinceBoot.some((l) => /register failed/.test(l)), '已检查')

// 输出
let group = ''
let failed = 0
for (const item of results) {
  if (item.group !== group) { group = item.group; console.log(`\n[${group}]`) }
  if (!item.ok) failed += 1
  console.log(`${item.ok ? 'ok  ' : 'FAIL'} ${item.name}${item.detail ? ' — ' + item.detail : ''}`)
}
console.log(failed === 0 ? `\n验收通过（${results.length} 项）` : `\n${failed}/${results.length} 项未通过`)
process.exit(failed === 0 ? 0 : 1)
