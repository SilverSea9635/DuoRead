<script setup lang="ts">
import { usePlatform } from '../../adapters/platform'
import { onMounted, ref, watch } from 'vue'
import {
  ArrowUpRight,
  Settings2,
  Sun,
  Moon,
  Minus,
  Plus,
  Check,
  LoaderCircle,
  RefreshCw,
  CircleAlert,
} from '@lucide/vue'
import Brand from '../../components/Brand.vue'
import Passage from '../../components/Passage.vue'
import { needsTranslation } from '../../core/translate'
import { useReader } from './useReader'
const platform = usePlatform()

const {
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
} = useReader()
const dark = ref(matchMedia('(prefers-color-scheme: dark)').matches)
const size = ref(19)
const showFont = ref(false)
const controls = ref<HTMLElement>()
const settings = () => platform.showOptions()
async function persist() {
  await platform.savePreferences({ dark: dark.value, size: size.value })
}
function setSize(value: number) {
  size.value = Math.max(15, Math.min(value, 26))
  void persist()
}
function toggle() {
  dark.value = !dark.value
  void persist()
}
watch(
  dark,
  (value) => {
    document.documentElement.dataset.theme = value ? 'dark' : 'light'
  },
  { immediate: true },
)
onMounted(async () => {
  const prefs = await platform.preferences()
  if (typeof prefs.dark === 'boolean') dark.value = prefs.dark
  if (typeof prefs.size === 'number') size.value = prefs.size
})
onMounted(() => {
  controls.value?.getRootNode().addEventListener('pointerdown', (e) => {
    if (controls.value && !e.composedPath().includes(controls.value)) showFont.value = false
  })
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') showFont.value = false
})
</script>

<template>
  <header class="top">
    <div class="tools">
      <Brand />
      <button v-if="site" class="source" title="返回原文" @click="openSource">
        <span>{{ site }}</span><ArrowUpRight :size="14" />
      </button>
      <div class="status" role="status" v-if="job" :title="completed + ' / ' + count + ' 段'">
        <template v-if="busy"
          ><LoaderCircle class="spin" :size="15" />{{
            phase === 'analyze' ? '分析领域与术语' : '翻译中 ' + progress + '%'
          }}</template
        >
        <template v-else-if="fail"><CircleAlert :size="15" />部分未完成</template>
        <template v-else><Check :size="16" />{{ count ? '翻译完成' : '无需翻译' }}</template>
      </div>
      <div class="controls">
        <div class="font" ref="controls">
          <button
            class="icon aa"
            :aria-expanded="showFont"
            aria-label="调整字号"
            title="调整字号"
            @click="showFont = !showFont"
          >
            Aa
          </button>
          <div class="scale" v-if="showFont">
            <button class="icon" aria-label="减小字号" :disabled="size <= 15" @click="setSize(size - 1)">
              <Minus :size="17" />
            </button>
            <button class="size" title="恢复默认字号" @click="setSize(19)">{{ size }} px</button>
            <button class="icon" aria-label="增大字号" :disabled="size >= 26" @click="setSize(size + 1)">
              <Plus :size="17" />
            </button>
          </div>
        </div>
        <button
          class="icon"
          :aria-label="dark ? '浅色模式' : '深色模式'"
          :title="dark ? '浅色模式' : '深色模式'"
          @click="toggle"
        >
          <Sun v-if="dark" :size="18" /><Moon v-else :size="18" />
        </button>
        <button class="icon" aria-label="模型设置" title="模型设置" @click="settings">
          <Settings2 :size="19" />
        </button>
      </div>
    </div>
    <div class="progress" v-if="busy && job" :style="{ width: progress + '%' }"></div>
  </header>
  <p class="fatal" v-if="fatal">{{ fatal }}</p>
  <aside v-if="fail && !busy" class="failure" role="alert">
    <span>{{ outstanding ? outstanding + ' 段未完成。' : '' }}{{ fail }}</span>
    <button class="retry" @click="start()"><RefreshCw :size="14" />重试</button>
    <button v-if="mode === 'pro' && !guide" class="retry" @click="start(true)">改用快速翻译</button>
    <button class="retry" @click="settings">检查设置</button>
  </aside>
  <main v-if="job" :style="{ '--size': size + 'px' }">
    <p v-if="warning" class="error">{{ warning }}</p>
    <div class="pair languages"><span lang="en">English</span><span>简体中文</span></div>
    <article>
      <template v-for="b in job.article.blocks" :key="b.id">
        <pre v-if="b.kind === 'code'"><code>{{ b.text }}</code></pre>
        <div v-else class="pair" :class="[b.kind, b.level ? 'level-' + b.level : '']">
          <Passage lang="en" :block="b" :text="b.text" />
          <Passage
            lang="zh-CN"
            v-if="done[b.id] || !needsTranslation(b)"
            :block="b"
            :text="done[b.id] || b.text"
          />
          <div class="missing" v-else-if="failed[b.id] || (!busy && fail)">
            <button :disabled="busy" @click="start()"><RefreshCw :size="14" />重试未完成段落</button>
          </div>
          <div v-else class="placeholder" aria-label="等待翻译">
            <i :style="{ width: Math.min(93, Math.max(22, b.text.length * 0.95)) + '%' }"></i>
            <i
              v-if="b.text.length > 105"
              :style="{ width: Math.min(88, (b.text.length - 70) * 0.66) + '%' }"
            ></i>
            <i v-if="b.text.length > 235" style="width: 55%"></i>
          </div>
        </div>
      </template>
    </article>
  </main>
</template>
