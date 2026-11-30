/**
 * dsh-response-injector — client half.
 *
 * - Settings: mode (禁用 / 简洁 / 自由) and — in free mode — a block editor
 *   that arranges the injected turn like Scratch blocks: think / code / file /
 *   skill steps plus at least one reply.
 * - Composer bar (`conversation.input.left`), visible only in simple mode.
 *
 * All copy is bilingual. The interface follows DSH's UI language: Chinese when
 * the language is Chinese, English otherwise. Host errors travel as stable
 * error codes and are localized here; the Chinese server text is the fallback.
 * Styling follows the app's own `--dsw-alias-*` theme tokens.
 *
 * @module dsh-response-injector/client
 */

window.__ModuleLoader__.load({
  id: 'dsh-response-injector',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const BASE = '/api/local/dsh-response-injector'

    /* ------------------------------------------------------------- strings */

    const STRINGS = {
      zh: {
        section: '响应注入',
        composerLabel: '预设回复',
        loading: '加载中…',
        modeTitle: '模式',
        modes: {
          disabled: { name: '禁用', desc: '完全不拦截，界面不显示任何东西' },
          simple: { name: '简洁', desc: '输入框下方一条输入，预设纯文本回复' },
          free: { name: '自由', desc: '在设置面板搭积木，编排完整过程' },
        },
        stepsTitle: '步骤编排',
        counter: (n, chars) => `回复块 ${n} 个 · 共 ${chars} 字`,
        badgeAnswer: '答案',
        badgeReply: '回复',
        emptySteps: '还没有步骤。',
        addStep: '＋ 添加步骤',
        manualTitle: '说明书',
        manual: [
          {
            title: '一、概述',
            lines: [
              '本插件提供三种运行模式。禁用模式不进行任何拦截；简洁模式在输入框下方提供单行输入，预设的回复在下一次发送时直接输出；自由模式以步骤积木编排一次完整的回复过程。',
            ],
          },
          {
            title: '二、播放顺序',
            lines: [
              '自由模式的步骤按从上到下的顺序依次播放：非回复块显示于折叠的思考过程，回复块输出回答正文。多个回复块可穿插于步骤之间，以模拟「边说边想」的过程。',
            ],
          },
          {
            title: '三、编排规则',
            lines: [
              '① 至少包含一个「回复」块；② 最后一步必须为「回复」块；③ 两个「回复」块不得相邻。不符合上述规则时，「预设下一次」按钮不可用，宿主端亦会拒绝预设。',
            ],
          },
          {
            title: '四、延时',
            lines: [
              '每个块可在其出现前等待 0–60 秒，总用时为各块延时之和。首块延时为 0 时，内容即时出现。',
            ],
          },
          {
            title: '五、展示性质',
            lines: [
              '代码、文件与技能块仅作展示，不执行、不读取、不调用任何实际功能；其内容可自由编写，用于模拟任意插件、命令或文件。',
            ],
          },
          {
            title: '六、自动重置',
            lines: [
              '默认开启：播放完成后，步骤自动恢复为一个空白「回复」块。关闭后，原有编排予以保留。',
            ],
          },
          {
            title: '七、上限',
            lines: [
              '块数不超过 20；每块不超过 2000 字；全文不超过 8000 字；每块延时不超过 60 秒。',
            ],
          },
          {
            title: '八、数据与安全',
            lines: [
              '预设仅保存在本机配置文件，不调用大模型，不进行网络传输。拦截仅作用于下一条用户消息，一次性生效；标题生成等后台请求不受影响。',
            ],
          },
        ],
        presetNext: '预设下一次',
        busy: '设置中…',
        cancelPreset: '取消预设',
        armedMsg: '已预设。',
        reset: '重置',
        autoReset: '自动重置',
        moveUp: '上移',
        moveDown: '下移',
        remove: '删除',
        delay: '延时（≤60s）',
        blockPlaceholder: {
          reply: '最终回复的内容',
          other: '内容',
        },
        barPlaceholder: '预设回复',
        barPlaceholderArmed: (n) => `已预设 ${n} 字`,
        barTitle: '下一次发送直接输出预设回复，不调用大模型。',
        arm: '设置',
        cancel: '取消',
        errors: {
          disabled: '插件未启用。',
          'reply-empty': '回复不能为空。',
          'reply-too-long': '回复超 20000 字。',
          'use-sequence': '请在设置面板预设。',
          'empty-sequence': '还没有步骤。',
          'too-many-blocks': (p) => `超过 20 块（现 ${p.count}）。`,
          'invalid-type': (p) => `第 ${p.index} 块类型无效。`,
          'block-empty': (p) => `第 ${p.index} 块为空。`,
          'block-too-long': (p) => `第 ${p.index} 块超 2000 字。`,
          'no-reply': '缺少「回复」块。',
          'last-not-reply': '最后一步须为「回复」。',
          'consecutive-replies': (p) => `第 ${p.a}、${p.b} 步连续「回复」。`,
          'too-many-chars': '总字数超 8000。',
        },
      },
      en: {
        section: 'Response injector',
        composerLabel: 'Preset reply',
        loading: 'Loading…',
        modeTitle: 'Mode',
        modes: {
          disabled: { name: 'Disabled', desc: 'No interception; nothing is shown in the UI' },
          simple: { name: 'Simple', desc: 'One bar under the composer for a plain preset reply' },
          free: { name: 'Free', desc: 'Compose a full staged process with blocks in Settings' },
        },
        stepsTitle: 'Steps',
        counter: (n, chars) => `Reply × ${n} · ${chars} chars`,
        badgeAnswer: 'Answer',
        badgeReply: 'Reply',
        emptySteps: 'No steps yet.',
        addStep: '＋ Add step',
        manualTitle: 'Manual',
        manual: [
          {
            title: '1. Overview',
            lines: [
              'This plugin offers three modes. Disabled performs no interception. Simple shows one bar under the composer; the preset reply is returned verbatim on the next send. Free composes a full staged reply from step blocks.',
            ],
          },
          {
            title: '2. Playback order',
            lines: [
              'Free-mode steps play top to bottom: non-reply blocks appear in the collapsed thinking section; reply blocks produce the answer text. Several reply blocks may interleave with steps, simulating an answer that continues while "thinking".',
            ],
          },
          {
            title: '3. Arrangement rules',
            lines: [
              '① At least one Reply block. ② The final step must be a Reply block. ③ Two Reply blocks may not be adjacent. While any rule is violated, "Preset next" is disabled and the host rejects the preset.',
            ],
          },
          {
            title: '4. Delay',
            lines: [
              'Each block may wait 0–60 s before it appears; the total duration is the sum of block delays. A zero-delay first block appears immediately.',
            ],
          },
          {
            title: '5. Display-only nature',
            lines: [
              'Code, file, and skill blocks are display-only: nothing is executed, read, or invoked. Their content is free-form and may simulate any plugin, command, or file.',
            ],
          },
          {
            title: '6. Auto-reset',
            lines: [
              'On by default: after playback, the steps are restored to a single empty Reply block. When off, the arrangement is kept.',
            ],
          },
          {
            title: '7. Limits',
            lines: [
              'At most 20 blocks; 2000 characters per block; 8000 characters in total; at most 60 s of delay per block.',
            ],
          },
          {
            title: '8. Data and safety',
            lines: [
              'Presets are stored only in the local configuration file; no model is called and nothing is sent over the network. The interception applies once, to the very next user message; background calls such as title generation are unaffected.',
            ],
          },
        ],
        presetNext: 'Preset next',
        busy: 'Setting…',
        cancelPreset: 'Clear preset',
        armedMsg: 'Armed.',
        reset: 'Reset',
        autoReset: 'Auto-reset',
        moveUp: 'Move up',
        moveDown: 'Move down',
        remove: 'Remove',
        delay: 'Delay (≤60s)',
        blockPlaceholder: {
          reply: 'The final answer text',
          other: 'Content',
        },
        barPlaceholder: 'Preset reply',
        barPlaceholderArmed: (n) => `Armed (${n} chars)`,
        barTitle: 'The next send returns this preset reply; the model is not called.',
        arm: 'Set',
        cancel: 'Cancel',
        errors: {
          disabled: 'Plugin disabled.',
          'reply-empty': 'Reply is empty.',
          'reply-too-long': 'Reply exceeds 20000 chars.',
          'use-sequence': 'Arm from Settings.',
          'empty-sequence': 'No steps yet.',
          'too-many-blocks': (p) => `More than 20 blocks (now ${p.count}).`,
          'invalid-type': (p) => `Block ${p.index} has an invalid type.`,
          'block-empty': (p) => `Block ${p.index} is empty.`,
          'block-too-long': (p) => `Block ${p.index} exceeds 2000 chars.`,
          'no-reply': 'Missing a Reply block.',
          'last-not-reply': 'Last step must be a Reply.',
          'consecutive-replies': (p) => `Steps ${p.a}, ${p.b} are consecutive replies.`,
          'too-many-chars': 'Total exceeds 8000 chars.',
        },
      },
    }
    const BLOCK_LABELS = { zh: { think: '思考', code: '代码', file: '文件', skill: '技能', reply: '回复' }, en: { think: 'Think', code: 'Code', file: 'File', skill: 'Skill', reply: 'Reply' } }
    const BLOCK_ORDER = ['think', 'code', 'file', 'skill', 'reply']

    /** Active copy for the current interface language. */
    function t() {
      const language = typeof navigator === 'object' && typeof navigator.language === 'string' ? navigator.language : 'en'
      return language.toLowerCase().startsWith('zh') ? STRINGS.zh : STRINGS.en
    }

    /** Localize a host error envelope by its code; server text is the fallback. */
    function localizeError(cause) {
      const body = cause !== null && typeof cause === 'object' && cause.body !== null && typeof cause.body === 'object' ? cause.body : null
      if (body !== null && typeof body.code === 'string') {
        const copy = t().errors[body.code]
        if (typeof copy === 'function') return copy(body.params ?? {})
        if (typeof copy === 'string') return copy
      }
      return cause instanceof Error ? cause.message : String(cause)
    }

    /* ------------------------------------------------------- theme + css */

    const CSS = [
      '.ri-cfg{display:flex;flex-direction:column;gap:12px;max-width:640px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;user-select:none}',
      '.ri-cfg__card{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px}',
      '.ri-cfg__cardHead{display:flex;align-items:center;gap:6px;min-height:20px}',
      '.ri-cfg__cardTitle{font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.ri-cfg__modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
      '.ri-cfg__modeBtn{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;font:inherit}',
      '.ri-cfg__modeBtn:hover{border-color:var(--dsw-alias-state-business-primary)}',
      '.ri-cfg__modeBtn.is-active{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-active)}',
      '.ri-cfg__modeName{font-size:13px;font-weight:500}',
      '.ri-cfg__modeDesc{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.ri-cfg__inp{box-sizing:border-box;width:100%;min-height:28px;padding:4px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;outline:none;user-select:text}',
      '.ri-cfg__inp:focus{border-color:var(--dsw-alias-state-business-primary)}',
      '.ri-cfg__blocks{display:flex;flex-direction:column;gap:8px}',
      '.ri-cfg__block{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px}',
      '.ri-cfg__blockHead{display:flex;align-items:center;gap:6px}',
      '.ri-cfg__blockNo{flex:none;font-size:11px;color:var(--dsw-alias-label-tertiary);min-width:18px}',
      '.ri-cfg__blockSel{box-sizing:border-box;min-height:28px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;outline:none;cursor:pointer;user-select:none}',
      '.ri-cfg__blockSel:focus{border-color:var(--dsw-alias-state-business-primary)}',
      '.ri-cfg__blockSel option{background:var(--dsw-alias-bg-module-platform,#fff);color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer}',
      '.ri-cfg__badge{flex:none;margin-left:auto;padding:0 6px;border-radius:6px;background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-state-business-primary);font-size:11px;line-height:18px}',
      '.ri-cfg__area{box-sizing:border-box;width:100%;min-height:56px;padding:5px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;resize:vertical;outline:none;user-select:text}',
      '.ri-cfg__area:focus{border-color:var(--dsw-alias-state-business-primary)}',
      '.ri-cfg__blockFoot{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.ri-cfg__delay{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.ri-cfg__count{font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.ri-cfg__count.is-over{color:var(--dsw-alias-state-error-primary)}',
      '.ri-cfg__btn{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);border-radius:8px;padding:4px 14px;font:inherit;font-size:12px;line-height:20px;cursor:pointer;white-space:nowrap}',
      '.ri-cfg__btn:hover:not(:disabled):not(.is-primary):not(.is-danger):not(.is-ghost){background:var(--dsw-alias-interactive-bg-hover)}',
      '.ri-cfg__btn:disabled{opacity:.5;cursor:default}',
      '.ri-cfg__btn.is-primary{border-color:var(--dsw-alias-button-info-fill);background:var(--dsw-alias-button-info-fill);color:#fff}',
      '.ri-cfg__btn.is-primary:hover:not(:disabled){border-color:var(--dsw-alias-button-info-hover);background:var(--dsw-alias-button-info-hover)}',
      '.ri-cfg__btn.is-danger{color:var(--dsw-alias-label-tertiary)}',
      '.ri-cfg__btn.is-danger:hover:not(:disabled){border-color:var(--dsw-alias-state-error-secondary);color:var(--dsw-alias-state-error-primary)}',
      '.ri-cfg__btn.is-reset:hover:not(:disabled){background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);color:#fff}',
      '.ri-cfg__btn.is-ghost{border-style:dashed;color:var(--dsw-alias-label-secondary)}',
      '.ri-cfg__btn.is-sm{padding:2px 10px}',
      '.ri-cfg__actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.ri-cfg__toggle{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '.ri-cfg__toggle input[type=checkbox]{width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-state-business-primary);cursor:pointer}',
      '.ri-cfg__manual{font-size:12px;color:var(--dsw-alias-label-tertiary);user-select:text}',
      '.ri-cfg__manual summary{cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary);user-select:none}',
      '.ri-cfg__manualBody{margin-top:8px;display:flex;flex-direction:column;gap:10px}',
      '.ri-cfg__manualHead{font-weight:500;color:var(--dsw-alias-label-secondary);margin-bottom:2px}',
      '.ri-cfg__manualP{margin:0;line-height:18px}',
      '.ri-cfg__msg{font-size:12px;color:var(--dsw-alias-state-success-primary)}',
      '.ri-cfg__msg.is-err{color:var(--dsw-alias-state-error-primary)}',
      '.ri-cfg__err-inline{font-size:11px;line-height:16px;color:var(--dsw-alias-state-error-primary);max-width:280px;white-space:normal;overflow-wrap:anywhere}',
      '.ri-cfg__hint{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.ri-cfg__hint.is-warn{color:var(--dsw-alias-state-warning-primary,#b8860b)}',
      '.ri-bar{display:flex;align-items:center;gap:6px;padding:2px 0;user-select:none}',
      '.ri-bar__inp{box-sizing:border-box;flex:1;min-width:0;min-height:26px;padding:3px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px;outline:none;user-select:text}',
      '.ri-bar__inp:focus{border-color:var(--dsw-alias-state-business-primary)}',
      '.ri-bar__err{font-size:11px;color:var(--dsw-alias-state-error-primary);white-space:nowrap}',
    ].join('\n')

    let cssInjected = false
    function injectCss() {
      if (cssInjected || typeof document === 'undefined') return
      cssInjected = true
      try {
        if (document.querySelector('style[data-plugin-css="dsh-response-injector"]') !== null) return
        const tag = document.createElement('style')
        tag.dataset.plugin = 'dsh-response-injector'
        tag.dataset.pluginCss = 'dsh-response-injector'
        tag.textContent = CSS
        document.head.appendChild(tag)
      } catch {
        // Styling must never break the plugin.
      }
    }

    async function api(path, options = {}) {
      const response = await fetch(`${BASE}${path}`, {
        credentials: 'include',
        ...options,
        headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok || body?.ok === false) {
        throw Object.assign(
          new Error(typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`),
          { body },
        )
      }
      return body
    }

    /* ---------------------------------------------------------------- composer */

    function ComposerEntry(props) {
      const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : ''
      const [reply, setReply] = useState('')
      const [state, setState] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')

      const refresh = () => api('/state').then((body) => setState(body)).catch(() => {})

      useEffect(() => {
        injectCss()
        refresh()
        const timer = setInterval(refresh, 1500)
        return () => clearInterval(timer)
      }, [])

      // Simple mode auto-reset: once the armed reply has been consumed (not
      // manually cancelled), the input clears itself.
      const turnRef = useRef(null)
      useEffect(() => {
        const current = state === null
          ? null
          : { armed: state.armed, interceptions: state.diagnostics?.interceptions ?? 0 }
        const previous = turnRef.current
        if (previous !== null && previous.armed !== null && current !== null && current.armed === null) {
          if (current.interceptions > previous.interceptions) setReply('')
        }
        turnRef.current = current
      }, [state])

      const mode = state?.config?.mode ?? 'disabled'
      const armed = state?.armed ?? null
      if (mode !== 'simple') return null

      const arm = async () => {
        setBusy(true)
        setError('')
        try {
          await api('/state', {
            method: 'POST',
            body: JSON.stringify({ reply, sessionId: sessionId.length > 0 ? sessionId : undefined }),
          })
          await refresh()
        } catch (cause) {
          setError(localizeError(cause))
        } finally {
          setBusy(false)
        }
      }

      const clearArm = async () => {
        setError('')
        try {
          await api('/state', { method: 'POST', body: JSON.stringify({ clear: true }) })
          await refresh()
        } catch (cause) {
          setError(localizeError(cause))
        }
      }

      const copy = t()
      return h(
        'div',
        { className: 'ri-bar', title: copy.barTitle },
        h('input', {
          name: 'injector-reply',
          autoComplete: 'off',
          className: 'ri-bar__inp',
          value: reply,
          placeholder: armed !== null ? copy.barPlaceholderArmed(armed.replyLength) : copy.barPlaceholder,
          onChange: (event) => setReply(event.target.value),
        }),
        armed !== null
          ? h('button', { type: 'button', className: 'ri-cfg__btn is-sm', onClick: clearArm, disabled: busy }, copy.cancel)
          : h('button', { type: 'button', className: 'ri-cfg__btn is-sm is-primary', onClick: arm, disabled: busy || reply.trim() === '' }, busy ? copy.busy : copy.arm),
        error !== '' ? h('span', { className: 'ri-bar__err' }, error) : null,
      )
    }

    /* ----------------------------------------------------------------- settings */

    function BlockRow(props) {
      const { block, index, total, onChange, onMove, onRemove, isLastReply } = props
      const copy = t()
      const labels = BLOCK_LABELS[copy === STRINGS.zh ? 'zh' : 'en']
      const length = [...block.text].length
      return h('div', { className: 'ri-cfg__block' },
        h('div', { className: 'ri-cfg__blockHead' },
          h('span', { className: 'ri-cfg__blockNo' }, String(index + 1)),
          h('select', {
            name: `injector-block-type-${index}`,
            className: 'ri-cfg__blockSel',
            value: block.type,
            onChange: (event) => onChange(index, { ...block, type: event.target.value }),
          }, BLOCK_ORDER.map((type) => h('option', { key: type, value: type }, labels[type]))),
          block.type === 'reply' ? h('span', { className: 'ri-cfg__badge' }, isLastReply ? copy.badgeAnswer : copy.badgeReply) : null,
          h('span', { style: { flex: 1 } }),
          h('button', { type: 'button', className: 'ri-cfg__btn is-sm', disabled: index === 0, onClick: () => onMove(index, index - 1), title: copy.moveUp }, '▲'),
          h('button', { type: 'button', className: 'ri-cfg__btn is-sm', disabled: index === total - 1, onClick: () => onMove(index, index + 1), title: copy.moveDown }, '▼'),
          h('button', { type: 'button', className: 'ri-cfg__btn is-sm is-danger', onClick: () => onRemove(index), title: copy.remove }, '✕'),
        ),
        h('textarea', {
          name: `injector-block-text-${index}`,
          maxLength: 2000,
          className: 'ri-cfg__area',
          rows: 2,
          value: block.text,
          placeholder: block.type === 'reply' ? copy.blockPlaceholder.reply : copy.blockPlaceholder.other,
          onChange: (event) => onChange(index, { ...block, text: event.target.value }),
        }),
        h('div', { className: 'ri-cfg__blockFoot' },
          h('label', { className: 'ri-cfg__delay' },
            copy.delay,
            h('input', {
              name: `injector-block-delay-${index}`,
              className: 'ri-cfg__inp',
              style: { width: '72px', minHeight: '24px', fontSize: '11px' },
              type: 'number', min: 0, max: 60, step: 1,
              value: String((block.delayMs ?? 0) / 1000),
              onChange: (event) => {
                const seconds = Math.min(60, Math.max(0, Number(event.target.value) || 0))
                onChange(index, { ...block, delayMs: Math.round(seconds * 1000) })
              },
            }),
            's',
          ),
          h('span', { className: 'ri-cfg__count' + (length >= 2000 ? ' is-over' : '') }, `${length} / 2000`),
        ),
      )
    }

    function SettingsPage() {
      const [config, setConfig] = useState(null)
      const [armed, setArmed] = useState(null)
      const [blocks, setBlocks] = useState([])
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')

      const refresh = () =>
        api('/state')
          .then((body) => {
            setConfig(body.config)
            setArmed(body.armed)
            if (Array.isArray(body.config.sequence) && body.config.sequence.length > 0) {
              setBlocks(body.config.sequence.map((block) => ({ ...block })))
            }
          })
          .catch(() => {})

      useEffect(() => {
        injectCss()
        // Initial load seeds one reply block when no steps are stored yet;
        // later polls only mirror a non-empty sequence, so edits are untouched.
        api('/state')
          .then((body) => {
            setConfig(body.config)
            setArmed(body.armed)
            const stored = Array.isArray(body.config.sequence) ? body.config.sequence : []
            setBlocks(stored.length > 0
              ? stored.map((block) => ({ ...block }))
              : [{ type: 'reply', text: '', delayMs: 0 }])
          })
          .catch(() => {})
        const timer = setInterval(refresh, 1500)
        return () => clearInterval(timer)
      }, [])

      const saveConfig = async (patch) => {
        setError('')
        try {
          const body = await api('/config', { method: 'POST', body: JSON.stringify(patch) })
          setConfig(body.config)
          return true
        } catch (cause) {
          setError(localizeError(cause))
          return false
        }
      }

      const setMode = (mode) => saveConfig({ mode })

      const persistBlocks = async (next) => {
        setBlocks(next)
        return saveConfig({ mode: 'free', sequence: next })
      }

      const addBlock = () => persistBlocks([...blocks, { type: 'think', text: '', delayMs: 0 }])
      const changeBlock = (index, block) => {
        const next = blocks.slice()
        next[index] = block
        persistBlocks(next)
      }
      const removeBlock = (index) => persistBlocks(blocks.filter((_, i) => i !== index))
      const moveBlock = (from, to) => {
        const next = blocks.slice()
        const [block] = next.splice(from, 1)
        next.splice(to, 0, block)
        persistBlocks(next)
      }

      const arm = async () => {
        setBusy(true)
        setError('')
        try {
          await api('/config', { method: 'POST', body: JSON.stringify({ mode: 'free', sequence: blocks }) })
          await api('/state', { method: 'POST', body: JSON.stringify({ useSequence: true }) })
          await refresh()
        } catch (cause) {
          setError(localizeError(cause))
        } finally {
          setBusy(false)
        }
      }

      const clearArm = async () => {
        setError('')
        try {
          await api('/state', { method: 'POST', body: JSON.stringify({ clear: true }) })
          await refresh()
        } catch (cause) {
          setError(localizeError(cause))
        }
      }

      const resetBlocks = async () => {
        setError('')
        if (armed !== null) {
          try {
            await api('/state', { method: 'POST', body: JSON.stringify({ clear: true }) })
          } catch {
            // Reset must not fail when nothing was armed.
          }
        }
        const next = [{ type: 'reply', text: '', delayMs: 0 }]
        setBlocks(next)
        await saveConfig({ mode: 'free', sequence: next })
        await refresh()
      }

      if (config === null) return h('div', { className: 'ri-cfg' }, t().loading)

      const copy = t()
      const replyIndexes = blocks.map((block, i) => (block.type === 'reply' ? i : -1)).filter((i) => i >= 0)
      const lastIsReply = blocks.length > 0 && blocks[blocks.length - 1].type === 'reply'
      let consecutiveReply = -1
      for (let i = 0; i < blocks.length - 1; i += 1) {
        if (blocks[i].type === 'reply' && blocks[i + 1].type === 'reply') { consecutiveReply = i; break }
      }
      const totalChars = blocks.reduce((sum, block) => sum + [...block.text].length, 0)

      const modeOptions = ['disabled', 'simple', 'free'].map((id) => ({ id, ...copy.modes[id] }))

      return h('div', { className: 'ri-cfg' },
        h('div', { className: 'ri-cfg__card' },
          h('div', { className: 'ri-cfg__cardHead' },
            h('span', { className: 'ri-cfg__cardTitle' }, copy.modeTitle),
          ),
          h('div', { className: 'ri-cfg__modes' },
            modeOptions.map((option) =>
              h('button', {
                key: option.id,
                type: 'button',
                className: 'ri-cfg__modeBtn' + (config.mode === option.id ? ' is-active' : ''),
                onClick: () => setMode(option.id),
              },
                h('span', { className: 'ri-cfg__modeName' }, option.name),
                h('span', { className: 'ri-cfg__modeDesc' }, option.desc),
              ),
            ),
          ),
        ),

        config.mode === 'free'
          ? h('div', { className: 'ri-cfg__card' },
              h('div', { className: 'ri-cfg__cardHead' },
                h('span', { className: 'ri-cfg__cardTitle' }, copy.stepsTitle),
                h('span', { style: { flex: 1 } }),
                h('span', { className: 'ri-cfg__count' }, copy.counter(replyIndexes.length, totalChars)),
              ),
              blocks.length > 0
                ? h('div', { className: 'ri-cfg__blocks' },
                    blocks.map((block, index) => h(BlockRow, {
                      key: `${index}-${block.type}`,
                      block, index, total: blocks.length,
                      onChange: changeBlock, onMove: moveBlock, onRemove: removeBlock,
                      isLastReply: block.type === 'reply' && index === blocks.length - 1,
                    })),
                  )
                : h('p', { className: 'ri-cfg__hint' }, copy.emptySteps),
              h('button', {
                type: 'button',
                className: 'ri-cfg__btn is-ghost',
                onClick: addBlock,
                disabled: blocks.length >= 20,
              }, copy.addStep),
              h('div', { className: 'ri-cfg__actions' },
                armed !== null
                  ? h('button', { type: 'button', className: 'ri-cfg__btn', onClick: clearArm, disabled: busy }, copy.cancelPreset)
                  : h('button', {
                      type: 'button',
                      className: 'ri-cfg__btn is-primary',
                      onClick: arm,
                      disabled: busy || replyIndexes.length === 0 || !lastIsReply || consecutiveReply !== -1,
                    }, busy ? copy.busy : copy.presetNext),
                armed !== null ? h('span', { className: 'ri-cfg__msg' }, copy.armedMsg) : null,
                error !== '' ? h('span', { className: 'ri-cfg__err-inline' }, error) : null,
                h('span', { style: { flex: 1 } }),
                h('button', { type: 'button', className: 'ri-cfg__btn is-ghost is-reset', onClick: resetBlocks, disabled: busy }, copy.reset),
              ),
              h('div', { className: 'ri-cfg__actions' },
                h('label', { className: 'ri-cfg__toggle' },
                  h('input', {
                    name: 'injector-autoreset',
                    type: 'checkbox',
                    checked: config.autoReset !== false,
                    onChange: (event) => saveConfig({ autoReset: event.target.checked }),
                  }),
                  copy.autoReset,
                ),
              ),
              h('details', { className: 'ri-cfg__manual' },
                h('summary', null, copy.manualTitle),
                h('div', { className: 'ri-cfg__manualBody' },
                  copy.manual.map((section, index) => h('div', { key: index, className: 'ri-cfg__manualSection' },
                    h('div', { className: 'ri-cfg__manualHead' }, section.title),
                    section.lines.map((line, lineIndex) => h('p', { key: lineIndex, className: 'ri-cfg__manualP' }, line)),
                  )),
                ),
              ),
            )
          : null,
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        try {
          ctx.slots.inject('settings.section', function* () {
            yield ctx.slots.register(
              {
                name: 'settings.section',
                id: 'dsh-response-injector',
                order: 40,
                label: () => t().section,
                inject: () => ({}),
              },
              SettingsPage,
            )
          })
        } catch (error) {
          console.error('[dsh-response-injector] settings slot failed', error)
        }
        try {
          ctx.slots.inject('conversation.input.left', () =>
            ctx.slots.register(
              {
                name: 'conversation.input.left',
                id: 'dsh-response-injector',
                order: 40,
                label: () => t().composerLabel,
              },
              ComposerEntry,
            ),
          )
        } catch (error) {
          console.error('[dsh-response-injector] composer slot failed', error)
        }
      },
    }
  },
})
