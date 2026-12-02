# Vane

在 Nimi 中结合联网检索与本地文档开展深度研究，通过可点击的来源引用核验依据，并随时回到私有研究库继续阅读与导出。本应用基于开源项目 [ItzCrazyKns/Vane](https://github.com/ItzCrazyKns/Vane)（MIT 许可）适配。

## 核心能力

- **多源联网研究**：通过自配的 SearxNG 服务检索网页（Web）、学术（Academic）与社区（Social）来源，按极速（Speed）、均衡（Balanced）或深度（Quality）模式执行多步研究。
- **文档上传与检索问答**：上传 PDF、DOCX 或纯文本文档（单文件最大 20 MiB，单次最多勾选 20 份），使用 Nimi 向量模型建立索引并开展基于原文的问答。
- **引用溯源与段落核验**：每条回答附带来源卡片与编号引用；网页出处可直接打开核对，文档引用可点击编号当场查看命中的原文段落。
- **研究库与导出**：在 Library 中回看历史研究与来源记录，并将对话连同网页链接和文档摘录导出为 Markdown 或 PDF。

## 快速开始

1. 在 Windows 或 Apple Silicon Mac 上从 **Nimi Home** 打开 **Vane**。
2. 进入 **Settings → AI models**，选择支持工具调用（Tools）和结构化输出（Structured Output）的 Nimi 文本生成模型；文档索引与检索重排还需要配置文本向量（Embedding）模型。
3. 如需联网搜索，进入 **Settings → Search**，填写支持 JSON 查询的 SearxNG 服务地址，点击 **Test connection** 测试通过后保存。Vane 不内置 SearxNG 服务，也不提供默认公共搜索节点。
4. 回到主页选择搜索来源与研究模式，按需附加文档并提出问题，随后在回答中查看研究步骤与编号引用。

## 配合 PC 工作区使用网页端与 Android 预览版

- 在主 PC 上通过 Nimi Home 保持 **PC 版 Vane 0.1.10 或更高版本** 运行；研究由主 PC 执行并保存；模型按你选择的本机或云端配置运行。
- 可从 [Nimi 应用商店页](https://nimi.ai/apps/vane) 点击 **Open in browser**，或直接访问 [vane.nimi.xyz](https://vane.nimi.xyz/)，使用同一 Nimi 账号登录。
- 首次使用时，先在 PC 端 Nimi Home 确认 `https://vane.nimi.xyz` 来源，再进入 **Integrations → Vane PC research workspace** 授予所需的研究操作权限。
- 网页端支持发起检索、上传文档、查看引用、停止研究、回看 Library 历史与导出结果。在网页的 **Settings → AI models** 可一键应用本机已选模型，或为 Vane 保存文本与嵌入模型。同一 Nimi 账号的网页和 PC 共用 Vane 的模型配置。SearxNG 地址由 PC 管理；获准读取研究库的客户端可以查看已保存对话和引用段落。
- 短暂断连时可以继续编辑草稿。连接恢复后再提交；已经开始的研究会在 PC 上继续。登录有效时刷新页面，可从 Library 重新打开结果。通过连接控件退出 Vane 会关闭当前工作区。
- Android 版目前仅提供本地测试预览，并非公开发行版本；同样依赖运行中的 PC 工作区与独立来源确认，选择文档后需先点击 **Upload to PC** 完成索引再提交提问，并通过系统文件对话框导出结果。

## 数据去向与使用限制

- **数据存放与传输**：对话记录、上传文档与搜索设置保存在本机 PC 的 Nimi 托管应用存储中；联网检索词发往你自行配置的 SearxNG 服务；提问与命中的文档片段按你在 Nimi 中选定的本机（Local）或云端（Cloud）模型路由处理。
- **任务进度与中断**：研究过程可随时手动停止。在 PC 版 Vane 持续运行期间，离开并重新打开对话可继续观察实时进度而不会重复调用工具；退出 PC 版 Vane 后，未完成任务会标记为已中断且不会自动续跑。临时上传与大响应传输在 30 分钟后或 PC 版退出时失效，不影响已保存对话与已完成索引的文档。
- **切换模型说明**：仅更换文本生成模型无需重新上传文档；若更换向量模型，请移除旧附件并重新上传以重建索引。
- **已知限制**：外部搜索服务可能出现超时或结果不全，引用仅用于核对证据而非保证回答完全无误。Markdown 导出保留文档名与检索段落；PDF 为纯文本导出，复杂排版与非拉丁字符渲染尚未验证。朗读功能依赖系统或浏览器的语音合成支持；未发送草稿不保证在完整重启后保留。

## 帮助与反馈

如遇故障或集成问题，请前往 [github.com/nimiplatform/Vane/issues](https://github.com/nimiplatform/Vane/issues) 提交反馈，附上应用版本、失败操作、Nimi Runtime 状态与报错信息，并在提交前移除凭据、会话令牌、私人文档与隐私查询内容。
