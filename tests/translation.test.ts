import test from 'node:test'
import assert from 'node:assert/strict'
import { endpoint } from '../core/settings'
import { parseJSON } from '../core/model'
import {
  validMarkers,
  schedule,
  sample,
  runBatches,
  readTranslations,
  needsTranslation,
} from '../core/translate'
import type { Article, Config } from '../core/types'

const config: Config = { base: 'https://example.invalid/v1/', model: 'test', key: 'fake' }
const article = (n: number): Article => ({
  url: 'https://example.invalid/path?q=secret',
  title: 'Notes',
  headings: ['Notes'],
  blocks: Array.from({ length: n }, (_, i) => ({
    id: 'b' + i,
    kind: 'paragraph',
    text: 'Part ' + i + '. ' + 'Good morning. '.repeat(22),
  })),
})

test('remote endpoints are HTTPS and never accept credentials in URLs', () => {
  assert.deepEqual(endpoint(config), {
    url: 'https://example.invalid/v1/chat/completions',
    origin: 'https://example.invalid/*',
  })
  assert.equal(
    endpoint({ ...config, base: 'https://example.invalid/v1/chat/completions/' }).url,
    endpoint(config).url,
  )
  for (const base of [
    'http://remote.invalid/v1',
    'file:///tmp/a',
    'https://x:y@example.org',
    'https://example.org/v1?key=aaa',
    'https://a.invalid#key',
  ]) {
    assert.throws(() => endpoint({ ...config, base }))
  }
  assert.throws(() => endpoint({ ...config, key: '' }))
  assert.throws(() => endpoint({ ...config, model: '' }))
})
test('a loopback provider can omit a key, even on a custom port', () => {
  const info = endpoint({ ...config, base: 'http://127.0.0.1:11434/v1/', key: '' })
  assert.equal(info.origin, 'http://127.0.0.1/*')
  assert.equal(info.url, 'http://127.0.0.1:11434/v1/chat/completions')
})
test('short documents fit in one request and long documents start with a small batch', () => {
  assert.equal(schedule(article(8)).length, 1)
  const doc = article(140)
  const batches = schedule(doc, { b8: '已译' })
  assert.equal(batches[0]!.items.length, 3)
  assert.deepEqual(
    batches.flatMap((b) => b.items.map((i) => i.id)),
    doc.blocks.map((b) => b.id).filter((id) => id !== 'b8'),
  )
  assert.ok(batches.every((b) => b.items.reduce((len, t) => len + t.text.length, 0) <= 4600))
  assert.ok(batches[1]!.context)
  const context = sample(doc)
  assert.ok(context.length < 12100 && context.includes('Part 139') && context.includes('Part 0.'))
})
test('source code and code-only blocks stay local', () => {
  const doc = article(1)
  doc.blocks.push({ id: 'b1', kind: 'code', text: 'secret()' })
  doc.blocks.push({
    id: 'b2',
    kind: 'paragraph',
    text: '⟦1⟧',
    marks: { 1: { kind: 'code', text: 'secret()' } },
  })
  assert.equal(doc.blocks.filter(needsTranslation).length, 1)
  assert.doesNotMatch(JSON.stringify(schedule(doc)) + sample(doc), /secret/)
})
test('valid inline marks may move together, broken and duplicate marks are rejected', () => {
  const source = 'Use ⟦1⟧ and ⟦2⟧this link⟦/2⟧'
  assert.ok(validMarkers(source, '请参阅⟦2⟧链接⟦/2⟧，并使用 ⟦1⟧'))
  for (const target of ['⟦2⟧链接⟦/2⟧', '⟦/2⟧链接⟦2⟧⟦1⟧', '⟦2⟧链接⟦/2⟧⟦1⟧⟦1⟧', '⟦2⟧链接⟦/2⟧⟦3⟧']) {
    assert.equal(validMarkers(source, target), false)
  }
})
test('response keys are matched to requested ids, irrespective of order', () => {
  const items = article(3).blocks
  const raw = JSON.stringify({
    translations: [
      { id: 'b1', text: '乙' },
      { id: 'b0', text: '甲' },
      { id: 'b2', text: '丙' },
      { id: 'b2', text: '重复' },
      { id: 'unexpected', text: '额外' },
    ],
  })
  assert.deepEqual(readTranslations(raw, items), { b0: '甲', b1: '乙' })
  assert.throws(() => parseJSON('not json'))
  assert.deepEqual(parseJSON('<think>test</think>\n\x60\x60\x60json\n{"x":3}\n\x60\x60\x60'), { x: 3 })
})
test('no more than three requests in flight, with identical terminology and hostname only', async (t) => {
  let current = 0,
    max = 0
  const seen: string[] = []
  const requests: string[] = []
  const guide = { domain: '科技', summary: '测试', terms: [] }
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    max = Math.max(max, ++current)
    await new Promise((resolve) => setTimeout(resolve, 4))
    current--
    const body = JSON.parse(String(init.body))
    requests.push(body.messages[1].content)
    const data = JSON.parse(body.messages[1].content)
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              translations: data.items.map((row: { id: string }) => ({
                id: row.id,
                text: '段落' + row.id,
              })),
            }),
          },
        },
      ],
    })
  })
  const doc = article(96)
  await runBatches(config, doc, schedule(doc), guide, new AbortController().signal, {
    success(result) {
      seen.push(...Object.keys(result))
    },
    failure(_items, error) {
      assert.fail(error)
    },
  })
  assert.equal(max, 3)
  assert.equal(new Set(seen).size, 96)
  for (const raw of requests) {
    assert.deepEqual(JSON.parse(raw).guide, guide)
    assert.doesNotMatch(raw, /secret/)
  }
})
