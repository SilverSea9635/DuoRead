import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
import { analyze, needsTranslation, runBatches, schedule } from '../../core/translate'
import { settings, hasPermission } from '../../core/settings'
import type { Job, Progress, Guide, Mode } from '../../core/types'

export function useReader() {
  const job = shallowRef<Job>()
  const guide = shallowRef<Guide>()
  const mode = ref<Mode>('fast')
  const phase = ref<'init' | 'analyze' | 'translate' | 'idle'>('init')
  const fatal = ref('')
  const warning = ref('')
  const fail = ref('')
  const done = reactive<Record<string, string>>({})
  const failed = reactive<Record<string, boolean>>({})
  const count = computed(() => job.value?.article.blocks.filter(needsTranslation).length || 0)
  const completed = computed(() => Object.keys(done).length)
  const outstanding = computed(() => Object.keys(failed).length)
  const progress = computed(() => (count.value ? Math.floor((completed.value / count.value) * 100) : 100))
  const busy = computed(() => phase.value !== 'idle')
  const site = computed(() => job.value && new URL(job.value.article.url).hostname.replace(/^www\./, ''))
  let cacheKey = ''
  let controller: AbortController | undefined
  let write = Promise.resolve()
  const save = () => {
    const state: Progress = { done: { ...done }, guide: guide.value }
    write = write
      .then(() => chrome.storage.session.set({ [cacheKey]: state }))
      .catch(() => {
        warning.value = '当前浏览器会话存储空间不足，刷新后可能需要重新翻译。'
      })
  }

  async function start(fast = false) {
    if (!job.value || busy.value) return
    if (fast) mode.value = 'fast'
    const article = job.value.article
    const queue = schedule(article, done)
    if (!queue.length) return
    controller = new AbortController()
    const signal = controller.signal
    phase.value = 'translate'
    fail.value = ''
    Object.keys(failed).forEach((id) => delete failed[id])
    try {
      const { config } = await settings()
      if (!(await hasPermission(config))) throw new Error('请先在设置中授权访问模型接口。')
      if (mode.value === 'pro' && !guide.value) {
        phase.value = 'analyze'
        guide.value = await analyze(config, article, signal)
        save()
      }
      phase.value = 'translate'
      await runBatches(config, article, queue, guide.value, signal, {
        success(items) {
          Object.assign(done, items)
          save()
        },
        failure(items, message) {
          for (const item of items) failed[item.id] = true
          fail.value = message
        },
      })
    } catch (e) {
      fail.value = (e as Error).message
    } finally {
      await write
      phase.value = 'idle'
    }
  }

  async function openSource() {
    const current = job.value
    if (!current) return
    try {
      const source = await chrome.tabs.get(current.sourceTab)
      if (source.url !== current.article.url) throw new Error()
      await chrome.tabs.update(current.sourceTab, { active: true })
      await chrome.windows.update(source.windowId, { focused: true })
    } catch {
      await chrome.tabs.create({ url: current.article.url })
    }
  }

  onMounted(async () => {
    try {
      const tab = await chrome.tabs.getCurrent()
      cacheKey = 'progress:' + tab?.id
      const key = 'job:' + tab?.id
      const snapshot = await chrome.storage.session.get([key, cacheKey])
      const task = snapshot[key] as Job | undefined
      if (!task) throw new Error('当前阅读任务已结束。请回到英文网页，点击对页重新翻译。')
      job.value = task
      mode.value = task.mode
      document.title = (task.article.title || site.value) + ' · 对页'
      const saved = snapshot[cacheKey] as Progress | undefined
      Object.assign(done, saved?.done)
      guide.value = saved?.guide
      phase.value = 'idle'
      await start()
    } catch (e) {
      fatal.value = (e as Error).message
    }
  })
  window.addEventListener('pagehide', () => controller?.abort())
  return {
    job,
    guide,
    phase,
    mode,
    fatal,
    warning,
    fail,
    failed,
    done,
    progress,
    busy,
    site,
    outstanding,
    count,
    completed,
    start,
    openSource,
  }
}
