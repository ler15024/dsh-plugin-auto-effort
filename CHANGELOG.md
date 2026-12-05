# CHANGELOG

## V1.8.0 — 性能

- 新增 `scripts/bench.mjs`：纯函数微基准与状态体积测量。
- 实测 P95 约 0.015 ms，200 会话状态文件约 53 KB（见 docs/BENCHMARK.md）。
- 客户端轮询在页面不可见时跳过，可见时恢复。

## V1.9.0 — 测试矩阵

- 新增 `test/integration.test.mjs`：七步工程链路（立项 → 续作 → 机械执行 → 失败 → 修复 → 闲聊 → 任务结束）。
- 新增 `test/lifecycle.test.mjs`：销毁时丢弃异步结果、快速两条消息以最后一条为准、相同决策不重复下发。
- 全部 16 个测试文件通过。

## V2.0.3 — 真机验收通过（2026-12-05 23:50 重启）

重启后加载 2.0.3，`npm run accept` **13 项全部通过**：

- `boot v2.0.3` 与 `package.json` 一致
- 11 个远程方法全部注册
- 状态 v2，含 metrics / byWorkflow / capabilities / tasks
- 恢复的会话出现 `register on inbox`，不再误判已销毁
- `turn 83 effective high`：2 字的「继续」按续作继承高档位
- 无 provide / register 报错
## V2.0.3 — 观察器不再静默失明

- `session/event` 的 `turn/start` 在遇到未登记会话时，输出 `turn N observer skipped ...` 诊断行，而不是静默返回。
- 与 2.0.1 的「inbox 补登记」配合：正常会话能登记，未登记的情况也有日志可查。

### 测试
- `event-timing.test.mjs` 新增：未登记会话只记诊断、不崩、不写状态。
- 二十组测试全部通过。
## V2.0.2 — 模糊测试与环境文档

- 新增 `test/fuzz.test.mjs`：500 次随机输入（空串、超长、Emoji、混合标点、随机 min/max/策略/任务上下文），验证决策不崩溃且档位始终落在 `min..max` 内；极端计数与空指标不崩。
- 新增 `docs/ENVIRONMENT.md`：实测环境、依赖的宿主能力及缺失时的退化、路径与权限边界。

### 测试
- 二十组测试全部通过。
## V2.0.1 — 重启后暴露的两个真实缺陷

- 新增 scripts/acceptance.mjs / 
pm run accept：一条命令给出 13 项真机验收结论（启动版本、接口、状态、调度、报错），只读不改状态。

- **boot 版本读成 unknown**：`path.dirname(new URL(...).pathname)` 在含空格的目录里会拿到 `%20`，改用 `fileURLToPath`。
- **恢复的会话无法下发档位**：启动后恢复的会话不一定补发 `agent/created`，导致 `applyEffort` 误判为「已销毁」而放弃。现在在 `inbox` 插入时补登记。

### 测试
- `lifecycle.test.mjs` 新增：未注册会话也能调度、boot 行版本与 package.json 一致。
- 十九组测试全部通过。
## V2.0.0 — 真机验收达成

### 修复
- `boot` 日志版本号改为读取 `package.json`（此前写死 v1.1.1，误导自检）。
- `remote registered` 日志改为由 `REMOTE_METHODS` 动态生成，不再写死 6 个方法。
- `status.effort` 在适配器不返回 `reasoningEffort` 时，回退到最近一次真实下发的档位，GUI 不再显示 `—`。

### 真机证据
- 重启后：`turn 76 effective off`（2 字）、`turn 77 effective high`（862 字）。
- 状态：`version 2`、`metrics.byWorkflow`、`capabilities.deepseek-flash.supported = off,high`、`tasks` 带 `type/complexity/workflow`。
- 窗口截图确认四个胶囊（当前/写入/策略/阈值）均正常渲染且数值与状态一致。

### 仍未实现
- 真实 token 统计与费用估算：宿主无可确认的 usage 契约，保持 BLOCKED。
## V2.0.0-rc.4 — 任务试算与安装自检

