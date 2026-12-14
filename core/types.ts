export type Mode = 'fast' | 'pro'
export type Selection = 'all' | 'range'
export type Config = { base: string; key: string; model: string }
export type Inline = { kind: 'code' | 'link' | 'strong' | 'em'; text: string; href?: string }
export interface Block {
  id: string
  kind: 'heading' | 'paragraph' | 'item' | 'quote' | 'code' | 'caption' | 'row'
  level?: number
  prefix?: string
  text: string
  // Local map only. The API never receives a link destination.
  marks?: Record<string, Inline>
}
export type Article = {
  title: string
  url: string
  headings: string[]
  blocks: Block[]
}
export type Job = { mode: Mode; article: Article; sourceTab?: number }
export type Guide = { domain: string; summary: string; terms: [string, string][] }
export type TaskItem = { id: string; text: string }
export type Batch = { items: TaskItem[]; section: string; context: string }
export type Progress = { guide?: Guide; done: Record<string, string> }
export type Launch = { kind: 'launch'; tab: number; selection: Selection; mode: Mode }
export type Extract = { kind: 'extract'; selection: Selection; nonce: string }
export type Submit = { kind: 'submit'; nonce: string; article: Article }
export type Reply = { error?: string; ok?: boolean }
