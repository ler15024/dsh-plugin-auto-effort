// AE-008 / AE-009：状态版本迁移、原子写入、损坏隔离、三级阈值。
import fs from 'node:fs'
import path from 'node:path'
import { sandbox, newHost, makeAgent, createChecker } from './helpers.mjs'

const c = createChecker()

// 1. V1 迁移
{
  const box = sandbox()
  fs.writeFileSync(path.join(box.dir, 'state.json'), JSON.stringify({
    global: 'manual',
    workspaces: { 'D:\\w': 'auto' },
    sessions: { s1: 'manual' },
    thresholds: { offTo: 5, lowTo: 80, highTo: 400 },
  }), 'utf8')
  const host = await newHost({})
  const status = await host.api.status({})
  c.check('V1 全局模式迁移', status.mode, 'manual')
  c.check('V1 阈值迁移', status.thresholds, { offTo: 5, lowTo: 80, highTo: 400 })
  c.check('迁移后版本为 2', JSON.parse(fs.readFileSync(path.join(box.dir, 'state.json'), 'utf8')).version, 2)
  box.cleanup()
}

// 2. 原子写入 + 备份
{
  const box = sandbox()
  const host = await newHost({})
  const a = makeAgent('s1', 'D:\\w')
  host.emit('agent/created', { agent: a.agent })
  await host.api.setMode({ scope: 'global', mode: 'manual' })
  c.check('写入后存在 backup', fs.existsSync(path.join(box.dir, 'state.backup.json')), false) // 首次写入时主文件还不存在
  await host.api.setMode({ scope: 'global', mode: 'auto' })
  c.check('第二次写入产生 backup', fs.existsSync(path.join(box.dir, 'state.backup.json')), true)
  c.check('没有遗留临时文件', fs.readdirSync(box.dir).filter((n) => n.startsWith('state.tmp-')).length, 0)
  box.cleanup()
}

// 3. 损坏文件隔离
{
  const box = sandbox()
  fs.writeFileSync(path.join(box.dir, 'state.json'), '{ this is not json', 'utf8')
  const host = await newHost({})
  const status = await host.api.status({})
  c.check('损坏后回落到默认状态', status.mode, 'auto')
  c.check('损坏提示出现在 boot', /corrupted/.test(status.boot.migrated || ''), true)
  c.check('损坏文件已改名留档', fs.readdirSync(box.dir).some((n) => n.startsWith('state.corrupt-')), true)
  box.cleanup()
}

// 4. 三级阈值解析
{
  const box = sandbox()
  const host = await newHost({})
  const a = makeAgent('s1', 'D:\\w')
  host.emit('agent/created', { agent: a.agent })

  await host.api.setThresholds({ scope: 'workspace', workspaceKey: 'D:\\w', offTo: 5, lowTo: 80, highTo: 400 })
  c.check('工作区阈值生效', (await host.api.status({ sessionId: 's1' })).thresholds, { offTo: 5, lowTo: 80, highTo: 400 })
  await host.api.setThresholds({ scope: 'session', sessionId: 's1', offTo: 2, lowTo: 30, highTo: 120 })
  c.check('会话阈值优先', (await host.api.status({ sessionId: 's1' })).thresholds, { offTo: 2, lowTo: 30, highTo: 120 })
  c.check('全局阈值未变', (await host.api.status({})).thresholds, { offTo: 20, lowTo: 400, highTo: 1500 })
  box.cleanup()
}

process.exit(c.done() ? 0 : 1)

