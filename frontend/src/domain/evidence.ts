import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

// 图片来源：一条依据只对应一个演练页面上的一块图。
// 关联策略用 CSP 的稿件标识（CSP-XXXX），所属演练页与图片用途必须同时命中才算数。
export const MODULE = 'evidence'
export const ENTITY = '图片来源'
export const NAME = '图片来源'
export const OPERATION_TERM = "登记来源"
export const FIELDS = ["来源编号", "关联策略", "所属演练页", "图片来源", "图片用途", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["来源编号", "关联策略", "所属演练页", "图片来源", "图片用途"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"登记来源": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

export const DOOR_LABELS = ['东门', '西门', '北门']
export const IMAGE_USES = ['路线图', '临时图', '同源基本图', '附图']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const policy = (values['关联策略'] || '').trim()
  if (policy && !/^CSP-\d{4}$/.test(policy)) warnings.push('关联策略应为CSP-XXXX')
  const page = (values['所属演练页'] || '').trim()
  if (page && !DOOR_LABELS.includes(page)) warnings.push(`所属演练页应为${DOOR_LABELS.join('、')}`)
  const use = (values['图片用途'] || '').trim()
  if (use && !IMAGE_USES.includes(use)) warnings.push(`图片用途应为${IMAGE_USES.join('、')}`)
  const src = (values['图片来源'] || '').trim()
  if (src && !/^(http|https):\/\/\S+\//.test(src)) warnings.push('图片来源应为完整URL')
  const rows = listRows(MODULE)
  const code = (values['来源编号'] || '').trim()
  if (code && rows.some(row => row['来源编号'] === code)) warnings.push(`来源编号 ${code} 已被使用`)
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const policy = (values['关联策略'] || '').trim()
  if (policy) {
    const csps = listRows('csp')
    if (csps.length && !csps.some(row => row['稿件标识'] === policy)) {
      issues.push(`关联策略 ${policy} 在CSP策略中不存在`)
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const byPage: Record<string, number> = {}
  const byUse: Record<string, number> = {}
  for (const row of rows) {
    const page = String(row['所属演练页'] || '未知')
    const use = String(row['图片用途'] || '未知')
    byPage[page] = (byPage[page] || 0) + 1
    byUse[use] = (byUse[use] || 0) + 1
  }
  return {
    confirmedEvidence: rows.filter(row => row.status === '已确认').length,
    withdrawnEvidence: rows.filter(row => row.status === '已撤回').length,
    byPage,
    byUse,
  }
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE, entity: ENTITY, artifact: `${ENTITY}聚合快照`,
    count: rows.length, abnormal: rows.filter(r => r.abnormal).length,
    byStatus: Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length])),
    aggregations: aggregations(rows),
  }
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function detectAnomalies(rows: EntryRow[]): { rowId: number; message: string }[] {
  const anomalies: { rowId: number; message: string }[] = []
  for (const row of rows) {
    if (String(row['图片用途'] || '') === '同源基本图') {
      anomalies.push({ rowId: Number(row.id), message: `同源基本图不需要外部来源依据：${row['来源编号']}` })
    }
  }
  return anomalies
}
