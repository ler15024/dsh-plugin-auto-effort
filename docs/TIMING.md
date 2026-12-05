# 宿主事件时序（V1.3.1）

本文件记录**从宿主源码与实际运行日志确认**的事实，不是推测。

## 为什么在 inbox 插入时调度

| 时机 | 能否改档 | 依据 |
| --- | --- | --- |
| `agent/pre-step` | 否 | 步骤准备前已经捕获本步强度，之后修改被拒绝 |
| `turn/start`（session/event） | 否 | 监听运行在 append 发布过程中，`select()` 触发 `session append cannot reenter` |
| `agent/inbox/inserted` | 是 | 消息刚入收件箱，没有任何 append 在发布，`select()` 安全 |

实际日志也印证：`inbox:... accepted high` 之后一行的 `turn N effective high` 与之一致。

## 可确认的契约

| 接口 | 用途 | 备注 |
| --- | --- | --- |
| `agent.model.current()` | 读当前 provider/model/reasoningEffort | 读失败要兜住 |
| `agent.model.select({provider, model, reasoningEffort})` | 改强度 | 本版本同步返回；代码同时兼容 Promise |
| `agent.inbox.nextTurn` | 本轮待处理消息 | 已按 id 去重后再聚合 |
| `agent/created` / `agent/disposed` | 生命周期 | 销毁后清理引用与决策版本 |
| `session/event` `turn/start` | 观测实际档位 | 只读，不写入 |

## 粒度

**Level 1（当前）**：每回合一次。同一回合内的多次模型请求共用这一档。
Level 2（每阶段）与 Level 3（每次请求）需要宿主暴露更细的钩子；当前版本没有可用接口，因此**不实现、也不声称实现**。

## 竞态

- 全局 `opSeq` 决策版本号：Agent 销毁或产生新决策后，旧的异步回调直接丢弃。
- 迟滞：降档默认冷却 90 秒，升档不延迟；显式指令不受冷却限制。
- 同一决策重复触发时只在日志里记 `keep`，不重复调用 `select()`。

## 能力探测

模型支持哪些档位没有查询接口。做法是：候选档位只在 `[min, max]` 内逐级下降，`select()` 抛错就换下一档；全部失败时记录 `give up`，不改写用户配置。
