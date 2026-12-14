import { inject, type InjectionKey } from 'vue'
import type { Config, Job, Mode, Progress, Selection } from '../core/types'
import type { ModelRequest } from '../core/model'

export type Preferences = { dark: boolean; size: number }
export interface Platform {
  settings(): Promise<{ config: Config; mode: Mode }>
  hasPermission(config: Config): Promise<boolean>
  authorize(origin: string): Promise<boolean>
  saveConfig(config: Config, previous: string): Promise<void>
  saveMode(mode: Mode): Promise<void>
  showOptions(): void
  launch(selection: Selection, mode: Mode): Promise<void>
  preferences(): Promise<Partial<Preferences>>
  savePreferences(value: Preferences): Promise<void>
  loadReader(): Promise<{ job?: Job; progress?: Progress }>
  saveProgress(progress: Progress): Promise<void>
  openSource(job: Job): Promise<void>
  request?: ModelRequest
}

export const platformKey: InjectionKey<Platform> = Symbol('Duoread')
export function usePlatform() {
  const value = inject(platformKey)
  if (!value) throw new Error('对页尚未初始化。')
  return value
}
