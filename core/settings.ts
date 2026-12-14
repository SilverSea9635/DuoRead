import type { Config } from './types'

export const initial: Config = { base: '', key: '', model: '' }

export function endpoint(config: Config) {
  let url: URL
  try {
    url = new URL(config.base.trim())
  } catch {
    throw new Error('请填写完整的 API 地址，包含 https:// 和版本路径。')
  }
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) {
    throw new Error('远程接口需使用 HTTPS。本机接口可用 http://localhost 或 http://127.0.0.1。')
  }
  if (url.username || url.password || url.search || url.hash)
    throw new Error('请从 API 地址中移除用户名、密码、查询参数和锚点。')
  if (!config.model.trim()) throw new Error('请填写模型名称。')
  if (!config.key.trim() && !loopback) throw new Error('请填写 API Key。')
  const base = url.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
  return { url: base + '/chat/completions', origin: url.protocol + '//' + url.hostname + '/*' }
}