- 阈值面板新增「任务试算」：输入一段话，直接看任务类型、复杂度、推荐档位与依据；只调用 `evaluate`，不改当前会话。
- 新增 `scripts/verify-install.mjs`：24 项静态安装自检（包名、exports、客户端平台、patch、locale、lib 可加载、安装 junction 指向）。
- `npm run verify` 一次跑安装自检 + 真实状态预检。

### 测试
- `client.test.mjs` 增加任务试算入口断言。
- 安装自检 24 项通过，十九组测试全部通过。
## V2.0.0-rc.3 — 配置面板与重启前预检

- 阈值面板底部新增「配置搬运」：导出配置（复制 JSON 到剪贴板）、导入配置（粘贴 JSON 合并）。
- 新增 `scripts/verify-real-state.mjs`：用真实 state.json 的副本跑一遍新宿主，验证迁移、调度与写回，不修改真实状态。
- 真实状态预检通过：模式/阈值保留、指标与能力表初始化、决策仍可调度、写回版本为 2。

### 测试
- `client.test.mjs` 增加 exportPolicy / importPolicy / 配置搬运入口断言。
- 十九组测试全部通过。
## V2.0.0-rc.2 — 配置搬运与决策查询

- 新增 `autoEffort/exportPolicy`：导出模式/策略/阈值三层配置（不含指标与任务上下文）。
- 新增 `autoEffort/importPolicy`：校验后导入，`merge` 保留本地、`replace` 全量替换；非法数据返回 `INVALID_SETTINGS`。
- 新增 `autoEffort/explainDecision`：一次决策的只读快照（模式、策略、阈值、推荐、实际、任务）。
- 补齐 `docs/COMPATIBILITY.md`、`docs/POLICY.md`、`docs/TROUBLESHOOTING.md`。
- 交付物脚本：`scripts/package.mjs`（ZIP）、`scripts/bundle-doc.mjs`（单文件 bundle）。

### 测试
- 新增 `test/transfer.test.mjs`（14 项）：导出导入往返、merge/replace 语义、非法数据、explainDecision。
- 十九组测试全部通过。
## V2.0.0-rc.1 — 联动与验收

- 新增 `docs/INTEGRATION.md`：与 DSH-WC 等外部模块的可选联动契约与安全边界。
- 新增 `docs/ACCEPTANCE.md`：逐项验收状态（含 NOT_RUN / BLOCKED 的如实标注）。
- 能力表、指标、洞察、决策解释全部通过 Remote 暴露。
- **待办**：真实宿主验收（需重启）与真实 token 统计（缺契约）。
## V1.6.0 — 工作流与洞察

- 新增 `lib/workflow.js`：CHAT / SOFTWARE / CAD / DOCUMENT / RESEARCH / DATA / UNKNOWN。
  线索来自任务分类与工作目录（如 `CAD` 路径、代码工程目录），判不出来就 UNKNOWN，不臆造。
- 决策、任务记录、指标都带工作流维度（`metrics.byWorkflow`）。
- 新增 `lib/insights.js`：基于真实计数的启发式洞察。
  - 样本 <20 时明确说「样本不足，暂不下结论」；
  - 高/最高档 ≥70% 告警；低档 ≥90% 提示；迟滞 ≥20% 提示；显式指定 ≥30% 提示；
  - 每条都带数字证据，`autoEffort/metrics` 一并返回。

## V1.7.0 — 能力学习

- 状态新增 `capabilities`：按模型记录 `supported` 与 `rejected`（含拒绝原因）。
- `select()` 成功即记录支持；失败即记录拒绝。已知不支持的档位下次直接跳过，不再重复试错。
- `status.modelCapability` 暴露当前模型的能力表，重启后保留。
- 不做主动能力探测（不为探测消耗付费请求）；未知即未知。

### 测试
- 新增 `test/workflow.test.mjs`（10 项）、`test/insights.test.mjs`（9 项）、`test/capability.test.mjs`（6 项）。
- 十四组测试全部通过。
## V1.5.0 — 调度指标（部分交付）

