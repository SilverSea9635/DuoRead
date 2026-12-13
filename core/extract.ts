import { Readability } from '@mozilla/readability'
import type { Article, Block, Inline } from './types'

const exclude =
  'script,style,link,noscript,iframe,template,svg,canvas,object,embed,audio,video,input,textarea,select,button,form,dialog,[contenteditable]:not([contenteditable="false"]),[hidden],[inert],[aria-hidden="true"],[role="textbox"]:not(.sp-pristine:has(pre.sp-pre-placeholder)),[role="button"]:not(:has(pre))'
const chromeParts =
  'nav,aside,footer,body > header:not(:has(h1)),[role="navigation"],[role="banner"]:not(:has(h1)),[role="complementary"],[role="contentinfo"],.advertisement,.ads,.related-posts,.comments,.sidebar,.share-buttons,.social-share'
const structural =
  'article,section,main,header,footer,div,figure,figcaption,blockquote,p,h1,h2,h3,h4,h5,h6,li,ul,ol,pre,dl,dd,dt,table,tr,thead,tbody,tfoot,address,details,summary,aside'
const space = (s: string) => s.replace(/\s+/g, ' ').trim()
const plain = (s: string) => space(s.replace(/⟦\/?\d+⟧/g, ''))

export function inOrder(a: Element, b: Element): [Element, Element] {
  if (!a.isConnected || !b.isConnected) throw new Error('网页内容已更新，请重新选择。')
  if (a.contains(b)) return [a, a]
  if (b.contains(a)) return [b, b]
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? [b, a] : [a, b]
}

// Resolve boundaries against an inert copy. Never change layout or attributes on the source page.
function snapshot(range?: [Element, Element]) {
  const doc = document.cloneNode(true) as Document
  const live = document.body.querySelectorAll('*')
  const copy = doc.body.querySelectorAll('*')
  const pair = range && inOrder(...range)
  let a: Element | undefined, b: Element | undefined
  for (let i = 0; i < live.length; i++) {
    const el = live[i]!,
      clone = copy[i]
    if (el === pair?.[0]) a = clone
    if (el === pair?.[1]) b = clone
    if (!clone?.isConnected) continue
    if (
      el.matches(exclude) ||
      (!range && el.matches(chromeParts)) ||
      (el.parentElement?.matches('details:not([open])') && el.tagName !== 'SUMMARY')
    ) {
      clone.remove()
      continue
    }
    const css = getComputedStyle(el)
    if (
      css.display === 'none' ||
      css.visibility === 'hidden' ||
      css.visibility === 'collapse' ||
      css.contentVisibility === 'hidden' ||
      css.opacity === '0'
    ) {
      clone.remove()
      continue
    }
    // Documentation sites sometimes render examples inside an open web component.
    // Copy only the visible preformatted text, without controls or other shadow UI.
    if (el.shadowRoot && /code|snippet|syntax/.test(el.localName)) {
      const source = el.shadowRoot.querySelector('pre')
      if (source?.checkVisibility() && source.innerText.trim()) {
        const pre = doc.createElement('pre')
        pre.textContent = source.innerText
        clone.replaceChildren(pre)
      }
    }
  }
  // CodeMirror and Sandpack use block elements instead of newline characters.
  doc.body.querySelectorAll('pre').forEach((pre) => {
    const lines = Array.from(pre.querySelectorAll('.cm-line, .view-line'))
    if (lines.length) pre.textContent = lines.map((line) => line.textContent).join('\n')
    else pre.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
  })
  // Remove scripts from head too. The clone is never mounted in a live document.
  doc.head?.querySelectorAll('script,style,link,noscript').forEach((el) => el.remove())
  if (range) {
    if (!a?.isConnected || !b?.isConnected) throw new Error('选区包含不可读取的元素，请重新选择正文。')
    const r = doc.createRange()
    r.setStartBefore(a)
    r.setEndAfter(b)
    doc.body.replaceChildren(r.cloneContents())
  }
  return doc
}

function link(target: Element) {
  const ref = target.getAttribute('href')
  if (!ref) return
  try {
    const url = new URL(ref, document.baseURI)
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url.href
  } catch {
    /* Ignore malformed destinations and keep the text. */
  }
}

type Run = { text: string; mark?: Inline }
function inline(node: Node, runs: Run[], inherited?: Inline) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.nodeValue?.replace(/\s+/g, ' ').replace(/⟦(?=\/?\d+⟧)/g, '［')
    if (text) runs.push({ text, mark: inherited })
    return
  }
  if (!(node instanceof Element)) return
  if (node.tagName === 'BR') {
    runs.push({ text: '\n' })
    return
  }
  if (node.matches('code,kbd,samp,var,math')) {
    const text = node.textContent?.trim()
    if (text) runs.push({ text, mark: { kind: 'code', text, href: inherited?.href } })
    return
  }
  let mark = inherited
  const href = node.tagName === 'A' && link(node)
  if (href) mark = { kind: 'link', text: '', href }
  else if (!mark && node.matches('strong,b')) mark = { kind: 'strong', text: '' }
  else if (!mark && node.matches('em,i')) mark = { kind: 'em', text: '' }
  node.childNodes.forEach((n) => inline(n, runs, mark))
}

