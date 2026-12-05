# 运行环境

## 本机实测环境

| 项 | 值 |
| --- | --- |
| 系统 | Windows 10/11 x64 |
| 宿主 | DeepSeek Harness 桌面版 |
| Node | 26.x（插件本身要求 ≥18） |
| Cordis | ^4.0.1 |
| 插件安装方式 | junction：`~/.dsh/profiles/desktop/node_modules/@local/dsh-auto-effort` → 源码目录 |
| 模型（实测） | deepseek-flash |

## 插件用到的宿主能力

| 能力 | 用途 | 缺失时 |
| --- | --- | --- |
| `agent/inbox/inserted` | 调度时机 | 插件不工作（无替代时机） |
| `agent.model.current/select` | 读写推理强度 | 不做任何调整 |
| `agent/created` / `disposed` | 维护会话映射 | 退化为在 inbox 插入时补登记 |
| `session/event` | 观测实际生效档位 | 只少诊断日志 |
| `typert` 服务 | 注册 Remote 接口 | GUI 无法读写设置，宿主侧调度仍工作 |

## 路径

| 内容 | 位置 |
| --- | --- |
| 源码 | `D:\Ai Program\Deepseek Harness Programs\dsh-plugin-auto-effort` |
| 状态与日志 | `%LOCALAPPDATA%\dsh-auto-effort\`（`state.json`、`activity.log`、备份与损坏隔离文件） |
| 交付包 | `<源码>/dist/`（ZIP 与 bundle.md，不提交进 git） |

## 权限

插件只读写自己的状态目录与宿主公开接口：

- 不读环境变量里的密钥
- 不访问网络
- 不修改 `~/.codex`、`~/.claude` 等其他工具的配置

## 已知环境差异

- `path.dirname(new URL(...).pathname)` 在含空格的路径下会得到 `%20`，必须用 `fileURLToPath`（2.0.1 已修）。
- Windows 的 junction 不需要管理员权限，但删除 junction 要用 `rmdir`，不能直接删目录内容。
