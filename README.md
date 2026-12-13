# 对页 Duoread

一款开源的 Chrome 英译中插件。打开英文网页，点击「翻译全文」，或圈定首尾两段。新标签页中左边是原文，右边是中文，按段落对齐。两栏一起滚动，代码块只展示一次。

![浅色双栏阅读器](docs/reader.png)

[插件弹窗](docs/popup.png) · [深色阅读页](docs/dark.png) · [MIT 许可](LICENSE)

截图来自浏览器端到端测试，使用自编示例文章和固定译文。实际译文和速度由所选模型决定。

## 安装

使用桌面版 Chrome 120 或更高版本。已有插件目录的用户可以跳过源码构建。

1. 下载压缩包后先解压。选择一个能长期保留的位置，找到直接包含 `manifest.json` 的文件夹。
2. 在 Chrome 地址栏打开 `chrome://extensions/`，打开右上角「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择上一步找到的文件夹。可以在工具栏的扩展程序菜单中固定「对页」。
4. 点击「对页」→「配置翻译模型」。安装后请保留已加载的文件夹。

参见 [Chrome 加载已解压扩展的步骤](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)。

## 连接模型

准备一个兼容 OpenAI Chat Completions 协议、能按要求输出 JSON 的模型。无需创建对页账号。

| 设置项 | 填写方法 |
| --- | --- |
| API 地址 | 填服务商的基础地址，包括所需的版本路径。插件会追加 `/chat/completions`，也接受已经带有这个后缀的完整地址。 |
| API Key | 填该服务的密钥，不加 Bearer 前缀。仅本机服务允许留空。 |
| 模型名称 | 填接口实际使用的 Model ID，注意大小写。 |

远程接口使用 HTTPS。本机服务还可用 `http://localhost` 或 `http://127.0.0.1`，例如已自行启动且支持该协议的 `http://127.0.0.1:11434/v1`。
不支持额外的 URL 查询参数、登录跳转、只实现 Responses 协议的接口或必须流式返回的接口。

点击「测试连接」并允许访问你信任的接口网站。测试会发送一条简短请求，可能产生少量费用。连接成功后点击「保存配置」。测试连接仅检查接口能否返回文本，无法保证模型遵守翻译格式。更换服务源会清空输入框中的旧密钥。

## 阅读和翻译

- **快速翻译**默认启用。短文一般只需一次请求。长文先发较小的首批段落，其余批次并发处理，最多同时三批。每批完成后在对应的位置填入译文。
- **专业翻译**先根据标题、章节和正文分析领域与术语。超过 12,000 字符的正文会从首、中、尾多个位置取样。各批次共享同一份术语表。通常比快速模式多一次请求。插件记住上次选择。
- **翻译全文**自动提取已加载的正文。在分页、长列表或动态页面中，可先滚动加载需要阅读的部分。
- **选择翻译区域**依次点击起点和终点，再点「翻译选区」。包含两端，可反向选择。连续点同一段可只翻译该段。选错可重选，按 Esc 退出。范围根据文档顺序计算，多栏页面的视觉顺序有时与文档顺序不同。
- **阅读页**用 Aa 调整字号，点击字号数值恢复默认值。太阳和月亮切换明暗主题，点击左上角域名返回原文。链接在新标签页打开。
- **错误恢复**会自动补译漏段或标记受损的段落一次。遇到接口错误，请检查模型配置和额度，再点「重试」。只重新请求未完成的段落。专业分析失败时也可改用快速翻译。

## 数据与权限

- 没有后台代理服务、遥测或云端历史记录。翻译请求从扩展页直接发往你选择的接口。请确认服务商的数据政策和计费规则，敏感网页建议使用可信的本机模型。
- 请求中会包含网站域名、标题、相关章节、所选或提取的正文和必要的段落上下文。选区模式也会发送页面标题。插件不会主动附带完整页面地址、链接目标或网页 Cookie。正文中直接出现的地址、姓名等仍属于正文内容。
- 插件排除常见表单、可编辑区和隐藏元素。独立代码块留在本地，行内代码使用占位符。自动识别可能有遗漏，尤其是纯文本呈现的代码和特殊网页组件。
- `activeTab` 和 `scripting` 用于主动点击后读取当前页。`storage` 用于保存本机设置和会话进度。插件在测试或保存模型时请求对应网站的可选访问权限。可在 Chrome 扩展详情页管理已有授权。
- API Key 在 `chrome.storage.local` 中保存，访问限制为扩展可信上下文，未额外加密。请勿共享浏览器配置文件。原文和进度保存在 `chrome.storage.session`，刷新同一个阅读页可复用已完成的译文。关闭阅读标签页会清理该任务。会话空间不足时请关闭闲置阅读页或分段翻译。
- Chrome 权限说明见 [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)、[可选权限](https://developer.chrome.com/docs/extensions/reference/api/permissions) 和 [存储 API](https://developer.chrome.com/docs/extensions/reference/api/storage)。

## 使用边界

支持普通 HTTP 和 HTTPS 网页的主文档。Chrome 内部页面、扩展商店、内置 PDF 阅读器、跨框架内容和未加载的虚拟列表不在本版支持范围内。选区按 DOM 元素选择。表格以逐行文本展示，复杂交互组件、图片和页面样式不会复刻。请在翻译期间保持阅读页打开。

## 本地开发

使用 Node.js 22.12+ 和 npm。项目采用 Vue 3、TypeScript、WXT、Manifest V3 和 Mozilla Readability。

```sh
npm ci
npm run check
npm test
npm run build
```

完成后加载 `.output/chrome-mv3/`。改动后重新构建并在扩展管理页点「重新加载」。`npm run zip` 可生成发布压缩包，`npm run icons` 可从 `public/mark.svg` 重新生成图标。

浏览器回归测试使用 Playwright 的独立 Chromium、临时配置文件、虚构网页和模拟接口，不需要密钥。测试副本仅为模拟接口预授予 `https://mock.invalid/*`，正式安装包没有预授权网站。

```sh
npx playwright install chromium --no-shell
npm run test:e2e
```

测试覆盖隐藏内容排除、链接和代码还原、反向跨容器选区、领域术语共享、会话恢复、重试和关闭清理。修改翻译策略可从 `core/translate.ts` 入手。模型请求在 `core/model.ts`，提取与选区在 `core/extract.ts` 和 `core/selector.ts`，阅读器在 `entrypoints/reader/`。

第三方组件的许可与署名见 [NOTICE](public/NOTICE.txt)。
