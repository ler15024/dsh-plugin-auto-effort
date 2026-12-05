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
| 简单问题自动降档 | REAL_HOST_PASS / UNIT_TEST_PASS | 真实日志 turn 77 effective high（862 字）；turn 76 effective off（2 字） |
| 短指令继承复杂任务 | REAL_HOST_PASS / MOCK_HOST_PASS | 真实状态 tasks 记录 type=REFACTOR complexity=0.9 workflow=SOFTWARE；单测覆盖续作 |
| 长文本不必然最高 | UNIT_TEST_PASS | classify：超长总结封顶 high |
| 附件参与判断 | UNIT_TEST_PASS | features：≥3 附件升一档 |
| 多会话完全隔离 | MOCK_HOST_PASS | session-isolation：13 项 |
| 上下限被遵守 | UNIT_TEST_PASS | scheduler / hysteresis |
| 模型不兼容安全降级 | REAL_HOST_PASS / MOCK_HOST_PASS | 真实状态 capabilities.deepseek-flash.supported = off,high；单测覆盖拒绝后跳过 |
| 连续失败调整算力 | MOCK_HOST_PASS | task-context：失败两次后续作升档 |
| 机械阶段降低思考 | UNIT_TEST_PASS | deterministic：运行测试 → off |
| 用户可随时手动接管 | MOCK_HOST_PASS | override：显式指令优先 |
| GUI 显示真实状态 | REAL_HOST_PASS | 窗口截图：当前/写入/策略/阈值 四个胶囊均渲染，阈值 20/400/1500、策略 均衡与状态一致 |
| 决策可解释 | MOCK_HOST_PASS / STATIC_PASS | status.decision 带 kind/evidence；面板展示 |
| 真实 token 与费用 | BLOCKED | 宿主未暴露可确认的 usage 字段 |
| 成本对照实验 | BLOCKED | 依赖上一项 |
| 与 DSH-WC 可选联动 | STATIC_PASS | docs/INTEGRATION.md，接口已注册 |
| 插件自身开销 | UNIT_TEST_PASS | docs/BENCHMARK.md：P95 0.015 ms |
| 调度时机正确 | MOCK_HOST_PASS | event-timing：turn/start 不调用 select |
| 客户端契约 | STATIC_PASS | client.test.mjs：槽位/接口/禁用态/定位回归 |
| 稳定安装/升级/禁用/卸载 | REAL_HOST_PASS（部分） | 重启后新代码已加载、状态迁移、调度真实生效；禁用态 GUI 走静态检查 |
| 完整源码/测试/文档 | PASS | 16 个测试文件、5 份文档、CHANGELOG |

## 真机证据（2026-12-05 23:50 重启，2.0.3）

- oot v2.0.3，与 package.json 一致
- emote registered 列出全部 11 个方法
- 	urn 83 effective high：2 字的「继续」被识别为续作并继承高档位
- egister on inbox: session-3e0e...：恢复的会话补登记生效
- 
pm run accept → **13 项全部通过**

## 早期真机证据（2026-12-05 23:38 重启）

- oot v1.1.1（标签是旧字符串，代码实际为新版，下一版已改为读 package.json）
- emote registered 行同样是旧标签，已改为动态生成
- 	urn 76 effective off（2 字）、	urn 77 effective high（862 字）
- state.json：version 2、metrics.byWorkflow、capabilities.deepseek-flash、tasks 带 type/complexity/workflow
- 窗口截图：四个胶囊渲染正常

## 仍未通过

宿主进程仍在运行 V1.1.0 的代码，重启会终止当前会话，因此这一步必须由用户触发。
重启后需要确认：

1. 启动日志出现 `remote registered: autoEffort/{getMode,status,metrics,evaluate,setMode,setPolicy,setThresholds,recordOutcome}`；
2. 输入框旁出现四个胶囊，且能切换模式/作用域/策略/阈值；
3. 一条短消息后档位不变，一条长消息后档位上升；
4. `state.json` 版本为 2，旧设置被保留。

## 不夸大的结论

源码功能面已覆盖到 V2.0.0 的设计范围，但**真机验收尚未完成**，真实 token 成本部分因缺少契约未实现。
在完成重启验证之前，本插件只能称为 **V2.0.0-rc.1**。

## GUI 验证的边界（如实记录）

- 四个胶囊（当前/写入/策略/阈值）已通过真实窗口截图确认，数值与状态一致。
- 面板内部（预设卡片按钮、自定义输入、任务试算、配置搬运）**只做了静态契约测试**，没有真实点击验证：尝试用坐标点击时前台窗口是文件资源管理器，点击落在了别的窗口上，为避免干扰桌面立即停止。该部分需要人工点开确认。

