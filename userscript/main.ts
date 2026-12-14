import { createApp, type Component } from 'vue'
import { platformKey } from '../adapters/platform'
import { scriptPlatform } from '../adapters/userscript'
import Brand from '../components/Brand.vue'
import base from '../components/base.css?inline'
import Popup from '../entrypoints/popup/App.vue'
import Reader from '../entrypoints/reader/App.vue'
import readerCSS from '../entrypoints/reader/reader.css?inline'
import Options from '../entrypoints/options/App.vue'
import { receiveTab, type TabState } from './tabs'
import type { Selection } from '../core/types'

const styles = (component: Component) => (component as { styles?: string[] }).styles?.join('\n') ?? ''

function style(root: ShadowRoot | Document, css: string) {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
}

// The only document replaced here is a new tab with a matching, single-use launch ticket.
function standalone(tab: TabState) {
  // Discard any page event listeners registered before the tab hand-off (e.g. on refresh).
  document.open()
  document.close()
  const html = document.createElement('html')
  html.lang = 'zh-CN'
  const head = document.createElement('head')
  const body = document.createElement('body')
  const shell = document.createElement('div')
  html.append(head, body)
  body.append(shell)
  if (document.documentElement) document.documentElement.replaceWith(html)
  else document.append(html)
  document.title = tab.job ? '双语阅读 · 对页' : '模型设置 · 对页'
  const root = shell.attachShadow({ mode: 'closed' })
  const target = document.createElement('div')
  root.append(target)
  const view = tab.job ? Reader : Options
  // Theme variables come from the root; scoped component rules remain private.
  style(document, base)
  const css = [
    base,
    styles(Brand),
    styles(view),
    tab.job ? readerCSS.replaceAll(':root', ':host') : '',
  ].join('\n')
  style(root, css)
  const adapter = scriptPlatform(() => {}, tab)
  createApp(view).provide(platformKey, adapter).mount(target)
}

function onWebsite() {
  let hide: (() => void) | undefined
  const platform = scriptPlatform(() => hide?.())
  function panel() {
    if (hide) return hide()
    if (!document.documentElement) return
    platform.cancelSelection()
    const host = document.createElement('div')
    host.setAttribute('data-duoread-panel', '')
    host.style.cssText =
      'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important'
    const root = host.attachShadow({ mode: 'closed' })
    const dialog = document.createElement('dialog')
    dialog.lang = 'zh-CN'
    dialog.dir = 'ltr'
    dialog.setAttribute('aria-label', '对页翻译')
    const target = document.createElement('div')
    dialog.append(target)
    root.append(dialog)
    document.documentElement.append(host)
    style(
      root,
      [
        base.replaceAll(':root', 'dialog'),
        styles(Brand),
        styles(Popup),
        'dialog {color-scheme:light; pointer-events:auto; margin:18px 18px auto auto; padding:0; max-width:calc(100vw - 36px); max-height:calc(100dvh - 36px); border:1px solid var(--rule); border-radius:16px; box-shadow:0 12px 50px #15103526; text-align:left; letter-spacing:normal;}',
        'dialog::backdrop{background:rgba(24,25,48,.10)} dialog main{max-width:100%}',
      ].join('\n'),
    )
    const app = createApp(Popup).provide(platformKey, platform)
    hide = () => {
      hide = undefined
      dialog.close()
      app.unmount()
      host.remove()
    }
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault()
      hide?.()
    })
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) hide?.()
    })
    app.mount(target)
    dialog.showModal()
  }
  async function launch(selection: Selection) {
    const { config, mode } = await platform.settings()
    if (!config.model) return platform.showOptions()
    try {
      await platform.launch(selection, mode)
    } catch (e) {
      window.alert('对页 · ' + (e as Error).message)
    }
  }
  GM_registerMenuCommand('对页 · 翻译面板  Alt+Shift+D', panel)
  GM_registerMenuCommand('翻译全文', () => void launch('all'))
  GM_registerMenuCommand('选择翻译区域', () => void launch('range'))
  GM_registerMenuCommand('模型设置', platform.showOptions)
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.isTrusted &&
        !e.repeat &&
        e.altKey &&
        e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.code === 'KeyD'
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        panel()
      }
    },
    true,
  )
}

if (window.top === window.self) receiveTab(standalone, onWebsite)
