// 一次跑完全部测试，汇总退出码。
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const testDir = path.join(here, '..', 'test')
const files = fs.readdirSync(testDir).filter((name) => name.endsWith('.test.mjs')).sort()

let failed = 0
for (const file of files) {
  const result = spawnSync(process.execPath, [path.join(testDir, file)], { stdio: 'inherit' })
  if (result.status !== 0) {
    failed += 1
    console.log(`FAIL ${file}`)
  } else {
    console.log(`PASS ${file}`)
  }
}

console.log(failed === 0 ? `\n${files.length} 个测试文件全部通过` : `\n${failed} 个测试文件失败`)
process.exit(failed === 0 ? 0 : 1)
