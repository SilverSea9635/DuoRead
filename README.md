# 对页 Duoread

一款开源的英译中阅读工具，提供 Chrome 扩展和 Tampermonkey（油猴）脚本两种安装方式。打开英文网页，点击「翻译全文」，或圈定首尾两段。新标签页中左边是原文，右边是中文，按段落对齐。两栏一起滚动，代码块只展示一次。

![浅色双栏阅读器](docs/reader.png)

[Chrome 弹窗](docs/popup.png) · [油猴面板](docs/userscript.png) · [深色阅读页](docs/dark.png) · [MIT 许可](LICENSE)

截图来自浏览器端到端测试，使用自编示例文章和固定译文。实际译文和速度由所选模型决定。

## 安装

两种版本任选其一。它们共用正文提取、翻译逻辑和阅读器，各自保存模型配置与阅读偏好。

### Tampermonkey 脚本

1. 安装 [Tampermonkey](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)。在 `chrome://extensions/` 打开它的详情，启用「允许运行用户脚本」。开关位置和旧版 Chrome 的设置方法见 [官方说明](https://www.tampermonkey.net/faq.php?ext=iikm&q=Q209&version=5.3.3)。
2. 拿到 `duoread.user.js`。从源码构建时，运行 `npm ci` 和 `npm run build:userscript`，文件在 `.output/duoread.user.js`。
3. 在 Tampermonkey 中选择「添加新脚本」，用文件的完整内容替换编辑器中的模板，保存并确认安装。首次安装需要能访问 jsDelivr 以加载两个固定版本的依赖。
4. 刷新英文网页，按 **Alt + Shift + D**（macOS 用 **⌥ + ⇧ + D**）打开面板，选择「配置翻译模型」。快捷键冲突时也可从 Tampermonkey 菜单打开面板、设置、全文翻译或选区翻译。
5. 首次测试连接或翻译时，Tampermonkey 可能会询问跨域权限。核对请求地址，只允许自己配置的接口域名即可。保存后回到英文网页，再次打开面板选择翻译方式。

### Chrome 扩展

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
- **阅读页**用 Aa 调整字号，点击字号数值恢复默认值。太阳和月亮切换明暗主题，点击左上角域名查看原文。Chrome 扩展优先切回原标签页，油猴版在新标签页打开原文。链接在新标签页打开。
- **错误恢复**会自动补译漏段或标记受损的段落一次。遇到接口错误，请检查模型配置和额度，再点「重试」。只重新请求未完成的段落。专业分析失败时也可改用快速翻译。

## 数据与权限

- 没有后台代理服务、遥测或云端历史记录。翻译请求从浏览器直接发往你选择的接口。请确认服务商的数据政策和计费规则，敏感网页建议使用可信的本机模型。
- 请求中会包含网站域名、标题、相关章节、所选或提取的正文和必要的段落上下文。选区模式也会发送页面标题。插件不会主动附带完整页面地址、链接目标或网页 Cookie。正文中直接出现的地址、姓名等仍属于正文内容。
- 插件排除常见表单、可编辑区和隐藏元素。独立代码块留在本地，行内代码使用占位符。自动识别可能有遗漏，尤其是纯文本呈现的代码和特殊网页组件。

### 油猴脚本

- 脚本在 HTTP 和 HTTPS 顶层页面注册菜单与快捷键。打开普通网页不会自动提取或发送正文。Vue 和 Mozilla Readability 通过 `@require` 加载，构建时根据锁定版本的文件写入 SHA-256 校验值。
- `@connect *` 用于支持自定义模型域名。脚本通过 `GM_xmlhttpRequest` 请求模型，不携带网页 Cookie。API Key 保存在 Tampermonkey 的脚本存储中，未额外加密。请在可信网站上打开设置，妥善保管浏览器配置和脚本备份。
- 打开阅读页和设置页会在新标签页再次访问原网页地址。脚本核对一次性随机标识后接管页面，原标签页保持不变。地址栏新增的片段只含随机标识。原网页若会重定向、无法重新加载或依赖一次性链接，建议使用 Chrome 扩展。
- 跨标签页交接时，任务临时写入脚本存储，读取后删除。未接收的任务 90 秒后失效，由原页定时清理或在下次打开任务时清理。阅读进度使用 `GM_saveTab` 保存，同一标签页刷新可恢复，关闭标签页后失效。

### Chrome 扩展

- `activeTab` 和 `scripting` 用于主动点击后读取当前页。`storage` 用于保存本机设置和会话进度。插件在测试或保存模型时请求对应网站的可选访问权限。可在 Chrome 扩展详情页管理已有授权。
- API Key 在 `chrome.storage.local` 中保存，访问限制为扩展可信上下文，未额外加密。请勿共享浏览器配置文件。原文和进度保存在 `chrome.storage.session`，刷新同一个阅读页可复用已完成的译文。关闭阅读标签页会清理该任务。会话空间不足时请关闭闲置阅读页或分段翻译。
- Chrome 权限说明见 [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)、[可选权限](https://developer.chrome.com/docs/extensions/reference/api/permissions) 和 [存储 API](https://developer.chrome.com/docs/extensions/reference/api/storage)。

## 使用边界

支持普通 HTTP 和 HTTPS 网页的主文档。Chrome 内部页面、扩展商店、内置 PDF 阅读器、跨框架内容和未加载的虚拟列表不在本版支持范围内。选区按 DOM 元素选择。表格以逐行文本展示，复杂交互组件、图片和页面样式不会复刻。请在翻译期间保持阅读页打开。

## 本地开发

使用 Node.js 22.12+ 和 npm。两个版本共用 Vue 3、TypeScript 和 Mozilla Readability。Chrome 扩展使用 WXT 和 Manifest V3，油猴脚本使用 Vite 和 vite-plugin-monkey。

```sh
npm ci
npm run check
npm test
npm run build:all
```

| 命令 | 输出 |
| --- | --- |
| `npm run build` | 仅 Chrome 扩展，加载 `.output/chrome-mv3/` |
| `npm run build:userscript` | 仅油猴脚本，安装 `.output/duoread.user.js` |
| `npm run build:all` | 构建上述两个版本 |
| `npm run zip` | Chrome 扩展压缩包 |

更新后重新加载扩展或在脚本管理器中替换脚本。`npm run icons` 可从 `public/mark.svg` 重新生成图标。准备发布用户脚本时，更新 `package.json` 及锁文件中的版本号，构建后提交完整的未压缩 `.user.js`。平台要求见 [Greasy Fork 代码规则](https://greasyfork.org/zh-CN/help/code-rules) 和 [外部脚本规则](https://greasyfork.org/zh-CN/help/external-scripts)。

### 浏览器测试

浏览器回归测试使用 Playwright 的独立 Chromium、临时配置文件、虚构网页和模拟接口，不需要密钥。测试副本仅为模拟接口预授予 `https://mock.invalid/*`，正式安装包没有预授权网站。

```sh
npx playwright install chromium --no-shell
npm run test:e2e
```

设置 `HEADED=1` 可查看 Chrome 扩展测试窗口。油猴测试需要桌面环境和已解压的 Tampermonkey，路径指向含有该扩展 `manifest.json` 的目录。测试会通过真实安装界面安装生成的脚本，并只为本地模拟接口授予临时访问权限。可选的 `LIVE=1` 会额外打开 React 官方文档，使用同一个本地接口检查长文分批翻译。

```sh
HEADED=1 npm run test:e2e
TAMPERMONKEY_DIR="/path/to/tampermonkey" npm run test:userscript
```

测试覆盖隐藏内容排除、链接和代码还原、反向跨容器选区、领域术语共享、会话恢复、重试和关闭清理。修改翻译策略可从 `core/translate.ts` 入手。模型请求在 `core/model.ts`，提取与选区在 `core/extract.ts` 和 `core/selector.ts`，阅读器在 `entrypoints/reader/`。`adapters/` 封装两种环境的存储、权限和标签页操作。`userscript/` 负责油猴入口、任务交接和网络请求。

第三方组件的许可与署名见 [NOTICE](public/NOTICE.txt)。
