# 兼容性

## 宿主

| 项 | 要求 |
| --- | --- |
| DSH | 使用 `agent/inbox/inserted`、`agent.model.{current,select}`、`session/event` 的版本 |
| Cordis | `^4.0.1`（peerDependency） |
| Node | ≥ 18（用到 `??`、可选链、ESM） |

## 已验证的契约

- `agent.model.current()` → `{ provider, model, reasoningEffort }`
- `agent.model.select({ provider, model, reasoningEffort })` → 本版本同步返回；代码兼容 Promise
- `agent.inbox.nextTurn` → 本轮待处理消息数组
- `session/event` 的 `turn/start` → 只用于观测
- `agent/created` / `agent/disposed`

## 未验证 / 不假设

- `reasoningEffort` 之外的推理控制参数（如 thinking budget）
- 每请求级钩子：当前不存在，因此粒度只有每回合一次
- token usage 字段：未在任何可确认的契约里出现，相关功能标记 BLOCKED

## 模型能力

不主动探测。只在 `select()` 成功/失败时记录，未知模型按「未验证」处理，首次失败后回退一档并记住。
如果模型完全不支持 `reasoningEffort`，第一次调用会抛错，插件回退到 `off` 并在日志中记录 `rejected`。

## 状态兼容

- `version: 2` 为当前结构；V1 状态在启动时自动迁移并落盘
- 损坏文件会被隔离成 `state.corrupt-<时间戳>.json`，不让坏状态扩大自动权限
- 未知字段在读取时被忽略，不会导致启动失败
