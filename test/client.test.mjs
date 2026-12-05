// V1.9.0：客户端静态契约检查。不做浏览器渲染，只保证关键结构与回归点没被改坏。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createChecker } from './helpers.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const source = fs.readFileSync(path.join(here, '..', 'client.js'), 'utf8')
const c = createChecker()

c.check('注册到输入框右侧槽位', source.includes("'conversation.input.right'"), true)
c.check('模块 id 正确', source.includes("@local/dsh-auto-effort"), true)
c.check('调用 status', source.includes("call('status'"), true)
c.check('调用 setMode', source.includes("call('setMode'"), true)
c.check('调用 setPolicy', source.includes("call('setPolicy'"), true)
c.check('调用 setThresholds', source.includes("call('setThresholds'"), true)
c.check('调用 exportPolicy', source.includes("call('exportPolicy'"), true)
c.check('调用 importPolicy', source.includes("call('importPolicy'"), true)
c.check('有配置搬运入口', source.includes('导出配置') && source.includes('导入配置'), true)
c.check('任务试算入口', source.includes('任务试算') && source.includes("call('evaluate'"), true)

// 回归：面板曾用 fixed 定位被容器裁掉
c.check('面板不用 fixed 定位', source.includes('position:fixed'), false)
c.check('面板用绝对定位', source.includes('position:absolute'), true)

c.check('禁用态有文案', source.includes('已禁用'), true)
c.check('决策解释区块存在', source.includes('decisionBlock'), true)
c.check('页面隐藏时跳过轮询', source.includes('document.hidden'), true)
c.check('监听 visibilitychange', source.includes('visibilitychange'), true)
c.check('三档策略文案', source.includes('经济') && source.includes('均衡') && source.includes('质量'), true)
c.check('作用域文案', source.includes('全局') && source.includes('工作区') && source.includes('对话'), true)

process.exit(c.done() ? 0 : 1)


