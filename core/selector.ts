import { inOrder } from './extract'

function target(node: EventTarget | null) {
  if (!(node instanceof Element)) return
  const el =
    node.closest('mdn-code-example,p,h1,h2,h3,h4,h5,h6,li,pre,figcaption,td,th,blockquote,dt,dd,summary') ??
    node.closest('div,section,main,article,header,footer') ??
    node
  if (el.matches('body,html') || (!el.textContent?.trim() && !el.shadowRoot?.querySelector('pre'))) return
  return el
}

export function selectRange(submit: (range: [Element, Element]) => Promise<void>) {
  const host = document.createElement('div')
  host.setAttribute('data-duoread-picker', '')
  host.style.cssText =
    'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important'
  const shadow = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = [
    '*{box-sizing:border-box} .box{position:fixed;border:2px solid #6558ef;border-radius:5px;background:#756aff22;pointer-events:none}',
    '.range{border:1px solid #6558ef;background:#756aff1f}',
    '.bar{pointer-events:auto;display:flex;gap:10px;align-items:center;position:fixed;top:18px;left:50%;transform:translateX(-50%);padding:9px 12px 9px 18px;border-radius:14px;background:#24243c;color:white;box-shadow:0 4px 26px #14113433;font:500 14px/1.5 system-ui,sans-serif;white-space:nowrap;max-width:96vw;flex-wrap:wrap;justify-content:center}',
    'button{font:inherit;border:0;color:#eeedff;border-radius:8px;padding:6px 10px;background:#ffffff16;cursor:pointer}',
    'button:hover{background:#ffffff30}button.primary{background:#d4ceff;color:#261d63;font-weight:600}span{white-space:normal}b{color:#c7c2ff}',
  ].join('')
  shadow.append(style)
  function part(className: string) {
    const div = document.createElement('div')
    div.className = className
    shadow.append(div)
    return div
  }
  const region = part('box range'),
    preview = part('box'),
    bar = part('bar')
  const brand = document.createElement('b'),
    status = document.createElement('span')
  bar.setAttribute('role', 'toolbar')
  bar.setAttribute('aria-label', '选择翻译区域')
  status.setAttribute('aria-live', 'polite')
  brand.textContent = '对页'
  bar.append(brand, status)
  const button = (label: string, action: () => void) => {
    const btn = document.createElement('button')
    btn.textContent = label
    btn.addEventListener('click', (event) => {
      if (event.isTrusted) action()
    })
    bar.append(btn)
    return btn
  }
  const controller = new AbortController()
  const opts = { signal: controller.signal, capture: true }
  let first: Element | undefined,
    last: Element | undefined,
    hover: Element | undefined,
    busy = false
  let frame = 0
  function close() {
    controller.abort()
    cancelAnimationFrame(frame)
    host.remove()
  }
  const reset = button('重选', () => {
    first = last = hover = undefined
    refresh()
  })
  const cancel = button('取消  Esc', close)
  const confirm = button('翻译选区', async () => {
    if (!first || !last || busy) return
    busy = true
    reset.disabled = cancel.disabled = confirm.disabled = true
    status.textContent = '正在提取正文…'
    try {
      await submit([first, last])
      close()
    } catch (error) {
      busy = false
      status.textContent = (error as Error).message
      reset.disabled = cancel.disabled = confirm.disabled = false
    }
  })
  confirm.className = 'primary'

  function position(box: HTMLElement, rect?: DOMRect) {
    box.hidden = !rect
    if (rect)
      Object.assign(box.style, {
        top: rect.top - 3 + 'px',
        left: rect.left - 4 + 'px',
        width: rect.width + 8 + 'px',
        height: rect.height + 6 + 'px',
      })
  }
  function paint() {
    frame = 0
    position(preview, !last ? hover?.getBoundingClientRect() : undefined)
    const end = last || hover || first
    if (!first?.isConnected || !end?.isConnected) {
      position(region)
      return
    }
    const [a, b] = inOrder(first, end)
    const r = document.createRange()
    r.setStartBefore(a)
    r.setEndAfter(b)
    position(region, r.getBoundingClientRect())
  }
  function queuePaint() {
    if (!frame) frame = requestAnimationFrame(paint)
  }
  function refresh() {
    status.textContent = last ? '已选中两端之间的正文' : first ? '点击结束段落，可点同一段' : '点击起始段落'
    reset.hidden = !first
    confirm.hidden = !last
    paint()
  }
  document.documentElement.append(host)
  refresh()
  window.addEventListener(
    'mousemove',
    (e) => {
      if (e.target === host || last) return
      hover = target(e.target)
      queuePaint()
    },
    opts,
  )
  window.addEventListener('scroll', queuePaint, opts)
  window.addEventListener('resize', queuePaint, opts)
  for (const name of ['pointerdown', 'mousedown', 'click', 'auxclick', 'dblclick', 'contextmenu']) {
    window.addEventListener(
      name,
      (e) => {
        if (e.target === host) return
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!e.isTrusted || e.type !== 'click' || busy || last) return
        const el = target(e.target)
        if (!el) return
        if (!first) first = el
        else last = el
        refresh()
      },
      opts,
    )
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault()
        e.stopImmediatePropagation()
        close()
      }
    },
    opts,
  )
  return close
}
