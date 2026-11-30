# dsh-response-injector

[English](README.md) | **中文**

预设一条回复：下一次发送直接输出，**不调用大模型**。没有预设则一切照常。

## 模式

| 模式 | 行为 |
|---|---|
| 禁用 | 不拦截，界面不显示 |
| 简洁 | 输入框下方一条输入：预设纯文本回复，立即输出，**无思考过程** |
| 自由 | 输入框下方不显示；在设置面板搭积木：思考/代码/文件/技能（仅展示，不真正执行）+ 至少一个「回复」块 |

自由模式规则：按顺序播放；允许多个「回复」块穿插；最后一步必须是「回复」；不能连续两个「回复」。
每块延时 0–60 秒，总用时为各块之和。上限：20 块、每块 2000 字、总共 8000 字。
默认勾选「自动重置」：播放后积木回到一个「回复」块。

## 原理

插件在 `llm/stream` 上拦截一次：命中时返回合成流，回复以普通助手消息落入会话历史。
预设一次性消费；标题生成等后台请求不受影响。

机制参考了 MIT 协议的同生态插件 [dsh-ai-voice](https://github.com/xcm1145/dsh-ai-voice)。

## 界面语言

界面文字中英双语，跟随 DSH 界面语言；非中文一律显示英文。

## 安装

需要 DSH ≥ 0.2.0。

```sh
dsh plugin --profile <profile> add dsh-response-injector
```

## 开发

```sh
git clone https://github.com/aaaLittleCloud/dsh-response-injector
dsh plugin --profile dev add file:./dsh-response-injector

npm test    # 17 个宿主逻辑测试，无需网络
```

## 引用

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
