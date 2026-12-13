import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
const svg = await readFile('public/mark.svg')
await mkdir('public/icon', { recursive: true })
for (const value of [16, 32, 48, 96, 128]) {
  const renderer = new Resvg(svg, { fitTo: { mode: 'width', value } })
  await writeFile('public/icon/' + value + '.png', renderer.render().asPng())
}
