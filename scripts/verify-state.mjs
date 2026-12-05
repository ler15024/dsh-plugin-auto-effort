// 校验一个状态目录能否被安全读取/迁移/解析；不修改真实目录，除非显式 --write。
import fs from 'node:fs'
import path from 'node:path'
import { loadState, saveState, resolveMode, resolveThresholds } from '../lib/store.js'

const dir = process.argv[2]
if (!dir) {
  console.log('用法: node scripts/verify-state.mjs <状态目录> [--write]')
  process.exit(2)
}

const loaded = loadState(dir)
const state = loaded.state
console.log('warning   :', loaded.warning)
console.log('version   :', state.version)
console.log('global    :', JSON.stringify(state.global))
console.log('thresholds:', JSON.stringify(state.thresholds.global))
console.log('sessions  :', Object.keys(state.sessions).length)
console.log('workspaces:', Object.keys(state.workspaces).length)

const noCtx = resolveMode(state, null, '')
console.log('mode(no ctx)      :', JSON.stringify(noCtx))
const first = Object.keys(state.sessions)[0]
if (first) {
  console.log('mode(' + first + ')     :', JSON.stringify(resolveMode(state, first, '')))
  console.log('thresholds(session):', JSON.stringify(resolveThresholds(state, first, '')))
}

if (process.argv.includes('--write')) {
  saveState(dir, state)
  const written = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'))
  console.log('written version   :', written.version)
} else {
  console.log('(未写入；加 --write 才会迁移落盘)')
}
