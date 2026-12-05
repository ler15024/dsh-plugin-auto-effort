# 架构

## 调度点

DSH 在步骤准备前就捕获本步的推理强度，`agent/pre-step` 之后再改会被拒绝；
`turn/start` 的会话监听运行在 append 发布过程中，此时 `select()` 会撞上重入检查。

因此唯一安全且够早的时机是 **`agent/inbox/inserted`**：消息刚进收件箱，还没有任何追加在发布。
`session/event` 的 `turn/start` 只用来观测实际生效的档位，不做任何写入。

**粒度限制（如实记录）：** 每个回合最多调整一次。同一个回合内的多次 API 请求共用这一档。

## 模块

```
index.js            宿主接线：事件、远程接口、日志
lib/store.js        状态结构、迁移、原子写入、三级解析
lib/features.js     特征提取（长度 / 续作 / 任务动词 / 产出字数 / 附件）
lib/scheduler.js    纯函数决策（四段阶梯 + 覆盖规则 + 夹取）
client.js           输入框旁控件与阈值面板
test/               回归测试（不依赖真实宿主）
```

## 决策流程

```
inbox 插入
  → 聚合本轮待处理消息（去重）
  → 解析生效模式（会话 > 工作区 > 全局）
  → 手动 → 记录并跳过
  → 特征提取
  → 生效阈值 + 任务上下文
  → decide(): 阶梯 → 续作继承 → 重活/轻活动词 → 产出字数 → 附件 → 失败升级 → 策略偏向 → 夹取
  → 候选档位（仅 [min,max]）
  → agent.model.select()
  → 记录决策与证据
```

## 状态

```json
{
  "version": 2,
  "global": { "mode": "auto" },
  "workspaces": { "D:\\p": { "mode": "manual" } },
  "sessions": { "session-x": { "mode": "auto" } },
  "tasks": { "session-x": { "active": true, "phase": "implementation", "lastEffort": "high", "failureStreak": 0 } },
  "thresholds": {
    "global": { "offTo": 20, "lowTo": 400, "highTo": 1500 },
    "workspaces": {}, "sessions": {}
  }
}
```

## 远程接口

| 方法 | 作用 |
| --- | --- |
| `autoEffort/status` | 生效模式、阈值、来源、实际档位、最近决策 |
| `autoEffort/evaluate` | 纯试算，不写状态 |
| `autoEffort/setMode` | 写入某层模式 |
| `autoEffort/setThresholds` | 写入某层三个切点 |
| `autoEffort/recordOutcome` | 外部回传任务结果，驱动升/降档 |
| `autoEffort/getMode` | 兼容旧接口，返回全局模式 |

## 已知限制

- 无法从宿主可靠获知「任务是否真的完成」，`failureStreak` 只能靠 `recordOutcome` 或后续模块回传。
- 模型支持哪些档位没有公开查询接口，只能在 `select()` 失败后逐级回退。
- 附件只读元数据，不解析正文。
- 回合内无法二次调度。
