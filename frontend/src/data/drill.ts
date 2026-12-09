import type { DrillMeta, EntryRow } from './types'

// 演练状态：撤回回执、续用回执与策略剩余范围，单独落盘，
// 与各模块记录放在同一个 key 下，避免再引入新的浏览器存储单元。
export const DRILL_KEY = 'script-guard-desk:drill'

export const EVIDENCE_MODULE = 'evidence'

/** 「图片来源」记录：一条依据只指向一个演练页面上的一块图。 */
export const EVIDENCE_SEED: EntryRow[] = [
  {
    id: 1, status: '已确认', pending: false, abnormal: false,
    来源编号: 'EV-E1', 关联策略: 'CSP-7010', 所属演练页: '东门',
    图片来源: 'http://east-route.localhost:5199/img/route.png', 图片用途: '路线图',
    稿件标识: 'EV-E1', 经手编辑: '值班员', 登记日期: '2026-12-01',
    备注: '路线图已核准来源，此前未单独续用',
  },
  {
    id: 2, status: '已确认', pending: false, abnormal: false,
    来源编号: 'EV-E2', 关联策略: 'CSP-7010', 所属演练页: '东门',
    图片来源: 'http://east-temp.localhost:5199/img/temp.png', 图片用途: '临时图',
    稿件标识: 'EV-E2', 经手编辑: '值班员', 登记日期: '2026-12-01',
    备注: '本轮随违规事件作废',
  },
  {
    id: 3, status: '已确认', pending: false, abnormal: false,
    来源编号: 'EV-W1', 关联策略: 'CSP-7020', 所属演练页: '西门',
    图片来源: 'http://west-temp.localhost:5199/img/temp.png', 图片用途: '临时图',
    稿件标识: 'EV-W1', 经手编辑: '值班员', 登记日期: '2026-12-02',
    备注: '本轮随违规事件作废',
  },
  {
    id: 4, status: '已确认', pending: false, abnormal: false,
    来源编号: 'EV-N1', 关联策略: 'CSP-7030', 所属演练页: '北门',
    图片来源: 'http://north-temp.localhost:5199/img/temp.png', 图片用途: '临时图',
    稿件标识: 'EV-N1', 经手编辑: '值班员', 登记日期: '2026-12-03',
    备注: '未选中，保持有效',
  },
]

export const DRILL_SEED: DrillMeta = {
  withdrawals: [],
  renewals: [],
  policyScope: {},
}

export function emptyDrill(): DrillMeta {
  return JSON.parse(JSON.stringify(DRILL_SEED)) as DrillMeta
}

/**
 * 演练样例：东门、西门各一条本轮违规事件，北门一条未选中。
 * 「来源编号」指向同一条依据记录，但同一策略下可能有多条核对记录共用一块图。
 */
export const DRILL_VIOLATIONS: EntryRow[] = [
  {
    id: 8101, status: '已确认', pending: false, abnormal: false,
    受侵资源: 'http://east-temp.localhost:5199/img/temp.png', 违规类型: 'csp', 发生时刻: '2026-12-04 09:12',
    稿件标识: 'VIOL-7101', 经手编辑: '值班员', 登记日期: '2026-12-04',
    备注: '东门临时图依据作废，核对记录随事件撤回',
    事件编号: 'EVT-EAST-TEMP', 关联策略: 'CSP-7010', 关联来源: 'EV-E2', 本轮作废: true,
  },
  {
    id: 8102, status: '已确认', pending: false, abnormal: false,
    受侵资源: 'http://west-temp.localhost:5199/img/temp.png', 违规类型: 'csp', 发生时刻: '2026-12-04 10:40',
    稿件标识: 'VIOL-7201', 经手编辑: '值班员', 登记日期: '2026-12-04',
    备注: '西门临时图依据作废，核对记录随事件撤回',
    事件编号: 'EVT-WEST-TEMP', 关联策略: 'CSP-7020', 关联来源: 'EV-W1', 本轮作废: true,
  },
  {
    id: 8103, status: '已确认', pending: false, abnormal: false,
    受侵资源: 'http://north-temp.localhost:5199/img/temp.png', 违规类型: 'csp', 发生时刻: '2026-12-04 11:05',
    稿件标识: 'VIOL-7301', 经手编辑: '值班员', 登记日期: '2026-12-04',
    备注: '北门未选中，本轮不撤回',
    事件编号: 'EVT-NORTH-TEMP', 关联策略: 'CSP-7030', 关联来源: 'EV-N1', 本轮作废: false,
  },
]

