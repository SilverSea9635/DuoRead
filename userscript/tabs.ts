import type { Job, Progress } from '../core/types'

// The fragment is just a random ticket. Never put the article, the key, or the provider URL there.
const prefix = 'duoread:open:'
const maxAge = 90_000
type TabState = {
  token: string
  address: string
  job?: Job
  progress?: Progress
}
type Pending = { expires: number; state: TabState }

function address() {
  const url = new URL(location.href)
  url.username = url.password = url.hash = ''
  return url.href
}

export function openTab(job?: Job) {
  for (const key of GM_listValues()) {
    if (!key.startsWith(prefix)) continue
    const pending = GM_getValue<Pending | undefined>(key)
    if (!pending || pending.expires <= Date.now()) GM_deleteValue(key)
  }
  const token = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const key = prefix + token
  const state: TabState = { token, address: address(), job }
  // TM injects only into matched HTTP(S) documents. Reopen this page in a fresh tab and
  // intercept just that navigation. Never replace the source document or use a third-party host.
  GM_setValue(key, { expires: Date.now() + maxAge, state })
  try {
    GM_openInTab(state.address + '#duoread-' + token, { active: true, insert: true, setParent: true })
    setTimeout(() => GM_deleteValue(key), maxAge)
  } catch {
    GM_deleteValue(key)
    throw new Error('未能打开标签页，请检查脚本管理器的权限。')
  }
}

export function receiveTab(open: (tab: TabState) => void, normal: () => void) {
  const token = /^#duoread-([a-f0-9]{40})$/.exec(location.hash)?.[1]
  if (!token) return normal()
  const key = prefix + token
  const entry = GM_getValue<Pending | undefined>(key)
  if (
    entry &&
    entry.expires > Date.now() &&
    entry.state.address === address() &&
    entry.state.token === token
  ) {
    window.stop()
    // After hand-off, progress belongs to this tab and disappears when the tab closes.
    GM_saveTab(entry.state)
    GM_deleteValue(key)
    return open(entry.state)
  }
  // A copied URL or a web page inventing a hash cannot start a translation.
  GM_getTab<TabState>((state) => {
    if (state?.token !== token || state.address !== address()) return normal()
    window.stop()
    open(state)
  })
}

export type { TabState }
