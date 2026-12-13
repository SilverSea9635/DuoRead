import { defineConfig } from 'wxt'

export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: '对页 · 英中双语阅读',
    description: '提取网页正文或框选起止段落，用自己配置的大模型翻译，在新标签页双栏对读。',
    minimum_chrome_version: '120',
    permissions: ['activeTab', 'scripting', 'storage'],
    optional_host_permissions: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
    action: { default_title: '用对页翻译' },
  },
})
