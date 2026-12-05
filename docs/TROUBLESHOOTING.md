# 排障

## 胶囊没出现

1. 插件是否启用：`status.enabled` 为 `false` 时显示「已禁用」
2. 是否重启过宿主：客户端 bundle 在页面加载时取，宿主代码要重启
3. 控制台是否有 `auto-effort: connection rpc unavailable`

## 档位不动

按顺序查：

| 可能原因 | 怎么确认 |
| --- | --- |
| 手动模式 | `status.mode` 为 `manual` |
| 被迟滞挡住 | 日志有 `hold X (want Y, reason=...)` |
| 被 min/max 夹住 | `status.limits` 与决策证据里的「被上下限夹到」 |
| 模型不支持 | 日志 `rejected max: ...`，或 `modelCapability.rejected` |
| 分类判成机械任务 | `status.decision.kind.type` 为 `DETERMINISTIC_EXECUTION` |

## 会话找不到

`status.error = SESSION_NOT_FOUND` 表示这个 sessionId 当前没有活跃 Agent。
不会回落到别的会话，这是有意设计（AE-002）。

## 状态文件损坏

启动日志会出现 `state corrupted: ... (moved to state.corrupt-xxx.json)`，插件回落到默认值。
旧文件保留在 `%LOCALAPPDATA%\dsh-auto-effort\` 下，可人工检查。

## 日志在哪

```
%LOCALAPPDATA%\dsh-auto-effort\activity.log
```

关键行：

- `boot v2.x settings=...` — 启动版本与配置
- `remote registered: ...` — 接口是否注册成功
- `inbox:<id> <effort> (<reason>) chars= N msgs= N` — 决策
- `turn N effective <effort>` — 回合实际生效档位
- `hold ...` — 被迟滞挡下
- `rejected ...` / `skip ...` — 模型不支持

## 一键自检

```bash
node scripts/verify-runtime.mjs   # 启动版本、接口注册、状态版本、报错
node scripts/verify-state.mjs <目录> [--write]  # 状态迁移
```
