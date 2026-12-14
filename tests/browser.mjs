import assert from 'node:assert/strict'
import path from 'node:path'
import { cp, readFile, writeFile, mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'

const tmp = await mkdtemp(path.join(tmpdir(), 'duoread-fixture-'))
const ext = path.join(tmp, 'ext')
const shots = process.env.SCREENSHOTS
if (shots) await mkdir(shots, { recursive: true })
const shoot = async (target, name) => {
  if (shots) await target.screenshot({ path: path.join(shots, name + '.png') })
}
await cp(path.resolve('.output/chrome-mv3'), ext, { recursive: true })
// Headless Chrome cannot click the optional-host permission prompt. Only this temporary copy
// pre-grants the intercepted test API. The source article still requires activeTab.
const manifest = JSON.parse(await readFile(path.join(ext, 'manifest.json'), 'utf8'))
assert.equal(manifest.host_permissions, undefined)
assert.ok(!manifest.content_scripts)
manifest.host_permissions = ['https://mock.invalid/*']
await writeFile(path.join(ext, 'manifest.json'), JSON.stringify(manifest))

const ctx = await chromium.launchPersistentContext(path.join(tmp, 'profile'), {
  headless: process.env.HEADED !== '1',
  channel: 'chromium',
  colorScheme: 'light',
  viewport: { width: 1360, height: 900 },
  args: [
    '--disable-extensions-except=' + ext,
    '--load-extension=' + ext,
    '--enable-unsafe-extension-debugging',
  ],
})
ctx.setDefaultTimeout(6000)
const errors = []
ctx.on('page', (p) => {
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.error('page error', err)
  })
})
let calls = [],
  fail = false,
  partial = false
const article = [
  ['How Browsers Paint a Page', '浏览器如何绘制网页'],
  [
    'A page may look like a single sheet of paper, but your browser builds it in layers. Each layer can change without forcing the browser to redraw the entire scene.',
    '网页看起来像一整张纸，浏览器却是分层构建它的。每一层都能独立变化，无须为此重绘整个页面。',
  ],
  ['From markup to pixels', '从标记到像素'],
  [
    'Before the first pixel appears, the browser turns HTML into a tree of nodes. It combines this tree with the rules in your style sheets to determine what each element should look like.',
    '在第一个像素出现在屏幕上之前，浏览器先将 HTML 转换成节点树，再结合样式表中的规则，确定每个元素的外观。',
  ],
  [
    'The next step is ⟦1⟧layout⟦/1⟧. This is where the browser works out the size and position of each box. Even a small change in font size can shift an entire paragraph onto the next line.',
    '下一步是⟦1⟧布局⟦/1⟧。浏览器在这个阶段计算每个盒子的大小和位置。字号稍有变化，就可能让整段文字移到下一行。',
  ],
  ['A useful rule of thumb', '一条实用的经验'],
  [
    'When animating a button, try changing ⟦1⟧ instead of its width. Read the ⟦2⟧rendering guide⟦/2⟧ for more examples.',
    '为按钮添加动画时，可以尝试改变 ⟦1⟧ 属性，而保持宽度不变。更多示例请参阅⟦2⟧渲染指南⟦/2⟧。',
  ],
  [
    'Watch what happens as you resize the window. The words wrap at different points, but the browser can often reuse the work it has already done.',
    '试着调整窗口大小，观察页面的变化。虽然文字的换行位置变了，但浏览器往往仍可复用之前的计算结果。',
  ],
]
const dict = new Map(article)
const html =
  '<!doctype html><html lang="en"><title>How Browsers Paint a Page</title><style>body{width:810px;margin:90px auto;font:18px/1.6 Georgia} .hidden{display:none}</style><body>' +
  '<nav>Never translate this navigation</nav><main><article><h1>' +
  article[0][0] +
  '</h1><p id="intro">' +
  article[1][0] +
  '</p>' +
  '<section><h2>' +
  article[2][0] +
  '</h2><p id="start">' +
  article[3][0] +
  '</p>' +
  '<p class="hidden">Hidden data</p><form><textarea>Private data</textarea></form><p>' +
  article[4][0].replace('⟦1⟧layout⟦/1⟧', '<strong>layout</strong>') +
  '</p></section>' +
  '<section><h2 id="end">' +
  article[5][0] +
  '</h2><p>' +
  article[6][0]
    .replace('⟦1⟧', '<code>transform</code>')
    .replace('⟦2⟧rendering guide⟦/2⟧', '<a href="/guide?q=private">rendering guide</a>') +
  '</p>' +
  '<pre><code>button:hover { transform: translateY(-2px); }</code></pre><p>' +
  article[7][0] +
  '</p></section></article></main><footer>Never translate footer</footer></body></html>'
