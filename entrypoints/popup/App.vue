<script setup lang="ts">
import { ref, onMounted } from 'vue'
import {
  Settings2,
  ArrowRight,
  Zap,
  BookOpenText,
  Scan,
  FileText,
  LoaderCircle,
  ChevronRight,
} from '@lucide/vue'
import Brand from '../../components/Brand.vue'
import { hasPermission, settings } from '../../core/settings'
import type { Launch, Reply, Mode, Selection } from '../../core/types'

const mode = ref<Mode>('fast')
const model = ref('')
const error = ref('')
const busy = ref<Selection>()
const ready = ref(false)
const configured = ref(false)

onMounted(async () => {
  const saved = await settings()
  mode.value = saved.mode
  model.value = saved.config.model
  configured.value = !!model.value && (await hasPermission(saved.config).catch(() => false))
  ready.value = true
})

function options() {
  void chrome.runtime.openOptionsPage()
}
async function choose(value: Mode) {
  mode.value = value
  await chrome.storage.local.set({ mode: value })
}
async function start(selection: Selection) {
  if (!configured.value) return options()
  error.value = ''
  busy.value = selection
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !/^https?:\/\//.test(tab.url || '')) throw new Error('请先打开要翻译的英文网页。')
    const msg: Launch = { kind: 'launch', tab: tab.id, selection, mode: mode.value }
    const response: Reply = await chrome.runtime.sendMessage(msg)
    if (!response?.ok) throw new Error(response?.error || '请刷新网页后重试。')
    window.close()
  } catch (e) {
    error.value = (e as Error).message
    busy.value = undefined
  }
}
</script>

<template>
  <main>
    <header>
      <Brand />
      <button class="icon" aria-label="模型设置" title="模型设置" @click="options">
        <Settings2 :size="19" />
      </button>
    </header>
    <div class="language" aria-label="英文翻译成简体中文">
      <span lang="en">English</span><ArrowRight :size="24" /><span>简体中文</span>
    </div>
    <div class="mode" role="group" aria-label="翻译模式">
      <button :aria-pressed="mode === 'fast'" @click="choose('fast')"><Zap :size="16" />快速翻译</button>
      <button :aria-pressed="mode === 'pro'" @click="choose('pro')">
        <BookOpenText :size="16" />专业翻译
      </button>
    </div>
    <p class="hint" aria-live="polite">
      {{ mode === 'fast' ? '优先翻译首屏，适合日常阅读' : '先分析领域和术语，适合论文与技术文档' }}
    </p>
    <div class="actions" v-if="ready && configured">
      <button class="primary" :disabled="!!busy" @click="start('all')">
        <LoaderCircle v-if="busy === 'all'" class="spin" :size="17" /><FileText v-else :size="17" />
        {{ busy === 'all' ? '正在提取正文' : '翻译全文' }}
      </button>
      <button class="secondary" :disabled="!!busy" @click="start('range')">
        <Scan :size="18" />选择翻译区域
      </button>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
    </div>
    <div class="actions" v-else>
      <button class="primary" :disabled="!ready" @click="options">
        {{ model ? '授权模型接口' : '配置翻译模型' }} <ChevronRight :size="16" />
      </button>
      <p class="setup">配置一次，即可翻译全文或选定段落。</p>
    </div>
    <footer v-if="configured">
      <button @click="options" :title="model">
        <i /><span>{{ model }}</span
        ><ChevronRight :size="15" />
      </button>
    </footer>
  </main>
</template>

<style scoped>
main {
  width: 348px;
  padding: 17px 21px 0;
}
header,
.language,
footer button {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
header .icon {
  margin-right: -6px;
}
.language {
  justify-content: center;
  gap: 24px;
  padding: 24px 0 22px;
  font:
    600 22px/1.45 'Songti SC',
    'STSong',
    serif;
}
.language [lang='en'] {
  font:
    500 26px/1.2 Georgia,
    'Times New Roman',
    serif;
  letter-spacing: -0.04em;
}
.language svg {
  color: var(--accent);
  stroke-width: 1.6;
}
.mode {
  padding: 4px;
  border-radius: 11px;
  display: flex;
  background: var(--soft);
}
.mode button {
  flex: 1;
  height: 35px;
  font-size: 13px;
  gap: 7px;
  border-radius: 8px;
  color: var(--muted);
  font-weight: 500;
}
.mode button[aria-pressed='true'] {
  color: var(--accent);
  background: var(--paper);
  box-shadow:
    0 2px 5px #1112390d,
    0 1px 2px #1112390d;
  font-weight: 600;
}
.hint,
.setup {
  font-size: 12px;
  color: var(--muted);
  text-align: center;
}
.hint {
  margin: 10px 0 22px;
}
.actions {
  display: grid;
  gap: 10px;
  padding-bottom: 19px;
}
.actions button {
  height: 44px;
}
.setup {
  padding: 2px 0;
}
footer {
  border-top: 1px solid var(--rule);
}
footer button {
  color: var(--muted);
  font-size: 12px;
  width: 100%;
  padding: 13px 0 14px;
  text-align: left;
}
footer button:hover {
  color: var(--accent);
}
footer span {
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  flex: 1;
}
footer i {
  background: var(--good);
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
</style>