### 已实现
- 状态新增 `metrics`：每档决策次数（off/low/high/max）、显式指定次数、迟滞挡下次数、按任务类型分布。
- 每次决策与迟滞都落盘，重启后保留。
- 新远程接口 `autoEffort/metrics`，`status.metrics` 同样可读。

### 未实现（BLOCKED，不臆造）
- **真实 token 统计与费用估算**：需要宿主暴露每次请求的 usage 字段（input/output/reasoning/cache），当前会话没有可确认的契约，未做假设性实现。
- 因此 `V1.5.0` 的「成本对照实验」与「无效消耗识别」保留在后续版本，等真实 usage 数据可用。

### 测试
- 新增 `test/metrics.test.mjs`（7 项）：分档计数、显式计数、类型分布、重启保留、迟滞计数。
## V1.4.0 — 策略体系

- 四种策略：`economy`（经济）、`balanced`（均衡，默认）、`quality`（质量）、`manual`（手动）。
- 策略与模式、阈值一样支持 **会话 > 工作区 > 全局** 继承。
- 新增远程接口 `autoEffort/setPolicy`，错误码 `INVALID_POLICY`。
- `status` 返回 `policy`、`policySource`、`policyValues`（三层原值）。
- `evaluate` 在未显式指定时使用解析后的策略。

## V1.4.1 — GUI 决策可见

- 输入框旁新增「策略」胶囊：经济 → 均衡 → 质量循环，写入当前所选作用域；本层已设置时高亮。
- `status` 新增 `recommended`（本次推荐）与 `applied`（最近成功下发），与 `effort`（当前实际）分开显示。
- 阈值面板新增「本次决策」区块：任务类型、复杂度、推荐/实际档位、原因与前四条依据，全部来自宿主真实记录。

### 测试
- 新增 `test/policy.test.mjs`（13 项）：三级继承、非法值、跨工作区隔离、策略对档位的影响。
- `hysteresis.test.mjs` 增加 recommended/applied 断言。
- 十组测试全部通过。
## V1.3.0 — 动态升降档与迟滞

### 升档
- 连续失败两次在续作时升一档（依赖 `recordOutcome` 回传）。
- 重活分类（架构/调试/数学/重构）直接给下限 `high`。
- 升档默认**不延迟**，避免卡住必要的提升。

### 降档
- 连续成功 3 次且处于执行阶段时降一档。
- 新增 `DETERMINISTIC_EXECUTION` 类型（运行命令、打包、转换、复制）：复杂度 0.15，不被「报告/测试」这类轻活动词抬档。
- 降档默认冷却 **90 秒**，抖动被抑制。

### 防抖
- `upCooldownMs`（默认 0）与 `downCooldownMs`（默认 90000）可配置。
- 连升两级视为紧急，跳过冷却。
- 同一决策重复触发直接跳过，不重复下发。

### 用户显式指定
- 识别「本次使用最高推理」「这次不要思考」「保持高」这类祈使句，映射到 off/low/high/max。
- 显式指令跳过分类、阈值与迟滞，但仍受 `min`/`max` 夹取。
- 正文里出现的 `max`、`high` 不会被误当成指令（已验证）。

### 测试
- 新增 `test/override.test.mjs`（6 项）、`test/hysteresis.test.mjs`（7 项）。
- 九组测试全部通过。
## V1.2.1 — 任务上下文

- 决策后把任务写入状态：`type`、`complexity`、`phase`、`active`。
- 阶段按类型推断：架构→architecture、重构/实现→implementation、调试→debugging、评审→verification、其余→execution。
- `status.task` 暴露当前任务记录，GUI/外部模块可读。
- 连续失败两次后，续作自动升一档；成功后计数清零；`finished:true` 结束继承。
- 新话题会重写任务类型，不会永久继承工程档位。

### 测试
- 新增 `test/task-context.test.mjs`（13 项）：类型/复杂度/阶段落库、失败计数、续作升档、任务结束回落、新话题改写。
## V1.2.0 — 多维度任务分类

