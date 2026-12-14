// These views use closed shadow roots. Resolve their layout through DevTools, then use real
// keyboard and pointer events. Do not replace GM APIs or inject application state.
import { setTimeout as delay } from 'node:timers/promises'

export async function until(poll, message, timeout = 12000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = await poll()
    if (value) return value
    await delay(120)
  }
  throw new Error(message)
}

function flatten(node) {
  return [node, ...(node.children || []).flatMap(flatten), ...(node.shadowRoots || []).flatMap(flatten)]
}
function text(node) {
  return node.nodeType === 3 ? node.nodeValue : (node.children ?? []).map(text).join('').trim()
}
const attr = (node, name) => {
  const list = node.attributes || []
  const index = list.findIndex((item, i) => i % 2 === 0 && item === name)
  return index === -1 ? undefined : list[index + 1]
}
export async function driver(page) {
  const client = await page.context().newCDPSession(page)
  const nodes = async () => {
    const { root } = await client.send('DOM.getDocument', { depth: -1, pierce: true })
    return flatten(root)
  }
  async function find(name) {
    return until(
      async () =>
        (await nodes()).find((n) =>
          name.startsWith('#')
            ? attr(n, 'id') === name.slice(1)
            : n.nodeName === 'BUTTON' && (attr(n, 'aria-label') === name || text(n) === name),
        ),
      'Missing control: ' + name,
    )
  }
  async function click(name) {
    await page.bringToFront()
    const { nodeId } = await find(name)
    await client.send('DOM.scrollIntoViewIfNeeded', { nodeId })
    const { model } = await client.send('DOM.getBoxModel', { nodeId })
    await page.mouse.click((model.border[0] + model.border[4]) / 2, (model.border[1] + model.border[5]) / 2)
  }
  async function fill(name, value) {
    await click(name)
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(value)
  }
  const content = async () =>
    (await nodes())
      .filter((n) => n.nodeType === 3)
      .map((n) => n.nodeValue)
      .join(' ')
  const wait = async (value) =>
    until(async () => (await content()).includes(value), 'Missing text: ' + value)
  return { click, fill, content, wait }
}
