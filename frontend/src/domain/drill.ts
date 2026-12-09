import type { ActionResult, EntryRow, RenewalReceipt, WithdrawalReceipt } from '@/data/types'
import { drillMeta, listRows, saveDrill, saveRows } from '@/data/local-store'

// 演练动作：批量撤回核对记录、按原策略续用、以及演练页实际生效的范围。
// 一条依据（图片来源记录）对应一块图：策略号 + 演练页 + 图片用途 + 图源地址。
// 撤回时，同一块图上所有未撤回的依据一并作废，该块图随即从实际 CSP 中移除。

const EVIDENCE = 'evidence'
const CSP = 'csp'
const VIOLATION = 'violation'

const DRILL_COOKIE = 'sg_drill_scope'
const DRILL_PORT = 5199

const DOOR_BY_POLICY: Record<string, string> = { 'CSP-7010': 'east', 'CSP-7020': 'west', 'CSP-7030': 'north' }

/** 图源地址映射到演练页上的实际 <img>，只用于核对，不改变图片来源本身。 */
const IMAGE_ANCHORS: Record<string, { origin: string; anchor: string }> = {
  'http://east-route.localhost:5199/img/route.png': { origin: `http://east-route.localhost:5199`, anchor: 'route' },
  'http://east-temp.localhost:5199/img/temp.png': { origin: `http://east-temp.localhost:5199`, anchor: 'temp' },
  'http://west-temp.localhost:5199/img/temp.png': { origin: `http://west-temp.localhost:5199`, anchor: 'temp' },
  'http://north-temp.localhost:5199/img/temp.png': { origin: `http://north-temp.localhost:5199`, anchor: 'temp' },
}

export function doorForPolicy(code: string): string | null {
  return DOOR_BY_POLICY[code] ?? null
}