### 新增
- `lib/classify.js`：14 种任务类型（TRIVIAL / QUICK_QA / TRANSLATION / SUMMARIZATION / TEXT_GENERATION / CODE_GENERATION / CODE_REVIEW / DEBUGGING / PROFESSIONAL_ANALYSIS / MATHEMATICAL_REASONING / REFACTOR / SYSTEM_ARCHITECTURE / CONTINUATION / UNKNOWN）。
- 复杂度评分 0..1：类型基准 + 长度 + 附件 + 产出规模 + 连续失败的加权，按 100 分制取整，全部命中项写入 `signals`。
- 分类下限：复杂度 ≥0.75 至少 `high`，≥0.55 至少 `low`。
- 分类封顶：轻任务（问答 / 翻译 / 总结）在低复杂度下最多 `high`——长文本不再必然 `max`。
- `decide()` 返回值与 `status.decision`、`evaluate` 都带 `kind`（类型 / 复杂度 / 命中项）。
- 悬停模式胶囊可看到最近一次决策的类型与复杂度。

### 测试
- 新增 `test/classify.test.mjs`（22 项断言）：九种类型识别、架构/调试直接到 high、翻译与问候保持 off、超长总结被封顶、续作继承复杂度、evaluate 不改档位。
- 六组测试全部通过。
## V1.1.1 — 基础缺陷修复

按 AE-001 … AE-011 逐项修复，全部带回归测试。

### AE-001 短续作被降档
- 新增续作识别（继续 / 修复 / 下一步 / 重试 …）。
- 存在活跃任务时继承上一次实际档位，不再按字符数降到 off。
- 没有任务上下文时保守回退 `low`，不虚构工程状态。
- 新话题（非续作）重新按内容评估，不会永久继承高档位。

### AE-002 会话串扰
- `contextOf` 删除 `lastAgent` 兜底：指定 sessionId 但会话不存在时返回 `SESSION_NOT_FOUND`。
- 会话级写入必须带有效 sessionId，否则拒绝；不会静默写全局。
- 工作区级写入需要可解析的 cwd 或显式 workspaceKey，否则 `WORKSPACE_NOT_FOUND`。
- 销毁后的 Agent 立刻从映射中删除，后续引用返回 `SESSION_NOT_FOUND`。

### AE-003 待处理消息聚合
- 决策输入改为「本轮 nextTurn + 当前消息」，按 id 去重。
- 决策记录里保存聚合条数与总字符数，便于回溯。

### AE-004 降级突破下限
- 候选档位只在 `[min, max]` 内生成，绝不尝试低于下限的档位。
- 全部被拒时只记录 `give up`，不改写下限配置。

### AE-005 附件
- 识别非 text 内容块与 attachments 元数据；≥3 个附件升一档，不读正文。

### AE-006 模式切换
- 手动→自动时，把当前实际档位记为任务起点，避免切换瞬间跳档。

### AE-007 生命周期
- 全局决策版本号 `opSeq`：Agent 销毁或新决策产生后，旧的异步结果直接丢弃。
- 销毁时清理决策缓存与延迟重试。

### AE-008 状态持久化
- 状态结构版本化为 `version: 2`，V1 自动迁移并立即落盘。
- 原子写入（临时文件 + rename），保留 `state.backup.json`。
- 损坏文件改名隔离为 `state.corrupt-<ts>.json`，回落到默认值并在 `boot.migrated` 里报告。

### AE-009 三级继承
- 模式与阈值都支持 会话 > 工作区 > 全局。
- `status` 同时返回生效值、三层原值与来源层级。

### AE-010 文档
- README 与 docs 按真实调度事件（agent/inbox/inserted）重写。

### AE-011 禁用态
- `status.enabled` 暴露插件开关；客户端显示「已禁用」并拒绝点击。

### 工程
- 拆出 `lib/store.js`、`lib/features.js`、`lib/scheduler.js`。
- 新增 `test/` 五组回归与 `scripts/test.mjs` 汇总运行器。
- 新增远程接口 `evaluate`（纯试算）与 `recordOutcome`（任务结果回传）。

## V1.1.0
- 四档阶梯、三档预设、自动/手动、三级模式、Typert Remote、诊断日志。
















