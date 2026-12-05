// 生成单文件源码 bundle（Markdown），便于整体审阅或交给别处导入。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))
const dist = path.join(root, 'dist')
fs.mkdirSync(dist, { recursive: true })
const target = path.join(dist, `dsh-auto-effort-${pkg.version}-bundle.md`)

const files = [
  'package.json', 'cordis.patch.yml', 'index.js', 'client.js',
  'lib/store.js', 'lib/features.js', 'lib/classify.js', 'lib/scheduler.js', 'lib/workflow.js', 'lib/insights.js',
  'scripts/test.mjs', 'scripts/bench.mjs', 'scripts/verify-runtime.mjs', 'scripts/verify-state.mjs',
  'README.md', 'CHANGELOG.md',
]

const parts = [
  `# ${pkg.name} ${pkg.version} — 源码 bundle`,
  '',
  `生成时间：${new Date().toISOString()}`,
  '',
  `文件数：${files.length}`,
  '',
]

for (const file of files) {
  const full = path.join(root, file)
  if (!fs.existsSync(full)) continue
  const text = fs.readFileSync(full, 'utf8')
  const lang = file.endsWith('.js') || file.endsWith('.mjs') ? 'js' : file.endsWith('.json') ? 'json' : file.endsWith('.yml') ? 'yaml' : 'markdown'
  parts.push(`## ${file}`, '', '```' + lang, text.replace(/```/g, '``\u200b`'), '```', '')
}

fs.writeFileSync(target, parts.join('\n'), 'utf8')
console.log(`已生成 ${path.relative(root, target)}（${(fs.statSync(target).size / 1024).toFixed(1)} KB）`)

