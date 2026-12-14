import type { ModelRequest } from '../core/model'

// Always use the script manager's isolated transport, even on same-origin pages.
// Do not forward cookies or follow redirects with a bearer token.
export const gmRequest: ModelRequest = (url, { headers, signal, body }) =>
  new Promise((resolve, reject) => {
    const failure = () => reject(new Error('模型请求未完成。'))
    if (signal.aborted) return failure()
    const handle = GM_xmlhttpRequest({
      method: 'POST',
      url,
      headers,
      data: body,
      anonymous: true,
      redirect: 'error',
      timeout: 100_000,
      onload(response) {
        const { status, responseText, finalUrl } = response
        if (!status || (finalUrl && new URL(finalUrl).origin !== new URL(url).origin)) return failure()
        resolve({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(responseText) })
      },
      ontimeout: failure,
      onabort: failure,
      onerror: failure,
    })
    signal.addEventListener(
      'abort',
      () => {
        handle.abort()
        failure()
      },
      { once: true },
    )
  })
