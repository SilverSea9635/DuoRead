import { driver, until } from './driver.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, rm, readFile, mkdir } from 'node:fs/promises'

const ext = process.env.TAMPERMONKEY_DIR
if (!ext) throw new Error('Set TAMPERMONKEY_DIR to an unpacked copy of Tampermonkey.')
const out = process.env.SCREENSHOTS
if (out) await mkdir(out, { recursive: true })
const shot = async (page, name) => {
  if (out) await page.screenshot({ path: join(out, name + '.png') })
}
const script = await readFile(resolve('.output/duoread.user.js'), 'utf8')
assert.match(script, /\/\/\s+@grant\s+GM_xmlhttpRequest/)
assert.equal((script.match(/#sha256=[a-f0-9]{64}/g) ?? []).length, 2)
assert.doesNotMatch(script, /\bchrome\.(tabs|storage|runtime|scripting|permissions)\b/)
const calls = []
const data = [
  ['The browser rendering pipeline', '浏览器渲染流程'],
  [
    'When a page loads, the browser builds a tree of elements. The structure of this tree determines how the elements relate to one another.',
    '加载页面时，浏览器会将页面元素组织成一棵树。树的结构决定了各元素之间的关系。',
  ],
  ['From styles to layout', '从样式到布局'],
  [
    'The browser matches style rules against elements, then works out the size and position of each box. This step is known as ⟦1⟧layout⟦/1⟧.',
    '浏览器将样式规则与元素匹配，随后计算各个盒子的大小和位置。这个步骤称为⟦1⟧布局⟦/1⟧。',
  ],
  [
    'Changing the width of a column may cause the text inside it to wrap onto a new line. The boxes below it must then move to make room.',
    '改变栏宽可能让栏内的文字换行，下方的盒子也要随之移动，为新增的内容腾出空间。',
  ],
  ['Painting and compositing', '绘制与合成'],
  [
    'To change the position of a layer without moving other elements, try the ⟦1⟧ property. See the ⟦2⟧rendering guide⟦/2⟧ for details.',
    '如果希望移动某个图层而不影响其他元素，可以试用 ⟦1⟧ 属性。详情请参阅⟦2⟧渲染指南⟦/2⟧。',
  ],
]
const html =
  '<!doctype html><html lang="en"><head><title>Rendering</title><script>window.addEventListener("keydown",()=>{document.documentElement.dataset.pageListener="true"},true)</script><style>body{max-width:760px;margin:58px auto;font:20px/1.7 Georgia;color:#283348} h1,h2{line-height:1.35}button{background:red!important} p{margin:18px 0} pre{padding:10px;background:#eee;font-size:15px}</style></head><body><article>' +
  data
    .map(([s], i) => {
      const tag = [0, 2, 5].includes(i) ? (i ? 'h2' : 'h1') : 'p'
      return (
        '<' +
        tag +
        ' id="a' +
        i +
        '">' +
        s
          .replace('⟦1⟧layout⟦/1⟧', '<strong>layout</strong>')
          .replace('⟦1⟧', '<code>transform</code>')
          .replace('⟦2⟧rendering guide⟦/2⟧', '<a href="/links?hidden">rendering guide</a>') +
        '</' +
        tag +
        '>'
      )
    })
    .join('') +
  '<pre>button:hover { transform: translateY(-2px); }</pre><p hidden>Secret</p><form><input value="Private"></form></article></body></html>'
const dictionary = new Map(data)
let fail = false
const model = createServer(async (req, res) => {
  if (req.url !== '/v1/chat/completions') {
    res.writeHead(404).end()
    return
  }
  let bytes = ''
  for await (const part of req) bytes += part
  const request = JSON.parse(bytes)
  const user = request.messages[1].content
  assert.equal(req.headers['authorization'], 'Bearer fixture-key')
  assert.equal(req.headers.cookie, undefined)
  assert.equal(request.model, 'example-model')
  let content = 'OK'
  if (user !== 'Connection test') {
    const input = JSON.parse(user)
    calls.push(input)
    if (fail) {
      res.writeHead(401).end()
      return
    }
    content = JSON.stringify(
      input.sample
        ? { domain: '前端工程', summary: '浏览器渲染', terms: [['layout', '布局']] }
        : {
            translations: input.items
              .map((row) => ({ id: row.id, text: dictionary.get(row.text) ?? '示例 ' + row.text }))
              .reverse(),
          },
    )
  }
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ choices: [{ message: { content } }] }))
})
await new Promise((r) => model.listen(0, '127.0.0.1', r))
const modelBase = 'http://127.0.0.1:' + model.address().port + '/v1'
const server = createServer(async (req, res) => {
  if (req.url === '/duoread.user.js') {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
    res.end(script)
  } else {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(
      req.url.startsWith('/article')
        ? html
        : '<!doctype html><title>Browser test</title><a href="/duoread.user.js" id="install">Install</a><main><article><h1>Test Article</h1><p>Well, this is a test.</p></article></main>',
    )
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = 'http://127.0.0.1:' + server.address().port
const profile = await mkdtemp(join(tmpdir(), 'duoread-tm-'))
const ctx = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: false,
  colorScheme: 'light',
  locale: 'en-US',
  viewport: { width: 1320, height: 870 },
  args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext, '--lang=en-US'],
})
ctx.setDefaultTimeout(9000)
ctx.on('page', (p) => {
  p.on('pageerror', (e) => {
    if (p.url().startsWith(origin)) console.error('pageerror', e.message.slice(0, 220))
  })
})
try {
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'))
  const id = new URL(sw.url()).hostname
  const p = ctx.pages()[0]
  await p.goto('chrome://extensions/?id=' + id)
  const allow = p
    .locator('extensions-toggle-row')
    .filter({ hasText: /允许运行用户脚本|Allow User Scripts/i })
    .locator('cr-toggle')
  await allow.waitFor()
  if ((await allow.getAttribute('aria-pressed')) !== 'true') await allow.click()
  assert.equal(await allow.getAttribute('aria-pressed'), 'true')
  await p.waitForTimeout(1600)
  await shot(p, 'tm-settings')
  await p.bringToFront()
  await p.goto(origin)
  await p.waitForTimeout(500)
  await p.locator('#install').click({ noWaitAfter: true })
  const ask = () => ctx.pages().find((q) => q.url().startsWith('chrome-extension://' + id + '/ask.html'))
  const installer = await until(ask, 'Installer not opened', 15000)

  const install = installer.getByRole('button', { name: /^安装$|^Install$/i })
  await install.waitFor()
  await shot(installer, 'tm-install')
  await install.click()
  if (!installer.isClosed()) await installer.waitForEvent('close', { timeout: 20000 })
  for (const q of ctx.pages())
    if (q.url().startsWith('https://www.tampermonkey.net/index.php')) await q.close()
  const article = await ctx.newPage()
  await article.goto(origin + '/article')
  // Tampermonkey fetches pinned @require files on first install.
  for (let i = 0; i < 18; i++) {
    await article.waitForTimeout(700)
    if (await article.locator('[data-duoread-panel]').count()) break
    if (i === 8) await article.reload()
    await article.bringToFront()
    await article.keyboard.press('Alt+Shift+KeyD')
  }
  await article.locator('[data-duoread-panel]').waitFor()
  await shot(article, 'tm-popup')
  await article.keyboard.press('Escape')
  await article.locator('[data-duoread-panel]').waitFor({ state: 'detached' })
  await article.keyboard.press('Alt+Shift+KeyD')
  console.log('Installed userscript and opened its panel')
  const nextTab = async () =>
    until(() => ctx.pages().find((q) => q.url().includes('#duoread-')), 'New tab missing')
  const panel = await driver(article)
  await panel.click('配置翻译模型')
  const settings = await nextTab()
  const form = await driver(settings)
  await form.fill('#base', modelBase)
  await form.fill('#key', 'fixture-key')
  await form.fill('#model', 'example-model')
  assert.equal(await settings.locator('html').getAttribute('data-page-listener'), null)
  await form.click('测试连接')
  const prompt = await until(ask, 'Missing host prompt')
  await prompt.getByText(modelBase + '/chat/completions', { exact: true }).waitFor()
  const temporary = /临时允许|Allow temporarily|Temporarily allow/i
  const grant = prompt
    .locator('button')
    .filter({ hasText: temporary })
    .or(prompt.locator('input[value="临时允许"],input[value="Allow temporarily"]'))
  await grant.first().click()
  await form.wait('连接成功')
  await form.click('保存配置')
  await form.wait('已保存')
  await shot(settings, 'tm-configured')
  console.log('Saved settings, tested cross-origin GM request')
  await settings.close()
  const launch = async () => {
    await article.bringToFront()
    await article.keyboard.press('Alt+Shift+KeyD')
    await panel.wait('翻译全文')
  }
  await launch()
  await shot(article, 'tm-ready')
  await panel.click('翻译全文')
  const reader = await nextTab()
  const view = await driver(reader)
  await view.wait('翻译完成')
  await shot(reader, 'tm-reader')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].items.length, data.length)
  assert.doesNotMatch(JSON.stringify(calls), /hidden|Secret|Private|fixture-key|transform/)
  await view.wait('浏览器渲染流程')
  await view.wait('translateY')
  await view.click('调整字号')
  await view.click('增大字号')
  await view.click('深色模式')
  assert.equal(await reader.locator('html').getAttribute('data-theme'), 'dark')
  await reader.reload({ waitUntil: 'commit' })
  await reader.waitForTimeout(300)
  await view.wait('翻译完成')
  await shot(reader, 'tm-dark')
  assert.equal(calls.length, 1)
  assert.equal(await reader.locator('html').getAttribute('data-theme'), 'dark')
  await reader.keyboard.press('Escape')
  assert.equal(await reader.locator('html').getAttribute('data-page-listener'), null)
  await view.click('调整字号')
  await view.wait('20 px')
  await view.click('浅色模式')
  assert.doesNotMatch(await article.content(), /fixture-key|example-model/)
  assert.doesNotMatch(reader.url(), /fixture-key|example-model/)
  const copy = await ctx.newPage()
  await copy.goto(reader.url())
  await copy.locator('#a1').waitFor()
  await copy.close()
  const optionsOpened = ctx.waitForEvent('page')
  await view.click('模型设置')
  const reopened = await optionsOpened
  await reopened.waitForURL(/#duoread-/, { waitUntil: 'commit' })
  const editing = await driver(reopened)
  await editing.wait('保存配置')
  await editing.fill('#model', 'changed-model')
  await reopened.keyboard.press('Escape')
  assert.equal(await reopened.locator('html').getAttribute('data-page-listener'), null)
  await reopened.close()
  await reader.close()
  console.log('Reader, local code, dark theme, reload and single-use ticket passed')
  calls.length = 0
  await launch()
  await panel.click('选择翻译区域')
  await article.locator('[data-duoread-picker]').waitFor()
  await article.keyboard.press('Escape')
  await article.locator('[data-duoread-picker]').waitFor({ state: 'detached' })
  await launch()
  await panel.click('选择翻译区域')
  await article.locator('[data-duoread-picker]').waitFor()
  await launch()
  assert.equal(await article.locator('[data-duoread-picker]').count(), 0)
  await panel.click('专业翻译')
  await panel.click('选择翻译区域')
  await article.locator('#a4').click()
  await article.locator('#a2').click()
  await panel.wait('已选中两端之间的正文')
  await shot(article, 'tm-selection')
  await panel.click('翻译选区')
  const protab = await nextTab(),
    pro = await driver(protab)
  await pro.wait('翻译完成')
  assert.equal(calls.length, 2)
  assert.ok(calls[0].sample)
  assert.equal(calls[1].guide.domain, '前端工程')
  assert.deepEqual(calls[1].guide.terms, [['layout', '布局']])
  assert.deepEqual(
    calls[1].items.map((row) => row.text),
    data.slice(2, 5).map((x) => x[0]),
  )
  await shot(protab, 'tm-pro')
  await protab.close()
  console.log('Reverse selection and shared terminology passed')
  calls.length = 0
  await launch()
  await panel.wait('先分析领域和术语')
  await panel.click('快速翻译')
  fail = true
  await panel.click('翻译全文')
  const retryTab = await nextTab(),
    retry = await driver(retryTab)
  await retry.wait('401')
  await article.close()
  fail = false
  await retry.click('重试')
  await retry.wait('翻译完成')
  assert.equal(calls.length, 2)
  await retryTab.close()
  console.log('401 and manual retry with source closed passed')
  if (process.env.LIVE === '1') {
    calls.length = 0
    const real = await ctx.newPage()
    await real.goto('https://react.dev/learn/thinking-in-react', {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })
    await real.locator('article').first().waitFor()
    await real.bringToFront()
    await real.keyboard.press('Alt+Shift+KeyD')
    const realPanel = await driver(real)
    await realPanel.click('翻译全文')
    const realTab = await nextTab(),
      realReader = await driver(realTab)
    await realReader.wait('翻译完成')
    assert.ok(calls.every((c) => c.site === 'react.dev'))
    const count = calls.flatMap((c) => c.items).length
    assert.ok(count > 10)
    await shot(realTab, 'tm-react')
    console.log('react.dev full article:', count, 'translated blocks in', calls.length, 'requests')
  }
  console.log('Tampermonkey test passed on Chrome', ctx.browser()?.version())
} catch (e) {
  for (const [i, p] of ctx.pages().entries()) {
    console.log(i, p.url().slice(0, 120), await p.title().catch(() => '-'))
    await shot(p, 'failed-' + i).catch(() => {})
  }
  throw e
} finally {
  await ctx.close()
  server.close()
  model.close()
  await rm(profile, { recursive: true, force: true })
}