function stamp(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

let receiptSeq = 0
function receiptId(prefix: string): string {
  receiptSeq += 1
  return `${prefix}-${Date.now().toString(36)}-${String(receiptSeq).padStart(2, '0')}`
}

function isConfirmed(row: EntryRow): boolean {
  return row.status === '已确认'
}

/** 一块图 = 来源记录上的 策略 + 页面 + 用途，避免同图多条依据互相漏算。 */
function imageKey(row: EntryRow): string {
  const code = String(row['关联策略'] || '').trim()
  const page = String(row['所属演练页'] || '').trim()
  const use = String(row['图片用途'] || '').trim()
  if (!code || !page || !use) return ''
  return `${code}|${page}|${use}`
}

export function figureOf(row: EntryRow): { origin: string; anchor: string } | null {
  return IMAGE_ANCHORS[String(row['图片来源'] || '')] ?? null
}

/** 某块图是否还有效依据。 */
export function imageAllowed(rows: EntryRow[], source: EntryRow): boolean {
  const key = imageKey(source)
  if (!key) return false
  return rows.some(row => imageKey(row) === key && isConfirmed(row))
}

/** 某策略当前剩余的有效依据与已失去的图块。 */
export function effectiveScope(code: string) {
  const rows = listRows(EVIDENCE).filter(row => String(row['关联策略'] || '') === code)
  const entries = rows.filter(isConfirmed)
  const lostRows = rows.filter(row => row.status === '已撤回')
  const seen = new Set<string>()
  const scope: string[] = []
  const lost: string[] = []
  for (const row of entries) {
    const key = imageKey(row)
    const label = `${row['所属演练页']}·${row['图片用途']}`
    if (key && !seen.has(key)) {
      seen.add(key)
      scope.push(label)
    }
  }
  for (const row of lostRows) {
    const key = imageKey(row)
    if (key && !seen.has(key)) {
      seen.add(key)
      lost.push(`${row['所属演练页']}·${row['图片用途']}`)
    }
  }
  return { entries, scope, lost, lostRows, pendingReview: drillMeta().policyScope[code] === '待复核' }
}

export function policyRecord(code: string): EntryRow | undefined {
  return listRows(CSP).find(row => String(row['稿件标识'] || '') === code)
}

export function policyDetail(code: string) {
  const row = policyRecord(code)
  const scope = effectiveScope(code)
  const receipts = drillMeta().withdrawals.filter(item => item.policies.some(p => p.code === code))
  const renewals = drillMeta().renewals.filter(item => item.policy === code)
  return { row, ...scope, receipts, renewals, door: doorForPolicy(code) }
}

/** 一条核对记录是否还能批量撤回：已确认、本轮作废、而且它对应的那块图仍有效。 */
export function canWithdrawRecord(row: EntryRow): boolean {
  if (row.status !== '已确认') return false
  if (!(row['本轮作废'] === true || row['本轮作废'] === 'true')) return false
  const code = String(row['关联来源'] || '').trim()
  if (!code) return false
  const evidence = listRows(EVIDENCE).filter(ev => String(ev['来源编号'] || '') === code)
  if (!evidence.some(isConfirmed)) return false
  return evidence.some(ev => imageAllowed(listRows(EVIDENCE), ev))
}

/** 撤回一条或多条核对记录；同一块图的依据一起作废，策略范围、回执一起落盘。 */
export function withdrawChecks(ids: number[], options: { batch?: boolean } = {}): ActionResult {
  const unique = [...new Set(ids.map(Number).filter(n => Number.isFinite(n) && n > 0))]
  if (!unique.length) return { ok: false, message: '请先勾选要撤回的核对记录编号' }

  const rows = listRows(VIOLATION)
  const chosen = unique.map(id => rows.find(row => Number(row.id) === id))
  const missing = chosen.findIndex(row => !row)
  if (missing >= 0) return { ok: false, message: `没有找到编号为 ${unique[missing]} 的违规事件` }
  const targets = chosen as EntryRow[]

  const badStatus = targets.find(row => row.status !== '已确认')
  if (badStatus) return { ok: false, message: `编号 ${badStatus.id} 不在已确认状态，不能撤回` }

  // 批量撤回只收本轮作废的核对记录；未选中的北门记录不在范围内。
  // 逐笔「撤回记录」保留原有能力，普通样例记录也能单独撤回。
  const isBatch = Boolean(options.batch) || unique.length > 1
  if (isBatch) {
    const foreign = targets.filter(row => !(row['本轮作废'] === true || row['本轮作废'] === 'true'))
    if (foreign.length) {
      return { ok: false, message: `编号 ${foreign.map(row => row.id).join('、')} 不是本轮作废的核对记录，不能批量撤回` }
    }
  }

  const evidenceRows = listRows(EVIDENCE)

  // 取出所选记录对应的图块，把该图块下所有仍有效的依据一并作废。
  const keys = new Set<string>()
  for (const row of targets) {
    // 只有参与本轮的核对记录才随同作废依据；普通逐笔撤回不改动图片来源。
    if (!(row['本轮作废'] === true || row['本轮作废'] === 'true')) continue
    const code = String(row['关联来源'] || '').trim()
    const ev = evidenceRows.find(item => String(item['来源编号'] || '') === code && isConfirmed(item))
    if (!ev) continue
    keys.add(imageKey(ev))
  }
  const withdrawnEvidence = evidenceRows.filter(ev => isConfirmed(ev) && keys.has(imageKey(ev)))

  saveRows(VIOLATION, rows.map(row => unique.includes(Number(row.id))
    ? { ...row, status: '已撤回', pending: false, abnormal: true }
    : row))
  // 逐笔撤回普通记录不动图片来源；只有带依据的记录才会写回来源状态。
  if (withdrawnEvidence.length) {
    saveRows(EVIDENCE, evidenceRows.map(row => withdrawnEvidence.includes(row)
      ? { ...row, status: '已撤回', pending: false, abnormal: true }
      : row))
  }

  const policies = [...new Set(withdrawnEvidence.map(row => String(row['关联策略'] || '').trim()).filter(Boolean))]
  const receipt: WithdrawalReceipt = {
    id: receiptId('WD'),
    at: stamp(),
    batch: isBatch,
    records: targets.map(row => ({
      id: Number(row.id),
      code: String(row['稿件标识'] || ''),
      resource: String(row['受侵资源'] || ''),
      status: '已撤回',
    })),
    evidence: withdrawnEvidence.map(ev => ({
      code: String(ev['来源编号'] || ''),
      label: `${ev['所属演练页']}·${ev['图片用途']}`,
      kind: String(ev['图片用途'] || ''),
      status: '已撤回',
    })),
    policies: policies.map(code => ({
      code,
      name: String(policyRecord(code)?.['策略名称'] || code),
      lost: [...new Set(withdrawnEvidence
        .filter(ev => String(ev['关联策略'] || '') === code)
        .map(ev => `${ev['所属演练页']}·${ev['图片用途']}`))],
    })),
  }
  const meta = drillMeta()
  meta.withdrawals.push(receipt)
  for (const code of policies) meta.policyScope[code] = '待复核'
  saveDrill(meta)
  syncDrillScope()
  return {
    ok: true,
    message: withdrawnEvidence.length
      ? `已撤回 ${targets.length} 条核对记录，${withdrawnEvidence.length} 条图片来源依据随同作废（回执 ${receipt.id}）`
      : `已撤回 ${targets.length} 条核对记录（回执 ${receipt.id}）`,
  }
}

/** 单条「撤回记录」也走同一套随同作废规则。 */
export function withdrawSingleRecord(id: number): ActionResult {
  return withdrawChecks([id])
}

/** 从原策略续用：不吃新证据、不重新选图，只用该策略剩余的有效依据。 */
export function renewPolicy(code: string): ActionResult {
  const row = policyRecord(code)
  if (!row) return { ok: false, message: `没有找到稿件标识为 ${code} 的CSP策略` }
  if (row.status !== '已确认') return { ok: false, message: `策略 ${code} 当前状态「${row.status}」，不能续用` }
  const { scope } = effectiveScope(code)
  if (!scope.length) {
    return { ok: false, message: `策略 ${code} 没有剩余的有效图片来源依据，不能续用附图；请先为本策略独立核准新依据` }
  }
  const meta = drillMeta()
  meta.policyScope[code] = '续用'
  const receipt: RenewalReceipt = {
    id: receiptId('RN'),
    at: stamp(),
    policy: code,
    policyName: String(row['策略名称'] || code),
    scope: [...scope],
  }
  meta.renewals.push(receipt)
  saveDrill(meta)
  syncDrillScope()
  return {
    ok: true,
    message: `策略 ${code} 已按剩余范围续用：${receipt.scope.join('、')}；原部署记录 ${row['部署记录'] ?? ''} 保留`,
  }
}

/** 为某个策略独立核准新依据：只补该策略失去的图块，不借用其它策略的记录。 */
export function approveFreshEvidence(code: string): ActionResult {
  const row = policyRecord(code)
  if (!row) return { ok: false, message: `没有找到稿件标识为 ${code} 的CSP策略` }
  const { lostRows } = effectiveScope(code)
  if (!lostRows.length) return { ok: false, message: `策略 ${code} 没有待补的图片来源` }
  const evidenceRows = listRows(EVIDENCE)
  const pending = lostRows.filter(lost => !evidenceRows.some(ev => imageKey(ev) === imageKey(lost) && isConfirmed(ev)))
  if (!pending.length) return { ok: false, message: `策略 ${code} 的对应来源已有有效依据，无需重复核准` }

  const created: EntryRow[] = []
  let nextId = Math.max(0, ...evidenceRows.map(item => Number(item.id) || 0)) + 1
  for (const lost of pending) {
    const base = String(lost['来源编号'] || 'EV-X')
    let n = 2
    while (evidenceRows.some(ev => String(ev['来源编号'] || '') === `${base}-R${n}`)) n += 1
    created.push({
      id: nextId,
      status: '已确认',
      pending: false,
      abnormal: false,
      来源编号: `${base}-R${n}`,
      关联策略: code,
      所属演练页: String(lost['所属演练页'] || ''),
      图片来源: String(lost['图片来源'] || ''),
      图片用途: String(lost['图片用途'] || ''),
      稿件标识: `${base}-R${n}`,
      经手编辑: '值班员',
      登记日期: stamp().slice(0, 10),
      备注: `为策略 ${code} 独立核准的新依据`,
    })
    nextId += 1
  }
  saveRows(EVIDENCE, [...evidenceRows, ...created])
  return { ok: true, message: `已为策略 ${code} 核准 ${created.length} 条新依据：${created.map(ev => `${ev['所属演练页']}·${ev['图片用途']}`).join('、')}` }
}

/** 把当前策略范围写进同源 cookie，演练页据此下发实际 CSP。 */
export function syncDrillScope(): void {
  if (typeof document === 'undefined') return
  const meta = drillMeta()
  const doors: Record<string, { scope: string[]; review: boolean; renewed: string | null }> = {}
  for (const [code, door] of Object.entries(DOOR_BY_POLICY)) {
    const detail = effectiveScope(code)
    const renewals = meta.renewals.filter(item => item.policy === code)
    const last = renewals[renewals.length - 1]
    const origins: string[] = []
    for (const ev of detail.entries) {
      const figure = figureOf(ev)
      if (figure && !origins.includes(figure.origin)) origins.push(figure.origin)
    }
    // 待复核期间一律退回基本防护，续用后才按剩余范围放行。
    doors[door] = {
      scope: detail.pendingReview ? [] : origins,
      review: detail.pendingReview,
      renewed: last && !detail.pendingReview ? last.scope.join('、') : null,
    }
  }
  const value = JSON.stringify({ doors })
  document.cookie = `${DRILL_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=86400; SameSite=Lax`
}

/** 演练页自动打开前先同步一次，保证实际页面的 CSP 与工作台显示一致。 */
export function drillPageUrl(code: string): string | null {
  const door = doorForPolicy(code)
  if (!door) return null
  syncDrillScope()
  return `/drill/${door}`
}

export function withdrawalReceipts(): WithdrawalReceipt[] {
  return drillMeta().withdrawals
}

export function receiptsForRecord(id: number): WithdrawalReceipt[] {
  return drillMeta().withdrawals.filter(item => item.records.some(rec => rec.id === Number(id)))
}
