# dsh-response-injector

**English** | [中文](README-zh.md)

Arm a canned reply; the next user turn returns it verbatim — **the model is never called**.
Without an arm, everything runs as usual.

## Modes

| Mode | Behavior |
|---|---|
| Disabled | No interception; nothing is shown in the UI |
| Simple | One bar under the composer: arm a plain reply, output instantly, **no thinking content** |
| Free | Composer bar hidden; in Settings, arrange blocks — think / code / file / skill (display only, never executed) plus at least one Reply block |

Free-mode rules: blocks play in order; several Reply blocks may interleave; the last step must be a
Reply; two Replies may not be adjacent. Per-block delay 0–60 s; the total duration is the sum.
Limits: 20 blocks, 2000 chars each, 8000 in total. "Auto-reset" is on by default: after it plays,
the blocks return to a single Reply block.

## How it works

The plugin intercepts `llm/stream` once: a synthetic stream replaces the provider call, and the
reply lands as an ordinary assistant message in the session. The arm is one-shot; background
calls such as title generation are never intercepted.

The mechanism follows the MIT-licensed DSH plugin [dsh-ai-voice](https://github.com/xcm1145/dsh-ai-voice).

## Interface language

All copy is bilingual and follows DSH's UI language: Chinese in Chinese, English otherwise.

## Install

Requires DSH ≥ 0.2.0.

```sh
dsh plugin --profile <profile> add dsh-response-injector
```

## Development

```sh
git clone https://github.com/aaaLittleCloud/dsh-response-injector
dsh plugin --profile dev add file:./dsh-response-injector

npm test    # 17 host-logic tests, offline
```

## Citation

```bibtex
@misc{aaalittlecloud2026responseinjector,
  author       = {aaaLittleCloud},
  title        = {dsh-response-injector: Canned replies without a model call for DeepSeek Harness},
  year         = {2026},
  howpublished = {\url{https://github.com/aaaLittleCloud/dsh-response-injector}}
}
```

## License

MIT
