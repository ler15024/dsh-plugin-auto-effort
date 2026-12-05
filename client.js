/**
 * 客户端半边：输入框右侧的小控件。
 *
 *   当前 ● 自动 高   —— 宿主此刻的真实生效状态，点一下切自动/手动
 *   写入 对话        —— 上面那次切换写在哪一层，点一下循环
 *   阈值             —— 打开方案面板（三张卡片，按钮在卡片底部；下面可自定义）
 *
 * 面板贴着按钮往上弹（绝对定位在行内），不覆盖输入框，也不会被容器裁掉。
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-auto-effort',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const EFFORT_LABEL = { off: '关', low: '低', high: '高', max: '最高' }
    const SCOPE_LABEL = { global: '全局', workspace: '工作区', session: '对话' }
    const SCOPE_ORDER = ['session', 'workspace', 'global']
    const POLICY_LABEL = { economy: '经济', balanced: '均衡', quality: '质量' }
    const POLICY_ORDER = ['economy', 'balanced', 'quality']

    /** 三档预设；和宿主的 PRESETS 保持一致。 */
    const PLANS = [
      { key: 'conservative', name: '保守', offTo: 20, lowTo: 400, highTo: 1500, desc: '短句不思考，长文才升' },
      { key: 'active', name: '积极', offTo: 5, lowTo: 80, highTo: 400, desc: '常态走高，长文到顶' },
      { key: 'aggressive', name: '激进', offTo: 2, lowTo: 30, highTo: 120, desc: '几乎一直高或最高' },
    ]

    const CSS = [
      '.dsh-ae-row{position:relative;display:inline-flex;align-items:center;gap:6px}',
      '.dsh-ae-toggle{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;',
      'border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.14));border-radius:999px;',
      'background:transparent;color:var(--dsw-alias-label-secondary,#9aa4b2);',
      'font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap;',
      'transition:border-color .15s,color .15s,background .15s}',
      '.dsh-ae-toggle:hover{color:var(--dsw-alias-label-primary,#e6e8ea);',
      'border-color:var(--dsw-alias-border-l3,rgba(255,255,255,.26));',
      'background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}',
      '.dsh-ae-toggle:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:1px}',
      '.dsh-ae-prefix{font-size:10px;letter-spacing:.04em;color:var(--dsw-alias-label-tertiary,#81858c)}',
      '.dsh-ae-dot{width:6px;height:6px;border-radius:50%;flex:none;',
      'background:var(--dsw-alias-label-tertiary,#81858c)}',
      '.dsh-ae-toggle[data-mode="auto"] .dsh-ae-dot{background:var(--dsw-alias-state-success-primary,#3fb950);',
      'box-shadow:0 0 8px color-mix(in srgb,var(--dsw-alias-state-success-primary,#3fb950) 55%,transparent)}',
      '.dsh-ae-toggle[data-mode="manual"] .dsh-ae-dot{background:var(--dsw-alias-state-warn-primary,#d29922)}',
      '.dsh-ae-toggle[data-busy="1"]{opacity:.55;cursor:default}',
      '.dsh-ae-toggle[data-disabled="1"]{opacity:.5;cursor:not-allowed}',
      '.dsh-ae-effort{font-family:var(--dsw-font-family-code,ui-monospace,monospace);',
      'font-size:11px;color:var(--dsw-alias-label-tertiary,#81858c)}',
      '.dsh-ae-effort[data-toned="1"]{color:var(--dsw-alias-label-secondary,#9aa4b2)}',
      '.dsh-ae-scope{font-size:11px}',
      '.dsh-ae-scope[data-pinned="1"]{border-color:var(--dsw-alias-brand-primary,#4b7bff);',
      'color:var(--dsw-alias-label-primary,#e6e8ea)}',
      '.dsh-ae-star{color:var(--dsw-alias-brand-primary,#4b7bff);margin-left:1px}',
      // 面板：贴在按钮上方，宽度固定，超高可滚
      '.dsh-ae-panel{position:absolute;right:0;bottom:calc(100% + 8px);z-index:40;width:296px;',
      'max-height:min(62vh,520px);overflow:auto;padding:12px;',
      'border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.16));border-radius:12px;',
      'background:var(--dsw-alias-bg-elevated,#17181b);color:var(--dsw-alias-label-primary,#e6e8ea);',
      'box-shadow:0 16px 40px rgba(0,0,0,.45);font-size:12px;text-align:left}',
      '.dsh-ae-panel h4{margin:0 0 2px;font-size:12px;font-weight:600}',
      '.dsh-ae-hint{margin:0 0 8px;color:var(--dsw-alias-label-tertiary,#81858c);font-size:10px;line-height:1.5}',
      '.dsh-ae-card{border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.12));border-radius:9px;',
      'padding:9px;margin-bottom:6px}',
      '.dsh-ae-card[data-current="1"]{border-color:var(--dsw-alias-brand-primary,#4b7bff)}',
      '.dsh-ae-card-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
      '.dsh-ae-card-name{font-weight:600;font-size:12px}',
      '.dsh-ae-card-num{font-family:var(--dsw-font-family-code,ui-monospace,monospace);font-size:10px;',
      'color:var(--dsw-alias-label-tertiary,#81858c)}',
      '.dsh-ae-card-desc{margin:3px 0 7px;font-size:10px;line-height:1.45;',
      'color:var(--dsw-alias-label-secondary,#9aa4b2)}',
      '.dsh-ae-use{display:block;width:100%;height:24px;border-radius:6px;cursor:pointer;text-align:center;',
      'appearance:none;-webkit-appearance:none;-moz-appearance:none;',
      'border:1px solid rgba(255,255,255,.18)!important;',
      'background:rgba(255,255,255,.07)!important;color:#e9eaec!important;',
      'font:inherit;font-size:11px;font-weight:500;box-shadow:none!important}',
      '.dsh-ae-use:hover{background:rgba(255,255,255,.14)!important;color:#fff!important}',
      '.dsh-ae-use[data-primary="1"]{background:#4b7bff!important;border-color:transparent!important;',
      'color:#fff!important;font-weight:600}',
      '.dsh-ae-use[data-primary="1"]:hover{background:#5b88ff!important}',
      '.dsh-ae-custom{border-top:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.12));padding-top:9px;margin-top:4px}',
      '.dsh-ae-fields{display:flex;gap:6px;margin:7px 0}',
      '.dsh-ae-field{flex:1;display:flex;flex-direction:column;gap:3px;min-width:0}',
      '.dsh-ae-field span{font-size:10px;color:var(--dsw-alias-label-tertiary,#81858c)}',
      '.dsh-ae-field input,.dsh-ae-field select{height:24px;width:100%;box-sizing:border-box;border-radius:6px;',
      'padding:0 5px;font:inherit;font-size:11px;',
      'border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.16));',
      'background:var(--dsw-alias-bg-sunken,#101114);color:var(--dsw-alias-label-primary,#e6e8ea)}',
    ].join('')

    function rpc(ctx, method, options) {
      const connection = typeof ctx.get === 'function' ? ctx.get('connection') : undefined
      if (!connection || !connection.rpc || typeof connection.rpc.call !== 'function') {
        return Promise.reject(new Error('auto-effort: connection rpc unavailable'))
      }
      return connection.rpc.call('/api', 'autoEffort/' + method, { args: { options: options || {} } })
        .then(function (envelope) {
          if (!envelope || envelope.ok !== true) {
            throw new Error(envelope && envelope.error ? envelope.error : 'auto-effort: rpc failed')
          }
          return envelope.value
        })
    }

    function sessionIdOf(props) {
      if (!props) return undefined
      if (typeof props.sessionId === 'string' && props.sessionId !== '') return props.sessionId
      if (props.session && typeof props.session.id === 'string') return props.session.id
      return undefined
    }

    /** 方案面板：卡片按钮在底部，下面自定义。 */
    function PlanPanel(props) {
      const { snapshot, call, onApplied, scope, sessionId } = props
      const current = (snapshot && snapshot.preset) || 'custom'
      const thresholds = (snapshot && snapshot.thresholds) || { offTo: 20, lowTo: 400, highTo: 1500 }
      const [offTo, setOffTo] = React.useState(String(thresholds.offTo))
      const [lowTo, setLowTo] = React.useState(String(thresholds.lowTo))
      const [highTo, setHighTo] = React.useState(String(thresholds.highTo))

      React.useEffect(function () {
        setOffTo(String(thresholds.offTo))
        setLowTo(String(thresholds.lowTo))
        setHighTo(String(thresholds.highTo))
      }, [thresholds.offTo, thresholds.lowTo, thresholds.highTo])

      // 决策解释：只展示宿主真实记录，不编造。
      const decisionBlock = function () {
        const d = snapshot && snapshot.decision
        if (!d) return null
        const rows = [
          '任务：' + (d.kind ? d.kind.type + '（复杂度 ' + d.kind.complexity + '）' : '未知'),
          '推荐：' + (d.effort || '—') + '　实际：' + ((snapshot && snapshot.applied) || '—'),
          '原因：' + (d.reason || '—'),
        ]
        const evidence = Array.isArray(d.evidence) ? d.evidence.slice(0, 4) : []
        return h('div', { className: 'dsh-ae-custom', key: 'd' }, [
          h('h4', { key: 't' }, '本次决策'),
          ...rows.map(function (line, i) {
            return h('p', { key: 'r' + i, className: 'dsh-ae-hint' }, line)
          }),
          ...evidence.map(function (line, i) {
            return h('p', { key: 'e' + i, className: 'dsh-ae-hint' }, '· ' + line)
          }),
        ])
      }

      const [importText, setImportText] = React.useState('')
      const [simText, setSimText] = React.useState('')
      const [simResult, setSimResult] = React.useState(null)
      const [importOpen, setImportOpen] = React.useState(false)
      const [notice, setNotice] = React.useState('')

      const doExport = function () {
        call('exportPolicy').then(function (value) {
          if (!value || !value.data) return
          const json = JSON.stringify(value.data, null, 2)
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(json).then(function () {
              setNotice('已复制到剪贴板')
            }).catch(function () {
              setNotice('复制失败，可在控制台查看')
              console.log(json)
            })
          } else {
            console.log(json)
            setNotice('已输出到控制台')
          }
        }).catch(function () { setNotice('导出失败') })
      }

      const doImport = function () {
        let data
        try {
          data = JSON.parse(importText)
        } catch (error) {
          setNotice('JSON 解析失败')
          return
        }
        const payload = { data, mode: 'merge' }
        if (sessionId !== undefined) payload.sessionId = sessionId
        call('importPolicy', payload).then(function (value) {
          if (value && value.imported) {
            setNotice('已导入')
            setImportOpen(false)
            setImportText('')
            if (value.ok !== false) onApplied(value)
          } else {
            setNotice('导入被拒绝：' + (value && value.error ? value.error : '未知错误'))
          }
        }).catch(function () { setNotice('导入失败') })
      }

      const apply = function (next) {
        const payload = { ...next, scope: scope || 'global' }
        if (sessionId !== undefined) payload.sessionId = sessionId
        call('setThresholds', payload).then(function (value) {
          if (value && value.ok !== false) onApplied(value)
        }).catch(function () { /* ignore */ })
      }

      const runSimulation = function () {
        if (!simText.trim()) { setSimResult({ error: '先输入一段话' }); return }
        const payload = { text: simText }
        if (sessionId !== undefined) payload.sessionId = sessionId
        call('evaluate', payload).then(function (value) {
          if (value && value.ok !== false) setSimResult(value)
          else setSimResult({ error: (value && value.error) || '试算失败' })
        }).catch(function () { setSimResult({ error: '试算请求失败' }) })
      }

      const simSection = h('div', { className: 'dsh-ae-custom', key: 'sim' }, [
        h('h4', { key: 't' }, '任务试算'),
        h('p', { className: 'dsh-ae-hint', key: 'h' }, '输入一段话，看会自动判成什么档位（不改变当前会话）。'),
        h('textarea', {
          key: 'ta',
          value: simText,
          placeholder: '例如：设计一套完整的工程架构',
          onChange: function (event) { setSimText(event.target.value) },
          style: {
            width: '100%', height: '52px', fontFamily: 'inherit', fontSize: '11px',
            background: '#101114', color: '#e6e8ea',
            border: '1px solid rgba(255,255,255,.16)', borderRadius: '6px', padding: '6px',
          },
        }),
        h('button', {
          key: 'go',
          type: 'button',
          className: 'dsh-ae-use',
          'data-primary': '1',
          style: { marginTop: '6px' },
          onClick: runSimulation,
        }, '试算'),
        simResult ? h('div', { key: 'res' }, simResult.error
          ? [h('p', { key: 'e', className: 'dsh-ae-hint' }, '错误：' + simResult.error)]
          : [
            h('p', { key: 'k', className: 'dsh-ae-hint' }, '类型：' + (simResult.kind ? simResult.kind.type : '—')),
            h('p', { key: 'c', className: 'dsh-ae-hint' }, '复杂度：' + (simResult.kind ? simResult.kind.complexity : '—')),
            h('p', { key: 'r', className: 'dsh-ae-hint' }, '推荐档位：' + (simResult.effort || '—')),
            ...(Array.isArray(simResult.evidence) ? simResult.evidence.slice(0, 4).map(function (line, i) {
              return h('p', { key: 'ev' + i, className: 'dsh-ae-hint' }, '· ' + line)
            }) : []),
          ]) : null,
      ])

      const ioSection = h('div', { className: 'dsh-ae-custom', key: 'io' }, [
        h('h4', { key: 't' }, '配置搬运'),
        h('p', { className: 'dsh-ae-hint', key: 'h' }, '导出会复制当前模式、策略与阈值；导入合并到本地配置。'),
        h('button', {
          key: 'export',
          type: 'button',
          className: 'dsh-ae-use',
          style: { marginBottom: '6px' },
          onClick: doExport,
        }, '导出配置'),
        h('button', {
          key: 'import-toggle',
          type: 'button',
          className: 'dsh-ae-use',
          onClick: function () { setImportOpen(!importOpen) },
        }, importOpen ? '收起导入' : '导入配置'),
        importOpen ? h('textarea', {
          key: 'ta',
          value: importText,
          placeholder: '粘贴导出的 JSON',
          onChange: function (event) { setImportText(event.target.value) },
          style: {
            width: '100%', height: '64px', marginTop: '6px', fontFamily: 'monospace',
            fontSize: '10px', background: '#101114', color: '#e6e8ea',
            border: '1px solid rgba(255,255,255,.16)', borderRadius: '6px',
          },
        }) : null,
        importOpen ? h('button', {
          key: 'import-go',
          type: 'button',
          className: 'dsh-ae-use',
          'data-primary': '1',
          style: { marginTop: '6px' },
          onClick: doImport,
        }, '确认导入') : null,
        notice ? h('p', { key: 'n', className: 'dsh-ae-hint' }, notice) : null,
      ])

      return h('div', { className: 'dsh-ae-panel', role: 'dialog', 'aria-label': '推理强度阈值方案' }, [
        h('h4', { key: 't' }, '阈值方案'),
        h('p', { className: 'dsh-ae-hint', key: 'h' }, '三个切点：小于它们依次是 关 / 低 / 高，再往上最高。'),
        ...PLANS.map(function (plan) {
          const isCurrent = current === plan.key
          return h('div', {
            key: plan.key,
            className: 'dsh-ae-card',
            'data-current': isCurrent ? '1' : '0',
          }, [
            h('div', { className: 'dsh-ae-card-top', key: 'top' }, [
              h('span', { className: 'dsh-ae-card-name', key: 'n' }, plan.name),
              h('span', { className: 'dsh-ae-card-num', key: 'v' }, plan.offTo + ' / ' + plan.lowTo + ' / ' + plan.highTo),
            ]),
            h('p', { className: 'dsh-ae-card-desc', key: 'd' }, plan.desc),
            h('button', {
              key: 'b',
              type: 'button',
              className: 'dsh-ae-use',
              'data-primary': isCurrent ? '0' : '1',
              onClick: function () {
                apply({ offTo: plan.offTo, lowTo: plan.lowTo, highTo: plan.highTo })
              },
            }, isCurrent ? '使用中' : '使用这个方案'),
          ])
        }),
        decisionBlock(),
        h('div', { className: 'dsh-ae-custom', key: 'c' }, [
          h('h4', { key: 't2' }, '自定义'),
          h('div', { className: 'dsh-ae-fields', key: 'f' }, [
            h('label', { className: 'dsh-ae-field', key: 'o' }, [
              h('span', { key: 's' }, '关 → 低'),
              h('input', {
                key: 'i',
                type: 'number',
                min: '0',
                value: offTo,
                onChange: function (event) { setOffTo(event.target.value) },
              }),
            ]),
            h('label', { className: 'dsh-ae-field', key: 'l' }, [
              h('span', { key: 's' }, '低 → 高'),
              h('input', {
                key: 'i',
                type: 'number',
                min: '1',
                value: lowTo,
                onChange: function (event) { setLowTo(event.target.value) },
              }),
            ]),
            h('label', { className: 'dsh-ae-field', key: 'h' }, [
              h('span', { key: 's' }, '高 → 最高'),
              h('input', {
                key: 'i',
                type: 'number',
                min: '1',
                value: highTo,
                onChange: function (event) { setHighTo(event.target.value) },
              }),
            ]),
          ]),
          h('button', {
            key: 'save',
            type: 'button',
            className: 'dsh-ae-use',
            'data-primary': '1',
            onClick: function () {
              apply({ offTo: Number(offTo), lowTo: Number(lowTo), highTo: Number(highTo) })
            },
          }, '保存自定义'),
        ]),
        ioSection,
        simSection,
      ])
    }

    function Controls(props) {
      const call = props.call
      const sessionId = sessionIdOf(props)
      const [snapshot, setSnapshot] = React.useState(null)
      const [scope, setScope] = React.useState(null)
      const pinnedRef = React.useRef(false)
      const [busy, setBusy] = React.useState(false)
      const [openPanel, setOpenPanel] = React.useState(false)
      const rowRef = React.useRef(null)

      const query = sessionId === undefined ? {} : { sessionId: sessionId }
      // status 返回 ok:false 表示会话不存在或已销毁，此时只显示不支持，不写任何状态。

      React.useEffect(function () {
        let alive = true
        const tick = function () {
          // 页面不可见时跳过轮询，减少无意义 Remote 请求。
          if (typeof document !== 'undefined' && document.hidden) return
          call('status', query).then(function (value) {
            if (!alive || !value) return
            setSnapshot(value)
            setScope(function (current) {
              const pick = value.sessionId ? 'session' : value.workspaceKey ? 'workspace' : 'global'
              if (!pinnedRef.current || current === null) return pick
              if (current === 'session' && !value.sessionId) return pick
              if (current === 'workspace' && !value.workspaceKey) return pick
              return current
            })
          }).catch(function () {
            /* 读不到就保持上一次显示 */
          })
        }
        tick()
        const timer = setInterval(tick, 1500)
        const onVisible = function () { if (!document.hidden) tick() }
        document.addEventListener('visibilitychange', onVisible)
        return function () {
          alive = false
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [call, sessionId])

      // 面板开着时，点面板外面或按 Esc 关闭
      React.useEffect(function () {
        if (!openPanel) return undefined
        const onDown = function (event) {
          if (rowRef.current && !rowRef.current.contains(event.target)) setOpenPanel(false)
        }
        const onKey = function (event) { if (event.key === 'Escape') setOpenPanel(false) }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return function () {
          document.removeEventListener('mousedown', onDown)
          document.removeEventListener('keydown', onKey)
        }
      }, [openPanel])

      const enabled = !snapshot || snapshot.enabled !== false
      const mode = snapshot && snapshot.mode === 'manual' ? 'manual' : 'auto'
      const manual = mode === 'manual'
      const values = (snapshot && snapshot.values) || { global: 'auto', workspace: null, session: null }
      const source = (snapshot && snapshot.source) || 'global'
      const effort = snapshot ? snapshot.effort : null
      const effortText = effort === null || effort === undefined ? '—' : (EFFORT_LABEL[effort] || effort)

      const available = {
        global: true,
        workspace: Boolean(snapshot && snapshot.workspaceKey),
        session: Boolean(snapshot && snapshot.sessionId),
      }
      const activeScope = scope || 'global'
      const policy = (snapshot && snapshot.policy) || 'balanced'
      const policyExplicit = Boolean(snapshot && snapshot.policyValues && snapshot.policyValues[activeScope])
      const explicit = values[activeScope] !== null && values[activeScope] !== undefined
      const scopeValue = explicit ? values[activeScope] : null

      const cycleScope = function () {
        const start = SCOPE_ORDER.indexOf(activeScope)
        for (let step = 1; step <= SCOPE_ORDER.length; step += 1) {
          const next = SCOPE_ORDER[(start + step) % SCOPE_ORDER.length]
          if (available[next]) {
            pinnedRef.current = true
            setScope(next)
            return
          }
        }
      }

      const cyclePolicy = function () {
        const next = POLICY_ORDER[(POLICY_ORDER.indexOf(policy) + 1) % POLICY_ORDER.length]
        const payload = { scope: activeScope, policy: next }
        if (sessionId !== undefined) payload.sessionId = sessionId
        call('setPolicy', payload).then(function (value) {
          if (value && value.ok !== false) setSnapshot(value)
        }).catch(function () {
          /* ignore */
        })
      }

      const flip = function () {
        if (busy || !enabled) return
        setBusy(true)
        const next = manual ? 'auto' : 'manual'
        const payload = { scope: activeScope, mode: next }
        if (sessionId !== undefined) payload.sessionId = sessionId
        call('setMode', payload).then(function (value) {
          if (value) setSnapshot(value)
        }).catch(function () {
          /* 失败就保持原样 */
        }).then(function () {
          setBusy(false)
        })
      }

      const decision = snapshot ? snapshot.decision : null
      const kindSuffix = decision && decision.kind && decision.kind.type
        ? '；最近决策：' + decision.kind.type + '（复杂度 ' + decision.kind.complexity + '，' + decision.reason + '）'
        : ''
      const modeTitle = '当前生效：' + (manual ? '手动' : '自动')
        + '（来自' + SCOPE_LABEL[source] + '层）'
        + '；实际档位：' + (effort === null || effort === undefined ? '适配器默认' : effort)
        + kindSuffix
        + '。点击 → 在「' + SCOPE_LABEL[activeScope] + '」层写成 ' + (manual ? '自动' : '手动') + '。'

      const scopeTitle = '写入范围：' + SCOPE_LABEL[activeScope]
        + '（点按循环 对话 → 工作区 → 全局）'
        + '；这一层' + (explicit ? '已设为 ' + SCOPE_LABEL[activeScope] + '=' + (scopeValue === 'manual' ? '手动' : '自动')
          : '未设置，继承上一层')
        + '。'

      return h('span', { className: 'dsh-ae-row', ref: rowRef }, [
        h('button', {
          key: 'mode',
          type: 'button',
          className: 'dsh-ae-toggle',
          'data-mode': mode,
          'data-busy': busy ? '1' : '0',
          title: enabled ? modeTitle : '插件已禁用：不会自动调整推理强度',
          'aria-label': modeTitle,
          'aria-pressed': manual,
          'data-disabled': enabled ? '0' : '1',
          onClick: flip,
        }, [
          h('span', { key: 'prefix', className: 'dsh-ae-prefix' }, '当前'),
          h('span', { key: 'dot', className: 'dsh-ae-dot', 'aria-hidden': 'true' }),
          h('span', { key: 'label' }, enabled ? (manual ? '手动' : '自动') : '已禁用'),
          h('span', {
            key: 'effort',
            className: 'dsh-ae-effort',
            'data-toned': effort === null || effort === undefined ? '0' : '1',
          }, effortText),
        ]),
        h('button', {
          key: 'scope',
          type: 'button',
          className: 'dsh-ae-toggle dsh-ae-scope',
          'data-pinned': explicit ? '1' : '0',
          title: scopeTitle,
          'aria-label': scopeTitle,
          onClick: cycleScope,
        }, [
          h('span', { key: 'prefix', className: 'dsh-ae-prefix' }, '写入'),
          h('span', { key: 'name' }, SCOPE_LABEL[activeScope]),
          explicit ? h('span', { key: 'star', className: 'dsh-ae-star' }, '*') : null,
        ]),
        h('button', {
          key: 'policy',
          type: 'button',
          className: 'dsh-ae-toggle dsh-ae-scope',
          'data-pinned': policyExplicit ? '1' : '0',
          title: '调度策略：' + (POLICY_LABEL[policy] || policy)
            + '（点按循环 经济 → 均衡 → 质量，写入「' + SCOPE_LABEL[activeScope] + '」层）',
          'aria-label': '调度策略',
          onClick: cyclePolicy,
        }, [
          h('span', { key: 'prefix', className: 'dsh-ae-prefix' }, '策略'),
          h('span', { key: 'name' }, POLICY_LABEL[policy] || policy),
        ]),
        h('button', {
          key: 'plan',
          type: 'button',
          className: 'dsh-ae-toggle dsh-ae-scope',
          title: '阈值方案与自定义',
          'aria-label': '阈值方案与自定义',
          onClick: function () { setOpenPanel(!openPanel) },
        }, [
          h('span', { key: 'label' }, '阈值'),
          h('span', { key: 'num', className: 'dsh-ae-effort', 'data-toned': '1' },
            (snapshot && snapshot.thresholds
              ? snapshot.thresholds.offTo + '/' + snapshot.thresholds.lowTo + '/' + snapshot.thresholds.highTo
              : '—/—/—')),
        ]),
        openPanel ? h(PlanPanel, {
          key: 'panel',
          snapshot: snapshot,
          call: call,
          scope: activeScope,
          sessionId: sessionId,
          onApplied: function (value) {
            if (value) setSnapshot(value)
            // 选完就收起面板，不再挡住对话
            setOpenPanel(false)
          },
        }) : null,
      ])
    }

    return {
      inject: ['slots', 'connection'],
      apply(ctx) {
        ctx.effect(function () {
          const style = document.createElement('style')
          style.setAttribute('data-dsh-auto-effort', '')
          style.textContent = CSS
          document.head.appendChild(style)
          return function () {
            if (style.parentNode) style.parentNode.removeChild(style)
          }
        }, 'auto-effort: styles')

        ctx.slots.inject('conversation.input.right', function () {
          return ctx.slots.register({
            name: 'conversation.input.right',
            id: 'auto-effort-toggle',
            order: 20,
            inject: function () {
              return {
                call: function (method, options) {
                  return rpc(ctx, method, options)
                },
              }
            },
          }, Controls)
        })
      },
    }
  },
})



