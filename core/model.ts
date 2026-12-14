import { endpoint } from './settings'
import type { Config } from './types'

export class ModelError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
    readonly providerFailure = false,
  ) {
    super(message)
  }
}

export type ModelRequest = (
  url: string,
  init: {
    headers: Record<string, string>
    body: string
    signal: AbortSignal
  },
) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>

const post: ModelRequest = (url, init) =>
  fetch(url, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    ...init,
  })

export async function complete(
  config: Config,
  system: string,
  user: string,
  signal?: AbortSignal,
  request: ModelRequest = post,
) {
  const { url } = endpoint(config)
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 100_000)
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (config.key.trim()) headers.Authorization = 'Bearer ' + config.key.trim()
    const response = await request(url, {
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model.trim(),
        stream: false,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    if (!response.ok) {
      const codes: Record<number, string> = {
        400: '请检查模型名称和接口兼容性',
        401: '请检查 API Key',
        402: '请检查账户余额',
        403: '请检查模型访问权限',
        404: '请检查 API 地址和模型名称',
        413: '请求内容过长',
        429: '请求过于频繁或额度不足，请稍后重试',
      }
      const status = response.status
      throw new ModelError(
        '接口返回 ' + status + '，' + (codes[status] ?? '请检查模型服务。'),
        status === 429 || status >= 500,
        true,
      )
    }
    const data = await response.json()
    const result = data?.choices?.[0]?.message?.content
    if (typeof result !== 'string' || !result.trim())
      throw new ModelError('接口没有返回有效文本，请检查 Chat Completions 兼容性。')
    return result.trim()
  } catch (e) {
    if (e instanceof ModelError) throw e
    if (signal?.aborted) throw new ModelError('翻译已停止。')
    if (controller.signal.aborted) throw new ModelError('模型响应超时，请重试。', true)
    if (e instanceof SyntaxError) throw new ModelError('接口未返回 JSON，请检查 API 地址。')
    throw new ModelError('无法连接模型，请检查网络、接口地址和网站权限。', true, true)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export function parseJSON(text: string): Record<string, unknown> {
  try {
    const raw = text
      .replace(/^<think>[\s\S]*?<\/think>\s*/i, '')
      .replace(/^\x60{3}(?:json)?\s*/i, '')
      .replace(/\s*\x60{3}$/, '')
    const obj = JSON.parse(raw)
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj
  } catch {
    /* Report only a friendly error, never the provider's raw response. */
  }
  throw new ModelError('模型返回的格式有误，请重试或更换模型。', true)
}
