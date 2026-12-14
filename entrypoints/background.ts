import { defineBackground } from 'wxt/utils/define-background'
import { lockStorage } from '../adapters/chrome'
import type { Extract, Job, Launch, Reply, Submit } from '../core/types'

async function launch(msg: Launch): Promise<Reply> {
  const tabId = msg.tab
  let script
  try {
    ;[script] = await chrome.scripting.executeScript({ target: { tabId }, files: ['extract.js'] })
  } catch {
    throw new Error('无法读取此页。请在普通网页中使用，或刷新原网页后重试。')
  }
  if (!script?.documentId) throw new Error('没有找到可翻译的网页。')
  const nonce = crypto.randomUUID()
  await chrome.storage.session.set({
    ['pending:' + tabId]: { nonce, mode: msg.mode, doc: script.documentId },
  })
  const request: Extract = { kind: 'extract', selection: msg.selection, nonce }
  return chrome.tabs.sendMessage(tabId, request, { documentId: script.documentId })
}

async function submit(msg: Submit, sender: chrome.runtime.MessageSender): Promise<Reply> {
  const sourceTab = sender.tab?.id
  if (!sourceTab || sender.frameId !== 0) throw new Error('请在网页正文中使用。')
  const key = 'pending:' + sourceTab
  const pending = (await chrome.storage.session.get(key))[key] as
    { nonce: string; doc: string; mode: Job['mode'] } | undefined
  if (!pending || pending.nonce !== msg.nonce || pending.doc !== sender.documentId) {
    throw new Error('选区已失效，请从插件重新发起翻译。')
  }
  const job: Job = { mode: pending.mode, article: msg.article, sourceTab }
  const page = await chrome.tabs.create({ url: 'about:blank', active: false, openerTabId: sourceTab })
  const id = page.id!
  try {
    await chrome.storage.session.set({ ['job:' + id]: job })
    await chrome.storage.session.remove(key)
    await chrome.tabs.update(id, { url: chrome.runtime.getURL('reader.html'), active: true })
    return { ok: true }
  } catch {
    await chrome.tabs.remove(id).catch(() => {})
    throw new Error('无法打开阅读页。请关闭闲置的阅读页，或选择较短的正文。')
  }
}

export default defineBackground(() => {
  void lockStorage()
  chrome.tabs.onRemoved.addListener((id) => {
    void chrome.storage.session.remove(['job:' + id, 'progress:' + id, 'pending:' + id])
  })
  chrome.tabs.onUpdated.addListener((id, change) => {
    if (
      change.url &&
      !change.url.startsWith(chrome.runtime.getURL('reader.html')) &&
      change.url !== 'about:blank'
    ) {
      void chrome.storage.session.remove(['job:' + id, 'progress:' + id])
    }
  })
  chrome.runtime.onMessage.addListener((message: Launch | Submit, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return
    let task: Promise<Reply>
    if (message.kind === 'launch' && sender.url === chrome.runtime.getURL('popup.html'))
      task = launch(message)
    else if (message.kind === 'submit') task = submit(message, sender)
    else return
    task.then(reply, (error) => reply({ error: error?.message || '无法读取此网页，请重新尝试。' }))
    return true
  })
})
