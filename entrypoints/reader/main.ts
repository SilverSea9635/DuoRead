import { platformKey } from '../../adapters/platform'
import { chromePlatform } from '../../adapters/chrome'
import { createApp } from 'vue'
import '../../components/base.css'
import './reader.css'
import App from './App.vue'

createApp(App).provide(platformKey, chromePlatform).mount('#app')