await ctx.route('https://render.example/**', (r) =>
  r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }),
)
await ctx.route('https://mock.invalid/**', async (r) => {
  const req = r.request()
  if (req.method() === 'OPTIONS') return r.fulfill({ status: 200 })
  const data = req.postDataJSON()
  assert.equal(req.url(), 'https://mock.invalid/v1/chat/completions')
  assert.equal(data.model, 'example-model')
  assert.equal(req.headers()['authorization'], 'Bearer test-only')
  const raw = data.messages[1].content
  let content = 'OK'
  if (raw !== 'Connection test') {
    const input = JSON.parse(raw)
    calls.push(input)
    if (fail) return r.fulfill({ status: 401, json: { message: 'fake account' } })
    if (input.sample)
      content = JSON.stringify({ domain: '前端工程', summary: '浏览器渲染', terms: [['layout', '布局']] })
    else {
      const translations = input.items.map(({ id, text }) => ({
        id,
        text: dict.get(text) ?? '测试译文 ' + text,
      }))
      if (partial && translations.length > 1) {
        partial = false
        translations.pop()
      }
      content = JSON.stringify({ translations: translations.reverse() })
    }
  }
  return r.fulfill({ json: { choices: [{ message: { content } }] } })
})
try {
  let [sw] = ctx.serviceWorkers()
  if (!sw) sw = await ctx.waitForEvent('serviceworker')
  const id = new URL(sw.url()).hostname
  const page = ctx.pages()[0]
  const url = (name) => 'chrome-extension://' + id + '/' + name + '.html'
  const options = await ctx.newPage()
  await options.goto(url('options'))
  await options.locator('#base').fill('https://mock.invalid/v1')
  await options.locator('#key').fill('test-only')
  await options.locator('#model').fill('example-model')
  await shoot(options, 'settings')
  await options.getByText('测试连接', { exact: true }).click()
  await options.getByText(/连接成功/).waitFor()
  await options.getByText('保存配置', { exact: true }).click()
  await options.getByText(/已保存/).waitFor()
  console.log('Settings, host, credentials and model test passed.')
  await page.goto('https://render.example/how-to-paint?private=yes')
  await page.bringToFront()
  const browser = await ctx.browser().newBrowserCDPSession()
  const tabs = (await browser.send('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos
  const targetInfo = tabs.find((t) => t.url === page.url()) ?? tabs[0]
  async function trigger(text = '翻译全文', mode = '快速翻译') {
    const panel = await ctx.newPage()
    await panel.goto(url('popup'))
    await panel.getByText(text, { exact: true }).waitFor()
    await panel.getByText(mode, { exact: true }).click()
    await shoot(panel.locator('main'), mode === '快速翻译' ? 'popup' : 'pro')
    await page.bringToFront()
    // Trigger the toolbar to obtain activeTab for this document. Drive the same popup
    // HTML in a background tab because headless Chromium doesn't expose toolbar UI.
    await browser.send('Extensions.triggerAction', { id, targetId: targetInfo.targetId })
    await panel.evaluate(
      (text) =>
        Array.from(document.querySelectorAll('button'))
          .find((b) => b.textContent.trim() === text)
          ?.click(),
      text,
    )
    for (let i = 0; i < 60 && !panel.isClosed(); i++) {
      await new Promise((r) => setTimeout(r, 75))
      if (i === 25 && !panel.isClosed()) console.log('Panel:', await panel.locator('body').innerText())
    }
    assert.ok(panel.isClosed(), 'Popup failed to start translation')
  }
  async function reader() {
    for (let i = 0; i < 50; i++) {
      const target = ctx.pages().find((t) => t.url() === url('reader'))
      if (target) return target
      await new Promise((r) => setTimeout(r, 100))
    }
    throw new Error('Reader not opened')
  }
  const completed = async (r) => {
    try {
      await r.getByText('翻译完成', { exact: true }).waitFor()
    } catch (e) {
      console.log(await r.locator('body').innerText())
      throw e
    }
  }
  await trigger()
  const doc = await reader()
  await completed(doc)
  await shoot(doc, 'reader')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].items.length, article.length)
  assert.doesNotMatch(
    JSON.stringify(calls),
    /private|Hidden data|Private data|Never translate|transform|button:hover/,
  )
  assert.equal(await doc.locator('pre').count(), 1)
  assert.equal(
    await doc.locator('.passage[lang="zh-CN"] a').getAttribute('href'),
    'https://render.example/guide?q=private',
  )
  assert.equal(await doc.locator('.passage[lang="zh-CN"] code').innerText(), 'transform')
  assert.equal(await doc.locator('.passage[lang="zh-CN"] strong').innerText(), '布局')
  assert.doesNotMatch(await doc.locator('article').innerText(), /测试译文/)
  await doc.getByLabel('调整字号').click()
  await doc.getByLabel('增大字号').click()
  await doc.getByLabel('深色模式').click()
  await doc.reload()
  await completed(doc)
  assert.equal(await doc.locator('html').getAttribute('data-theme'), 'dark')
  assert.equal(await doc.locator('main').evaluate((m) => getComputedStyle(m).fontSize), '20px')
  assert.equal(calls.length, 1)
  await shoot(doc, 'dark')
  await doc.close()
  console.log('Full page, links, code, dark mode, font size and session resume passed.')
  async function select(start, end) {
    await trigger('选择翻译区域', '专业翻译')
    await page.locator(start).click()
    await page.locator(end).click()
    await shoot(page, 'selection')
    // The toolbar uses a closed shadow root to avoid inheriting page styles.
    const client = await ctx.newCDPSession(page)
    const root = (await client.send('DOM.getDocument', { depth: -1, pierce: true })).root
    function find(node) {
      if (node.nodeName === 'BUTTON' && node.children?.[0]?.nodeValue === '翻译选区') return node
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) {
        const button = find(child)
        if (button) return button
      }
    }
    const button = find(root)
    assert.ok(button)
    const { model } = await client.send('DOM.getBoxModel', { nodeId: button.nodeId })
    await page.mouse.click((model.border[0] + model.border[4]) / 2, (model.border[1] + model.border[5]) / 2)
    await client.detach()
  }
  calls = []
  await select('#end', '#start')
  const range = await reader()
  await completed(range)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].guide.domain, '前端工程')
  assert.deepEqual(
    calls[1].items.map((item) => item.text),
    article.slice(3, 6).map((row) => row[0]),
  )
  assert.doesNotMatch(calls[0].sample, /sheet of paper|examples|Private data|Hidden data/)
  await range.close()
  console.log('Reverse DOM selection, nested sections, professional guide and boundary checks passed.')
  calls = []
  partial = true
  await trigger()
  const retry = await reader()
  await completed(retry)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].items.length, 1)
  await retry.close()
  calls = []
  fail = true
  await trigger()
  const error = await reader()
  await error.getByText(/接口返回 401/).waitFor()
  fail = false
  await error.getByText('重试', { exact: true }).click()
  await completed(error)
  assert.equal(calls.length, 2)
  await error.close()
  await trigger('选择翻译区域')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('html > div[data-duoread-picker]').count(), 0)
  calls = []
  await page.evaluate(() => {
    const root = document.querySelector('article')
    const hidden = document.createElement('details')
    hidden.innerHTML = '<p>Closed body secret</p>'
    root.append(hidden)
    const sample = document.createElement('mdn-code-example')
    const shadow = sample.attachShadow({ mode: 'open' })
    const pre = document.createElement('pre')
    pre.textContent = 'const shadowCode = 1;'
    shadow.append(pre)
    root.append(sample)
    const editor = document.createElement('div')
    editor.className = 'sp-pristine'
    editor.setAttribute('role', 'textbox')
    editor.innerHTML =
      '<pre class="sp-pre-placeholder"><div class="cm-line">function example() {</div><div class="cm-line">  return 42</div><div class="cm-line">}</div></pre>'
    root.append(editor)
  })
  await trigger()
  const examples = await reader()
  await completed(examples)
  assert.equal(await examples.locator('pre').count(), 3)
  assert.equal(await examples.locator('pre').last().innerText(), 'function example() {\n  return 42\n}')
  assert.doesNotMatch(JSON.stringify(calls), /shadowCode|return 42|Closed body secret/)
  await examples.close()
  await options.locator('#base').fill('https://second.invalid/v1')
  assert.equal(await options.locator('#key').inputValue(), '')
  console.log('Shadow DOM, line-oriented editors, closed details and API key isolation passed.')
  assert.deepEqual(errors, [])
  assert.deepEqual(
    await sw.evaluate(async () =>
      Object.keys(await chrome.storage.session.get(null)).filter(
        (s) => s.startsWith('job:') || s.startsWith('progress:'),
      ),
    ),
    [],
  )
  console.log(
    'Partial recovery, authentication failure, manual retries, cancellation and task cleanup passed.',
  )
} finally {
  await ctx.close()
  await rm(tmp, { recursive: true, force: true })
}
