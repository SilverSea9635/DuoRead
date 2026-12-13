<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { Eye, EyeOff, LoaderCircle, Check, ShieldCheck, PlugZap } from '@lucide/vue'
import Brand from '../../components/Brand.vue'
import { endpoint, initial, lockStorage, settings } from '../../core/settings'
import { complete } from '../../core/model'

const config = reactive({ ...initial })
const show = ref(false)
const task = ref('')
const feedback = ref('')
const error = ref(false)
const ready = ref(false)
let previous = ''
let keyOrigin = ''
function protectKey() {
  if (!config.key || !keyOrigin) return
  try {
    if (new URL(config.base).origin === keyOrigin) return
  } catch {
    /* address is being edited */
  }
  config.key = ''
  keyOrigin = ''
}
function rememberOrigin() {
  try {
    keyOrigin = new URL(config.base).origin
  } catch {
    keyOrigin = ''
  }
}
onMounted(async () => {
  const saved = (await settings()).config
  Object.assign(config, saved)
  if (saved.base) {
    previous = endpoint(saved).origin
    rememberOrigin()
  }
  ready.value = true
})
watch(config, () => {
  feedback.value = ''
})

async function run(action: 'save' | 'test') {
  if (task.value) return
  task.value = action
  feedback.value = ''
  error.value = false
  const value = { base: config.base.trim(), model: config.model.trim(), key: config.key.trim() }
  try {
    const { origin } = endpoint(value)
    const allowed = await chrome.permissions.request({ origins: [origin] })
    if (!allowed) throw new Error('需要允许访问该模型网站，才能发送翻译请求。')
    if (action === 'test') {
      await complete(value, 'Reply with the single word OK.', 'Connection test')
      feedback.value = '连接成功，模型已响应。'
    } else {
      await lockStorage()
      await chrome.storage.local.set({ config: value })
      if (previous && previous !== origin)
        await chrome.permissions.remove({ origins: [previous] }).catch(() => {})
      previous = origin
      rememberOrigin()
      show.value = false
      feedback.value = '已保存。返回英文网页，点击对页即可翻译。'
    }
  } catch (e) {
    error.value = true
    feedback.value = (e as Error).message
  } finally {
    task.value = ''
  }
}
</script>

<template>
  <main>
    <Brand />
    <h1>模型设置</h1>
    <p class="intro">连接兼容 OpenAI Chat Completions 的模型服务。</p>
    <form @submit.prevent="run('save')" autocomplete="off">
      <label for="base">API 地址 <span>Base URL</span></label>
      <input
        id="base"
        v-model="config.base"
        @input="protectKey"
        type="url"
        placeholder="https://api.example.com/v1"
        spellcheck="false"
        :disabled="!!task"
        required
      />
      <p class="tip">填写服务商提供的基础地址，插件会自动补全 /chat/completions。</p>
      <label for="key">API Key</label>
      <div class="key">
        <input
          id="key"
          v-model="config.key"
          @input="rememberOrigin"
          :type="show ? 'text' : 'password'"
          autocomplete="new-password"
          spellcheck="false"
          :disabled="!!task"
          placeholder="请输入密钥，本机服务可留空"
        />
        <button
          class="icon"
          :aria-label="show ? '隐藏密钥' : '显示密钥'"
          :title="show ? '隐藏密钥' : '显示密钥'"
          type="button"
          @click="show = !show"
        >
          <EyeOff v-if="show" :size="18" /><Eye v-else :size="18" />
        </button>
      </div>
      <label for="model">模型名称 <span>Model ID</span></label>
      <input
        id="model"
        v-model="config.model"
        placeholder="填写服务商提供的模型 ID"
        spellcheck="false"
        :disabled="!!task"
        required
      />
      <div class="privacy">
        <ShieldCheck :size="18" />
        <p>
          密钥保存在本机浏览器中，未额外加密。点击翻译后，正文、网站域名和文章标题会发送到你配置的接口。测试连接只发送一条简短消息，可能产生少量费用。
        </p>
      </div>
      <div class="buttons">
        <button type="button" class="secondary" @click="run('test')" :disabled="!!task || !ready">
          <LoaderCircle class="spin" v-if="task === 'test'" :size="16" /><PlugZap v-else :size="17" />
          {{ task === 'test' ? '正在连接' : '测试连接' }}
        </button>
        <button class="primary" type="submit" :disabled="!!task || !ready">保存配置</button>
      </div>
      <p role="status" :class="['result', { error }]" v-if="feedback">
        <Check :size="17" v-if="!error" />{{ feedback }}
      </p>
    </form>
  </main>
</template>

<style scoped>
main {
  width: min(510px, 100% - 44px);
  margin: clamp(36px, 8vh, 100px) auto 40px;
}
h1 {
  margin: 36px 0 6px;
  font-size: 27px;
  line-height: 1.4;
  font-weight: 650;
}
.intro {
  color: var(--muted);
  font-size: 14px;
  margin-bottom: 32px;
}
label {
  display: block;
  margin: 22px 0 8px;
  font-size: 14px;
  font-weight: 580;
}
label span {
  font-size: 13px;
  margin-left: 5px;
  font-weight: 400;
  color: var(--muted);
}
input {
  width: 100%;
  border: 1px solid #d6d8e3;
  border-radius: 9px;
  height: 45px;
  background: var(--paper);
  padding: 0 13px;
  font-size: 14px;
}
input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--tint);
}
input::placeholder {
  color: #85899b;
}
.tip {
  font-size: 12px;
  color: var(--muted);
  margin-top: 7px;
}
.key {
  position: relative;
}
.key input {
  padding-right: 46px;
}
.key .icon {
  position: absolute;
  right: 6px;
  top: 5px;
}
.privacy {
  color: var(--muted);
  display: flex;
  gap: 9px;
  font-size: 13px;
  margin: 22px 0 29px;
  line-height: 1.75;
}
.privacy svg {
  color: var(--accent);
  margin-top: 2px;
}
.buttons {
  border-top: 1px solid var(--rule);
  padding-top: 24px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.primary {
  min-width: 114px;
}
.result {
  margin-top: 15px;
  font-size: 14px;
  display: flex;
  gap: 7px;
  align-items: center;
}
.result:not(.error) {
  color: var(--good);
}
</style>
