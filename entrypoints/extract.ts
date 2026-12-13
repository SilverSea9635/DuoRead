import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script'
import { extract } from '../core/extract'
import { selectRange } from '../core/selector'
import type { Extract, Reply, Submit } from '../core/types'

export default defineUnlistedScript(() => {
  // Only one selection UI and message handler per isolated world, even after repeated injection.
  const scope = globalThis as typeof globalThis & { stopDuoread?: () => void }
  scope.stopDuoread?.()
  let close: (() => void) | undefined
  function receive(msg: Extract, sender: chrome.runtime.MessageSender, respond: (reply: Reply) => void) {
    if (msg.kind !== 'extract' || sender.id !== chrome.runtime.id) return
    chrome.runtime.onMessage.removeListener(receive)
    const submit = async (range?: [Element, Element]) => {
      const data: Submit = { kind: 'submit', nonce: msg.nonce, article: extract(range) }
      const res: Reply = await chrome.runtime.sendMessage(data)
      if (!res?.ok) throw new Error(res?.error || '未能打开阅读页。')
    }
    if (msg.selection === 'range') {
      close = selectRange(submit)
      respond({ ok: true })
    } else {
      submit().then(
        () => respond({ ok: true }),
        (e) => respond({ error: e.message }),
      )
      return true
    }
  }
  chrome.runtime.onMessage.addListener(receive)
  scope.stopDuoread = () => {
    close?.()
    chrome.runtime.onMessage.removeListener(receive)
  }
})
