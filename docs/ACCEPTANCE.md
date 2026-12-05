# 验收状态（截至 V2.0.0-rc.1）

状态词含义：

- `STATIC_PASS`：源码/语法层面检查通过
- `UNIT_TEST_PASS`：纯函数单测通过
- `MOCK_HOST_PASS`：用假宿主跑通事件链路
- `REAL_HOST_PASS`：真实 DSH 宿主验证通过
- `BLOCKED`：缺少必要契约或数据
- `NOT_RUN`：尚未执行

## 能力清单

| 验收项 | 状态 | 证据 |
| --- | --- | --- |
| 简单问题自动降档 | UNIT_TEST_PASS | scheduler / classify：问候 → off |
| 短指令继承复杂任务 | MOCK_HOST_PASS | inheritance：继续/修复保持 high |
| 长文本不必然最高 | UNIT_TEST_PASS | classify：超长总结封顶 high |
| 附件参与判断 | UNIT_TEST_PASS | features：≥3 附件升一档 |
| 多会话完全隔离 | MOCK_HOST_PASS | session-isolation：13 项 |
| 上下限被遵守 | UNIT_TEST_PASS | scheduler / hysteresis |
| 模型不兼容安全降级 | MOCK_HOST_PASS | capability：max 被拒 → high，并记住 |
| 连续失败调整算力 | MOCK_HOST_PASS | task-context：失败两次后续作升档 |
| 机械阶段降低思考 | UNIT_TEST_PASS | deterministic：运行测试 → off |
| 用户可随时手动接管 | MOCK_HOST_PASS | override：显式指令优先 |
| GUI 显示真实状态 | STATIC_PASS / NOT_RUN | client.js 已实现；真实界面未验收 |
| 决策可解释 | MOCK_HOST_PASS / STATIC_PASS | status.decision 带 kind/evidence；面板展示 |
| 真实 token 与费用 | BLOCKED | 宿主未暴露可确认的 usage 字段 |
| 成本对照实验 | BLOCKED | 依赖上一项 |
| 与 DSH-WC 可选联动 | STATIC_PASS | docs/INTEGRATION.md，接口已注册 |
| 插件自身开销 | UNIT_TEST_PASS | docs/BENCHMARK.md：P95 0.015 ms |
| 调度时机正确 | MOCK_HOST_PASS | event-timing：turn/start 不调用 select |
| 客户端契约 | STATIC_PASS | client.test.mjs：槽位/接口/禁用态/定位回归 |
| 稳定安装/升级/禁用/卸载 | NOT_RUN | 需重启宿主后验证 |
| 完整源码/测试/文档 | PASS | 16 个测试文件、5 份文档、CHANGELOG |

## 为什么还没有 REAL_HOST_PASS

宿主进程仍在运行 V1.1.0 的代码，重启会终止当前会话，因此这一步必须由用户触发。
重启后需要确认：

1. 启动日志出现 `remote registered: autoEffort/{getMode,status,metrics,evaluate,setMode,setPolicy,setThresholds,recordOutcome}`；
2. 输入框旁出现四个胶囊，且能切换模式/作用域/策略/阈值；
3. 一条短消息后档位不变，一条长消息后档位上升；
4. `state.json` 版本为 2，旧设置被保留。

## 不夸大的结论

源码功能面已覆盖到 V2.0.0 的设计范围，但**真机验收尚未完成**，真实 token 成本部分因缺少契约未实现。
在完成重启验证之前，本插件只能称为 **V2.0.0-rc.1**。