// Split very long paragraphs at a sentence or word boundary, never through an inline token.
function split(text: string, limit: number) {
  if (text.length <= limit) return text.length
  const head = text.slice(0, limit)
  const sentence = Math.max(...['. ', '! ', '? ', '\n'].map((ch) => head.lastIndexOf(ch)))
  if (sentence >= limit * 0.4) return sentence + 1
  const gap = head.lastIndexOf(' ')
  if (gap >= limit * 0.4) return gap
  return /[\uD800-\uDBFF]$/.test(head) ? limit - 1 : limit
}

export function blocksOf(root: Element): Block[] {
  const out: Block[] = []
  const add = (block: Omit<Block, 'id'>) => out.push({ ...block, id: 'b' + out.length })
  function emit(runs: Run[], format: { kind: Block['kind']; level?: number; prefix?: string }) {
    let text = '',
      marks: Record<string, Inline> = {},
      n = 0
    const flush = () => {
      const clean = text
        .replace(/[ \t]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .trim()
      if (clean) {
        add({ ...format, text: clean, marks: n ? marks : undefined })
        format = { ...format, prefix: undefined }
      }
      text = ''
      marks = {}
      n = 0
    }
    for (const run of runs) {
      let rest = run.text
      const m = run.mark
      if (m?.kind === 'code') {
        if (text.length > 3750) flush()
        marks[++n] = m
        text += '⟦' + n + '⟧'
        continue
      }
      while (rest) {
        if (text.length > 3600) flush()
        const count = split(rest, 3800 - text.length)
        const part = rest.slice(0, count)
        if (m && part.trim()) {
          marks[++n] = m
          text +=
            (part.startsWith(' ') ? ' ' : '') +
            '⟦' +
            n +
            '⟧' +
            part.trim() +
            '⟦/' +
            n +
            '⟧' +
            (part.endsWith(' ') ? ' ' : '')
        } else text += part
        rest = rest.slice(count)
        if (rest) flush()
      }
    }
    flush()
  }

  function walk(el: Element) {
    if (el.tagName === 'PRE') {
      const text = (el.textContent ?? '').trimEnd()
      if (text.trim()) add({ kind: 'code', text })
      return
    }
    if (el.tagName === 'TR') {
      const cells: Run[] = []
      Array.from(el.children).forEach((cell, i) => {
        if (i) cells.push({ text: '   |   ' })
        inline(cell, cells)
      })
      emit(cells, { kind: 'row' })
      return
    }
    let pending: Run[] = []
    const li = el.closest('li')
    let prefix: string | undefined
    if (li && !seen.has(li)) {
      const list = li.parentElement
      prefix =
        list?.tagName === 'OL'
          ? Number(list.getAttribute('start') || 1) + Array.from(list.children).indexOf(li) + '.'
          : '•'
    }
    function flush() {
      if (!pending.length) return
      const heading = /^H[1-6]$/.test(el.tagName)
      const before = out.length
      emit(
        pending,
        heading
          ? { kind: 'heading', level: Number(el.tagName[1]) }
          : li
            ? { kind: 'item', prefix: seen.has(li) ? undefined : prefix }
            : el.closest('blockquote')
              ? { kind: 'quote' }
              : el.tagName === 'FIGCAPTION'
                ? { kind: 'caption' }
                : { kind: 'paragraph' },
      )
      if (li && out.length > before) seen.add(li)
      pending = []
    }
    el.childNodes.forEach((node) => {
      if (node instanceof Element && (node.matches(structural) || node.querySelector(structural))) {
        flush()
        walk(node)
      } else inline(node, pending)
    })
    flush()
  }
  const seen = new Set<Element>()
  walk(root)
  return out
}

export function extract(range?: [Element, Element]): Article {
  const doc = snapshot(range)
  const fallback = doc.querySelector('article, [role="main"], main') ?? doc.body
  const h1 = space(fallback.querySelector('h1')?.textContent ?? '')
  let title = h1 || space(document.title)
  let root = range ? doc.body : fallback
  if (!range) {
    try {
      const article = new Readability(doc.cloneNode(true) as Document, {
        charThreshold: 180,
        keepClasses: false,
        serializer: (el) => el as Element,
      }).parse()
      if (article?.content && article.textContent && article.textContent.trim().length > 100) {
        // Prefer a well-delimited article if Readability pruned its code or short sections.
        if (
          fallback === doc.body ||
          article.textContent.length > (fallback.textContent?.trim().length ?? 0) * 0.75
        ) {
          if (
            fallback === doc.body ||
            article.content.querySelectorAll('pre').length >= fallback.querySelectorAll('pre').length
          ) {
            root = article.content
          }
        }
        if (!h1 && article.title) title = article.title
      }
    } catch {
      /* Use visible semantic HTML for non-article pages. */
    }
  }
  const blocks = blocksOf(root)
  if (!blocks.length) throw new Error('没有找到可阅读的正文，请尝试选择翻译区域。')
  if (!range && title && plain(blocks[0]!.text) !== title && blocks[0]!.level !== 1) {
    blocks.unshift({ id: 'title', kind: 'heading', level: 1, text: title.slice(0, 350) })
  }
  if (blocks[0]!.kind === 'heading' && plain(blocks[0]!.text) === title) blocks[0]!.level = 1
  const headings = blocks
    .filter((b) => b.kind === 'heading')
    .map((b) => plain(b.text).slice(0, 150))
    .slice(0, 16)
  const url = new URL(location.href)
  url.username = ''
  url.password = ''
  return { url: url.href, title: title.slice(0, 350), headings, blocks }
}
