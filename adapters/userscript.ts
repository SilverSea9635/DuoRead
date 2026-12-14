import { extract } from '../core/extract'
import { selectRange } from '../core/selector'
import { initial, endpoint } from '../core/settings'
import type { Config, Mode } from '../core/types'
import type { Platform, Preferences } from './platform'
import { gmRequest } from '../userscript/request'
import { openTab, type TabState } from '../userscript/tabs'

export function scriptPlatform(close: () => void, tab?: TabState) {
  let cancelPicker: (() => void) | undefined
  function cancelSelection() {
    cancelPicker?.()
    cancelPicker = undefined
  }
  const platform: Platform = {
    async settings() {
      return {
        config: GM_getValue<Config>('config', { ...initial }),
        mode: GM_getValue<Mode>('mode', 'fast') === 'pro' ? 'pro' : 'fast',
      }
    },
    async hasPermission(config) {
      endpoint(config)
      return true // Tampermonkey handles provider authorization on the first request.
    },
    async authorize() {
      return true
    },
    async saveConfig(config) {
      GM_setValue('config', config)
    },
    async saveMode(mode) {
      GM_setValue('mode', mode)
    },
    showOptions() {
      cancelSelection()
      close()
      openTab()
    },
    async launch(selection, mode) {
      cancelSelection()
      const send = async (range?: [Element, Element]) => {
        const article = extract(range)
        openTab({ mode, article })
      }
      if (selection === 'all') await send()
      else cancelPicker = selectRange(send)
      close()
    },
    async preferences() {
      return GM_getValue<Partial<Preferences>>('preferences', {})
    },
    async savePreferences(prefs) {
      GM_setValue('preferences', prefs)
    },
    async loadReader() {
      return { job: tab?.job, progress: tab?.progress }
    },
    async saveProgress(progress) {
      if (tab) {
        tab.progress = progress
        GM_saveTab(tab)
      }
    },
    async openSource(job) {
      GM_openInTab(job.article.url, { active: true, insert: true })
    },
    request: gmRequest,
  }
  return { ...platform, cancelSelection }
}
