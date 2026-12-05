// 安装自检：不启动宿主，静态确认这份包符合 DSH 的插件契约。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const checks = []
const check = (name, ok, detail) => checks.push({ name, ok, detail })

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''))
check('包名正确', pkg.name === '@local/dsh-auto-effort', pkg.name)
check('有版本号', /^\d+\.\d+\.\d+/.test(pkg.version), pkg.version)
check('导出宿主入口', pkg.exports && pkg.exports['.'] === './index.js', String(pkg.exports && pkg.exports['.']))
check('导出客户端入口', pkg.exports && pkg.exports['./client'] === './client.js', String(pkg.exports && pkg.exports['./client']))
check('声明客户端平台', Boolean(pkg.dsh && pkg.dsh.client && pkg.dsh.client.platform === 'web'), JSON.stringify(pkg.dsh && pkg.dsh.client))
check('bundle patch 存在', Boolean(pkg.dsh && pkg.dsh.bundle && fs.existsSync(path.join(root, pkg.dsh.bundle.patch))), pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch)
check('发布包含 lib', Array.isArray(pkg.files) && pkg.files.includes('lib/'), JSON.stringify(pkg.files))

// 宿主入口导出
const mod = await import(pathToFileURL(path.join(root, 'index.js')).href)
check('导出 apply', typeof mod.apply === 'function')
check('导出 name', typeof mod.name === 'string', mod.name)
check('导出 inject', Array.isArray(mod.inject))

// 客户端入口
const clientSource = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
check('客户端走模块加载器', clientSource.includes('__ModuleLoader__.load'))
check('客户端 id 与包名一致', clientSource.includes(`id: '${pkg.name}'`))

// 补丁文件
const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
check('补丁含插件 id', patch.includes('id: auto-effort'))
check('补丁含包名', patch.includes(pkg.name))
check('补丁含开关', patch.includes('enabled:'))

// 国际化
for (const file of fs.readdirSync(path.join(root, 'locale'))) {
  if (!file.endsWith('.json')) continue
  try {
    JSON.parse(fs.readFileSync(path.join(root, 'locale', file), 'utf8'))
    check('locale 合法：' + file, true)
  } catch (error) {
    check('locale 合法：' + file, false, String(error.message))
  }
}

// lib 可加载
for (const file of fs.readdirSync(path.join(root, 'lib'))) {
  if (!file.endsWith('.js')) continue
  try {
    await import(pathToFileURL(path.join(root, 'lib', file)).href)
    check('模块可加载：lib/' + file, true)
  } catch (error) {
    check('模块可加载：lib/' + file, false, String(error.message))
  }
}

// 安装位置（Windows junction）
const installed = path.join(os.homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', '@local', 'dsh-auto-effort')
if (fs.existsSync(installed)) {
  const real = fs.realpathSync(installed)
  check('安装指向本目录', path.resolve(real).toLowerCase() === path.resolve(root).toLowerCase(), real)
} else {
  check('安装存在', false, installed)
}

for (const item of checks) {
  console.log(`${item.ok ? 'ok  ' : 'FAIL'} ${item.name}${item.detail ? ' — ' + item.detail : ''}`)
}
const failed = checks.filter((c) => !c.ok).length
console.log(failed === 0 ? `\n安装自检通过（${checks.length} 项）` : `\n${failed} 项未通过`)
process.exit(failed === 0 ? 0 : 1)
