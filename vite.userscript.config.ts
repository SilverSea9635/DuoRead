import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import monkey from 'vite-plugin-monkey'
import pkg from './package.json'

// Pin both the CDN version and its exact npm file. No runtime downloads of application code.
function library(name: 'vue' | '@mozilla/readability', file: string) {
  const content = readFileSync('node_modules/' + name + '/' + file)
  const hash = createHash('sha256').update(content).digest('hex')
  return (
    'https://cdn.jsdelivr.net/npm/' + name + '@' + pkg.dependencies[name] + '/' + file + '#sha256=' + hash
  )
}
const repo = 'https://github.com/SilverSea9635/DuoRead'
const notice = [
  readFileSync('LICENSE', 'utf8'),
  'Selected icons from @lucide/vue ' +
    pkg.dependencies['@lucide/vue'] +
    ' (https://github.com/lucide-icons/lucide). No standalone browser build for this package.',
  readFileSync('node_modules/@lucide/vue/LICENSE', 'utf8'),
].join('\n')

export default defineConfig({
  publicDir: false,
  plugins: [
    // Keep SFC styles as strings. Only the mounted view's shadow root receives its styles.
    vue({ features: { customElement: true } }),
    monkey({
      entry: 'userscript/main.ts',
      userscript: {
        name: '对页 DuoRead · AI 英中双语阅读',
        description:
          '在新标签页对照阅读英文原文与中文译文。支持全文、选区和专业术语分析。使用自备的模型接口。',
        namespace: repo,
        version: pkg.version,
        author: 'SilverSea9635',
        homepageURL: repo,
        supportURL: repo + '/issues',
        license: 'MIT',
        match: ['https://*/*', 'http://*/*'],
        'run-at': 'document-start',
        noframes: true,
        sandbox: 'DOM',
        connect: ['*'],
      },
      generate({ userscript }) {
        return userscript + '\n\n/*\n' + notice + '\n*/\n'
      },
      build: {
        fileName: 'duoread.user.js',
        externalGlobals: {
          vue: ['Vue', library('vue', 'dist/vue.runtime.global.prod.js')],
          '@mozilla/readability': ['({ Readability })', library('@mozilla/readability', 'Readability.js')],
        },
      },
    }),
  ],
  build: { outDir: '.output', emptyOutDir: false, minify: false, cssMinify: false, target: 'es2022' },
})
