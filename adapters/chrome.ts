import type { Platform } from './platform'
import type { Config, Job, Launch, Progress, Reply } from '../core/types'
import { endpoint, initial } from '../core/settings'

export const lockStorage = () => chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })

export const chromePlatform: Platform = {
  async settings() {
    const { config, mode } = await chrome.storage.local.get(['config', 'mode'])
    return {
      config: (config as Config | undefined) ?? { ...initial },
      mode: mode === 'pro' ? 'pro' : 'fast',
    }
  },
  hasPermission: (config) => chrome.permissions.contains({ origins: [endpoint(config).origin] }),
  authorize: (origin) => chrome.permissions.request({ origins: [origin] }),
  async saveConfig(config, previous) {
    await lockStorage()
    await chrome.storage.local.set({ config })
    if (previous && previous !== endpoint(config).origin)
      await chrome.permissions.remove({ origins: [previous] }).catch(() => {})
  },
  saveMode: (mode) => chrome.storage.local.set({ mode }),
  showOptions: () => {
    void chrome.runtime.openOptionsPage()
  },
  async launch(selection, mode) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !/^https?:\/\//.test(tab.url || '')) throw new Error('请先打开要翻译的英文网页。')
    const msg: Launch = { kind: 'launch', tab: tab.id, selection, mode }
    const response: Reply = await chrome.runtime.sendMessage(msg)
    if (!response?.ok) throw new Error(response?.error || '请刷新网页后重试。')
    window.close()
  },
  preferences: () => chrome.storage.local.get(['dark', 'size']),
  savePreferences: (value) => chrome.storage.local.set(value),
  async loadReader() {
    const id = (await chrome.tabs.getCurrent())?.id
    const items = await chrome.storage.session.get(['job:' + id, 'progress:' + id])
    return {
      job: items['job:' + id] as Job | undefined,
      progress: items['progress:' + id] as Progress | undefined,
    }
  },
  async saveProgress(progress) {
    const id = (await chrome.tabs.getCurrent())?.id
    if (id) await chrome.storage.session.set({ ['progress:' + id]: progress })
  },
  async openSource(current) {
    try {
      if (current.sourceTab === undefined) throw new Error()
      const source = await chrome.tabs.get(current.sourceTab)
      if (source.url !== current.article.url) throw new Error()
      await chrome.tabs.update(current.sourceTab, { active: true })
      await chrome.windows.update(source.windowId, { focused: true })
    } catch {
      await chrome.tabs.create({ url: current.article.url })
    }
  },
}
