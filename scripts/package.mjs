// 打包成可携带的插件 ZIP（用于备份、跨设备迁移或交给他人导入）。
// 只打包源码与文档，不含 node_modules / .git / dist。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))
const dist = path.join(root, 'dist')
fs.mkdirSync(dist, { recursive: true })
const target = path.join(dist, `dsh-auto-effort-${pkg.version}.zip`)
if (fs.existsSync(target)) fs.rmSync(target)

const include = ['index.js', 'client.js', 'cordis.patch.yml', 'package.json', 'README.md', 'CHANGELOG.md', 'icon.svg', 'lib', 'docs', 'scripts', 'test', 'locale']
const selected = include.map((name) => path.join(root, name)).filter((p) => fs.existsSync(p))

const psTarget = target.replace(/'/g, "''")
const psSources = selected.map((p) => `'${p.replace(/'/g, "''")}'`).join(',')

const command = [
  `$ErrorActionPreference = 'Stop'`,
  `Compress-Archive -Path ${psSources} -DestinationPath '${psTarget}' -CompressionLevel Optimal`,
  `(Get-Item '${psTarget}').Length`,
].join('; ')

try {
  const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8' })
  const bytes = Number(output.trim().split(/\r?\n/).pop())
  console.log(`已生成 ${path.relative(root, target)}（${(bytes / 1024).toFixed(1)} KB）`)
  console.log('包含：', selected.map((p) => path.relative(root, p)).join(', '))
} catch (error) {
  console.error('打包失败：', String(error && error.message ? error.message : error))
  process.exit(1)
}

