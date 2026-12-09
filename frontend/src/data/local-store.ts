import { DRILL_CHECKS, DRILL_CSP, DRILL_VIOLATIONS, EVIDENCE_SEED } from './drill'
import { SEED_ROWS } from './seed'
import type { DrillMeta, EntryRow } from './types'

// 本地持久化：数据放在 localStorage 里，刷新、关掉再打开都还在。
const STORAGE_KEY = 'script-guard-desk:entries'
export const DRILL_STORAGE_KEY = 'script-guard-desk:drill'
const SEED_ALL: Record<string, EntryRow[]> = {
  ...SEED_ROWS,
  evidence: EVIDENCE_SEED,
  violation: [...SEED_ROWS.violation, ...DRILL_VIOLATIONS, ...DRILL_CHECKS],
  csp: [...SEED_ROWS.csp, ...DRILL_CSP],
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function readStorage(): Record<string, EntryRow[]> {
  const fallback = clone(SEED_ALL)
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback
  }
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, EntryRow[]>
    return { ...fallback, ...parsed }
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

let cache: Record<string, EntryRow[]> | null = null

export function allRows(): Record<string, EntryRow[]> {
  if (cache === null) {
    cache = readStorage()
  }
  return cache
}

export function listRows(key: string): EntryRow[] {
  return allRows()[key] ?? []
}

export function saveRows(key: string, rows: EntryRow[]): void {
  const next = { ...allRows(), [key]: rows }
  cache = next
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }
}

export function resetRows(key: string): EntryRow[] {
  const rows = clone(SEED_ALL[key] ?? [])
  saveRows(key, rows)
  return rows
}

export function storageKey(): string {
  return STORAGE_KEY
}

// ---- 演练状态（撤回回执 / 续用回执 / 策略剩余范围） ----

let drillCache: DrillMeta | null = null

function blankDrill(): DrillMeta {
  return { withdrawals: [], renewals: [], policyScope: {} }
}

export function drillMeta(): DrillMeta {
  if (drillCache !== null) return drillCache
  if (typeof window === 'undefined' || !window.localStorage) {
    drillCache = blankDrill()
    return drillCache
  }
  const raw = window.localStorage.getItem(DRILL_STORAGE_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<DrillMeta>
      drillCache = {
        withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
        renewals: Array.isArray(parsed.renewals) ? parsed.renewals : [],
        policyScope: parsed.policyScope && typeof parsed.policyScope === 'object' ? parsed.policyScope : {},
      }
      return drillCache
    } catch {
      drillCache = blankDrill()
      return drillCache
    }
  }
  drillCache = blankDrill()
  return drillCache
}

export function saveDrill(meta: DrillMeta): void {
  drillCache = clone(meta)
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(DRILL_STORAGE_KEY, JSON.stringify(drillCache))
  }
}

export function resetDrill(): DrillMeta {
  drillCache = blankDrill()
  saveDrill(drillCache)
  return drillCache
}

