/** 工作台的记录、分页结果与操作回执。 */

export type EntryRow = {
  id: number
  status: string
  pending: boolean
  abnormal: boolean
  [field: string]: string | number | boolean
}

export type ModuleMeta = {
  key: string
  name: string
  entity: string
  desc: string
  fields: string[]
  statuses: string[]
  actions: string[]
  actionTargets: Record<string, string>
  hold?: { action: string; source: string; match_field: string; source_status: string; message: string } | null
  batch?: { action: string; source: string; match_field: string; source_status: string; message: string } | null
  metrics: string[]
}

export type PageResult = {
  items: EntryRow[]
  total: number
  page: number
  size: number
}

export type ActionResult = {
  ok: boolean
  message: string
}

export type OverviewResult = {
  cards: { label: string; value: number }[]
  modules: { name: string; created: number; pending: number; abnormal: number }[]
}

/** 一次撤回（单条或批量）的办结回执，从原违规事件可查。 */
export type WithdrawalReceipt = {
  id: string
  at: string
  batch: boolean
  records: { id: number; code: string; resource: string; status: string }[]
  evidence: { code: string; label: string; kind: string; status: string }[]
  policies: { code: string; name: string; lost: string[] }[]
}

/** 一次策略续用的办结回执。 */
export type RenewalReceipt = {
  id: string
  at: string
  policy: string
  policyName: string
  scope: string[]
}

/** 与记录数据分开落盘的演练状态。 */
export type DrillMeta = {
  withdrawals: WithdrawalReceipt[]
  renewals: RenewalReceipt[]
  /** CSP 稿件标识 -> 「待复核」；未登记视为按部署状态生效。 */
  policyScope: Record<string, string>
}