/** 与事件配套的核对记录（违规事件里「本轮作废」的那些多条记录）。 */
export const DRILL_CHECKS: EntryRow[] = [
  {
    id: 8201, status: '已确认', pending: false, abnormal: false,
    受侵资源: 'http://east-temp.localhost:5199/img/temp.png', 违规类型: 'csp', 发生时刻: '2026-12-04 09:14',
    稿件标识: 'VIOL-7101', 经手编辑: '值班员', 登记日期: '2026-12-04',
    备注: '东门临时图核对记录 1',
    事件编号: 'EVT-EAST-TEMP', 关联策略: 'CSP-7010', 关联来源: 'EV-E2', 本轮作废: true,
  },
  {
    id: 8202, status: '已确认', pending: false, abnormal: false,
    受侵资源: 'http://east-temp.localhost:5199/img/temp.png', 违规类型: 'csp', 发生时刻: '2026-12-04 09:31',
    稿件标识: 'VIOL-7102', 经手编辑: '值班员', 登记日期: '2026-12-04',
    备注: '东门临时图核对记录 2',
    事件编号: 'EVT-EAST-TEMP', 关联策略: 'CSP-7010', 关联来源: 'EV-E2', 本轮作废: true,
  },
  {
    id: 8203, status: '已确认', pending: false, abnormal: false,
    受侵资源: 'http://west-temp.localhost:5199/img/temp.png', 违规类型: 'csp', 发生时刻: '2026-12-04 10:44',
    稿件标识: 'VIOL-7201', 经手编辑: '值班员', 登记日期: '2026-12-04',
    备注: '西门临时图核对记录',
    事件编号: 'EVT-WEST-TEMP', 关联策略: 'CSP-7020', 关联来源: 'EV-W1', 本轮作废: true,
  },
  {
    id: 8204, status: '已确认', pending: false, abnormal: false,
    受侵资源: 'http://north-temp.localhost:5199/img/temp.png', 违规类型: 'csp', 发生时刻: '2026-12-04 11:08',
    稿件标识: 'VIOL-7301', 经手编辑: '值班员', 登记日期: '2026-12-04',
    备注: '北门核对记录，未选中',
    事件编号: 'EVT-NORTH-TEMP', 关联策略: 'CSP-7030', 关联来源: 'EV-N1', 本轮作废: false,
  },
]

/** 演练用 CSP 策略：东门、西门、北门各有部署记录。 */
export const DRILL_CSP: EntryRow[] = [
  {
    id: 9, status: '已确认', pending: false, abnormal: false,
    策略名称: '东门演练页策略',
    允许来源: "img-src 'self' http://east-route.localhost:5199 http://east-temp.localhost:5199",
    报告端点: 'http://127.0.0.1:5199/report/east', 稿件标识: 'CSP-7010',
    经手编辑: '值班员', 登记日期: '2026-12-01', 备注: '东门路线图与临时图共用',
    部署记录: 'DEP-7010', 演练页: 'east',
  },
  {
    id: 10, status: '已确认', pending: false, abnormal: false,
    策略名称: '西门演练页策略', 允许来源: "img-src 'self' http://west-temp.localhost:5199",
    报告端点: 'http://127.0.0.1:5199/report/wing', 稿件标识: 'CSP-7020',
    经手编辑: '值班员', 登记日期: '2026-12-02', 备注: '西门临时图',
    部署记录: 'DEP-7020', 演练页: 'west',
  },
  {
    id: 11, status: '已确认', pending: false, abnormal: false,
    策略名称: '北门演练页策略', 允许来源: "img-src 'self' http://north-temp.localhost:5199",
    报告端点: 'http://127.0.0.1:5199/report/wing', 稿件标识: 'CSP-7030',
    经手编辑: '值班员', 登记日期: '2026-12-03', 备注: '北门未选中',
    部署记录: 'DEP-7030', 演练页: 'north',
  },
]

/** 本机演练页的图源宿主（与 CORS 无关：只靠 CSP 决定放行与否）。 */
export const DOOR_PAGES: { key: string; label: string }[] = [
  { key: 'east', label: '东门' },
  { key: 'west', label: '西门' },
  { key: 'north', label: '北门' },
]

/** 每张图在演练页上的固定编号，与图片来源记录里的「所属演练页」「图片用途」对应。 */
export const DOOR_IMAGES = [
  { id: 'base', label: '基本图', kind: '同源基本图', attr: 'src' },
  { id: 'route', label: '路线图', kind: '路线图', attr: 'src' },
  { id: 'temp', label: '临时图', kind: '临时图', attr: 'src' },
] as const
