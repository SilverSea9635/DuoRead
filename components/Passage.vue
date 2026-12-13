<script setup lang="ts">
import { computed } from 'vue'
import type { Block, Inline } from '../core/types'

const props = defineProps<{ block: Block; text: string }>()
type Part = { text: string; mark?: Inline }

const parts = computed(() => {
  const { text, block } = props
  if (!block.marks) return [{ text }] as Part[]
  const tokens: Part[] = []
  const re = /⟦(\d+)⟧/g
  let last = 0,
    match
  while ((match = re.exec(text))) {
    const id = match[1]!
    const mark = block.marks[id]
    if (!mark) continue
    if (match.index > last) tokens.push({ text: text.slice(last, match.index) })
    if (mark.kind === 'code') {
      tokens.push({ text: mark.text, mark })
    } else {
      const end = '⟦/' + id + '⟧'
      const close = text.indexOf(end, re.lastIndex)
      if (close < 0) {
        tokens.push({ text: text.slice(match.index) })
        return tokens
      }
      tokens.push({ text: text.slice(re.lastIndex, close), mark })
      re.lastIndex = close + end.length
    }
    last = re.lastIndex
  }
  if (last < text.length) tokens.push({ text: text.slice(last) })
  return tokens
})
const tag = computed(() => (props.block.kind === 'heading' ? 'h' + (props.block.level || 2) : 'p'))
</script>

<template>
  <component :is="tag" class="passage"
    ><span v-if="block.prefix" class="bullet">{{ block.prefix }}</span
    ><template v-for="(part, i) of parts" :key="i"
      ><a v-if="part.mark?.href" :href="part.mark.href" target="_blank" rel="noreferrer noopener"
        ><code v-if="part.mark.kind === 'code'">{{ part.text }}</code
        ><template v-else>{{ part.text }}</template></a
      ><code v-else-if="part.mark?.kind === 'code'">{{ part.text }}</code
      ><strong v-else-if="part.mark?.kind === 'strong'">{{ part.text }}</strong
      ><em v-else-if="part.mark?.kind === 'em'">{{ part.text }}</em
      ><template v-else>{{ part.text }}</template></template
    ></component
  >
</template>
