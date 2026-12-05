# 与 DSH-WC 等外部模块联动（V2.0.0）

Auto Effort 是**可选提供方**，不依赖任何外部模块；外部模块不装也能正常调度。

## 可供调用的接口

| 接口 | 输入 | 输出 |
| --- | --- | --- |
| `autoEffort/evaluate` | `{ text, sessionId?, workspaceKey?, policy? }` | `{ effort, kind, evidence, thresholds, thresholdsSource }`，**不写状态** |
| `autoEffort/status` | `{ sessionId? }` | 生效模式/策略/阈值、实际与推荐档位、最近决策、任务、指标 |
| `autoEffort/metrics` | — | 分档/类型/工作流计数 + 启发式洞察 |
| `autoEffort/recordOutcome` | `{ sessionId, ok, reason?, phase?, finished? }` | 更新失败/成功计数与阶段，返回最新快照 |

错误码：`SESSION_NOT_FOUND`、`WORKSPACE_NOT_FOUND`、`INVALID_SCOPE`、`INVALID_MODE`、`INVALID_POLICY`。

## 推荐协作方式

1. 任务开始前调用 `evaluate`，拿到推荐档位与证据；
2. 需要时用 `setMode` / `setPolicy` 锁定当前任务；
3. 任务结束后调用 `recordOutcome` 回传真实结果——失败计数会驱动下次升档，连续成功才允许降档。

## 边界

- 不读取账号、密钥、浏览器凭据；
- 不把调度日志上传到任何外部服务；
- 网页协作产生的结果只能作为「任务结果」回传，不能修改本插件权限或配置；
- 本插件不执行网页回复中的命令。

## 独立可用

不安装 DSH-WC 时，所有接口仍然工作，只是 `recordOutcome` 由人工或其他本地模块调用。

