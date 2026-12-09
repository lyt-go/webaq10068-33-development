<template>
  <section class="page" :data-module="meta.key">
    <header class="page-head">
      <div>
        <h2>{{ meta.name }}</h2>
        <p class="page-desc">{{ meta.desc }}</p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-testid="open-create" type="button" @click="openCreate">
          登记{{ meta.entity }}
        </button>
        <button class="btn" data-testid="export" type="button" @click="exportRows">
          导出{{ meta.name }}清单
        </button>
      </div>
    </header>

    <div class="stat-row">
      <article v-for="item in stats" :key="item.label" class="stat-card">
        <span class="stat-label">{{ item.label }}</span>
        <strong class="stat-value">{{ item.value }}</strong>
      </article>
    </div>

    <p class="status-legend">
      <span v-for="item in statusSummary" :key="item.status" class="legend-item">
        {{ item.status }}：{{ item.count }}
      </span>
    </p>

    <form class="filter-bar" @submit.prevent="reload">
      <label v-for="field in filterFields" :key="field" class="filter-item">
        <span>{{ field }}</span>
        <input v-model="filters[field]" :data-testid="`filter-${field}`" :placeholder="`按${field}检索`" />
      </label>
      <button class="btn" data-testid="query" type="submit">查询</button>
      <button class="btn ghost" data-testid="reset" type="button" @click="resetFilters">重置条件</button>
    </form>

    <div v-if="meta.batch" class="batch-bar" data-testid="batch-bar">
      <span class="batch-head">按所选编号批量撤回核对记录</span>
      <span class="batch-count">已选 {{ selectedIds.length }} 条</span>
      <input
        v-model="manualIds"
        class="batch-input"
        data-testid="batch-ids"
        placeholder="或直接输入编号，用逗号分隔"
      />
      <button class="btn primary" data-testid="batch-withdraw" type="button" :disabled="!effectiveIds.length || working" @click="submitBatchWithdraw">
        {{ working ? '撤回中…' : `批量撤回（${effectiveIds.length}）` }}
      </button>
    </div>

    <div class="table-scroll"><table class="data-table">
      <thead>
        <tr>
          <th v-if="meta.batch" class="select-cell">
            <input type="checkbox" data-testid="select-all" :checked="allSelectableSelected" @change="toggleAll" />
          </th>
          <th v-for="column in meta.fields" :key="column">{{ column }}</th>
          <th>当前状态</th>
          <th>可执行动作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="String(row.id)" :data-testid="`row-${row.id}`" :data-status="String(row.status)">
          <td v-if="meta.batch" class="select-cell">
            <input
              v-if="selectable(row)"
              type="checkbox"
              :data-testid="`select-${row.id}`"
              :checked="selectedIds.includes(Number(row.id))"
              @change="toggleRow(Number(row.id))"
            />
            <span v-else class="select-locked" title="不在本轮可撤回范围">—</span>
          </td>
          <td v-for="column in meta.fields" :key="column">{{ row[column] ?? '—' }}</td>
          <td>{{ row.status }}</td>
          <td class="row-actions">
            <button
              v-for="action in meta.actions"
              :key="action"
              class="link"
              type="button"
              :data-testid="`action-${row.id}-${action}`"
              @click="runAction(action, row)"
            >
              {{ action }}
            </button>
            <button
              v-if="meta.batch && receiptsForRecord(Number(row.id)).length"
              class="link"
              type="button"
              :data-testid="`receipts-${row.id}`"
              @click="openReceipts(Number(row.id))"
            >
              撤回结果（{{ receiptsForRecord(Number(row.id)).length }}）
            </button>
          </td>
        </tr>
        <tr v-if="!rows.length">
          <td :colspan="meta.fields.length + (meta.batch ? 3 : 2)" class="empty-state">
            暂无{{ meta.name }}数据，可先登记{{ meta.entity }}
          </td>
        </tr>
      </tbody>
    </table></div>

    <section v-if="meta.batch && receiptPanel.length" class="receipt-panel" data-testid="withdraw-receipts">
      <h3>原始事件撤回结果</h3>
      <article v-for="receipt in receiptPanel" :key="receipt.id" class="receipt-card" :data-testid="`receipt-${receipt.id}`">
        <header>
          <strong>{{ receipt.batch ? '批量撤回' : '逐笔撤回' }}</strong>
          <span>{{ receipt.at }}</span>
          <span class="mono">{{ receipt.id }}</span>
        </header>
        <p>核对记录：{{ receipt.records.map(r => `${r.id}（${r.code}）`).join('、') }}</p>
        <p>随同作废的依据：{{ receipt.evidence.map(e => `${e.code}（${e.label}）`).join('、') || '无' }}</p>
        <p>受影响策略：{{ receipt.policies.map(p => `${p.name}（${p.code}）失去 ${p.lost.join('、')} 的依据`).join('；') || '无' }}</p>
      </article>
    </section>

    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记{{ meta.entity }}</h3>
        <label v-for="field in meta.fields" :key="field" class="create-field">
          <span>{{ field }}</span>
          <input v-model="createValues[field]" :data-testid="`create-${field}`" :required="meta.fields.slice(0, 3).includes(field)" />
        </label>
        <div class="page-actions">
          <button class="btn" type="button" @click="showCreate = false">取消</button>
          <button class="btn primary" data-testid="submit-create" type="submit" :disabled="creating">
            {{ creating ? '提交中…' : '确认登记' }}
          </button>
        </div>
      </form>
    </div>

    <footer class="page-foot">
      <span>共 {{ total }} 条{{ meta.name }}记录</span>
      <span v-if="errorMessage" class="error-text">{{ errorMessage }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  canWithdrawRecord,
  createEntry,
  downloadEntries,
  listEntries,
  moduleMeta,
  receiptsForRecord,
  withdrawalReceipts,
  runAction as applyAction,
  syncDrillScope,
  withdrawChecks,
} from '@/api/local-service'
import type { EntryRow, WithdrawalReceipt } from '@/data/types'

const props = defineProps<{ moduleKey: string }>()
const meta = moduleMeta(props.moduleKey)
const rows = ref<EntryRow[]>([])
const total = ref(0)
const errorMessage = ref('')
const filters = ref<Record<string, string>>({})
const filterFields = meta.fields.slice(0, 3)
const showCreate = ref(false)
const creating = ref(false)
const createValues = ref<Record<string, string>>({})
const selectedIds = ref<number[]>([])
const manualIds = ref('')
const working = ref(false)
const receiptPanel = ref<WithdrawalReceipt[]>([])

function selectable(row: EntryRow): boolean {
    if (!meta.batch) return false
    // 服务端会再校验一次；这里只决定复选框是否可勾选。
    return canWithdrawRecord(row)
}

const effectiveIds = computed<number[]>(() => {
    const typed = manualIds.value
        .split(/[,，\s]+/)
        .map(part => Number(part.trim()))
        .filter(n => Number.isFinite(n) && n > 0)
    return [...new Set([...selectedIds.value, ...typed])]
})

const allSelectableSelected = computed(() => {
    const candidates = rows.value.filter(selectable).map(row => Number(row.id))
    return candidates.length > 0 && candidates.every(id => selectedIds.value.includes(id))
})

function toggleRow(id: number) {
    selectedIds.value = selectedIds.value.includes(id)
        ? selectedIds.value.filter(item => item !== id)
        : [...selectedIds.value, id]
}

function toggleAll() {
    const candidates = rows.value.filter(selectable).map(row => Number(row.id))
    const allSelected = candidates.every(id => selectedIds.value.includes(id))
    if (allSelected) {
        selectedIds.value = selectedIds.value.filter(id => !candidates.includes(id))
    } else {
        selectedIds.value = [...new Set([...selectedIds.value, ...candidates])]
    }
}

async function submitBatchWithdraw() {
    working.value = true
    errorMessage.value = ''
    try {
        const result = await withdrawChecks(effectiveIds.value, { batch: effectiveIds.value.length > 1 })
        if (!result.ok) throw new Error(result.message)
        selectedIds.value = []
        manualIds.value = ''
        receiptPanel.value = withdrawalReceipts().slice(-1)
        syncDrillScope()
        await reload()
    } catch (error) {
        errorMessage.value = error instanceof Error ? error.message : '批量撤回失败'
    } finally {
        working.value = false
    }
}

function openReceipts(id: number) {
    receiptPanel.value = receiptsForRecord(id)
}

const stats = computed(() => [
  { label: meta.metrics[0], value: total.value },
  { label: meta.metrics[1], value: rows.value.filter((row) => row.status === meta.statuses[1]).length },
  {
    label: meta.metrics[2],
    value: rows.value.filter((row) => row.status === (meta.statuses.includes('已确认') ? '已确认' : meta.statuses[meta.statuses.length - 1])).length,
  },
])
const statusSummary = computed(() =>
  meta.statuses.map((status) => ({
    status,
    count: rows.value.filter((row) => String(row.status) === status).length,
  })),
)

function resetFilters() {
  filters.value = {}
  void reload()
}

async function exportRows() {
  errorMessage.value = ''
  try {
    await downloadEntries(meta.key, filters.value)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '导出失败'
  }
}

function openCreate() {
  createValues.value = Object.fromEntries(meta.fields.map((field) => [field, '']))
  errorMessage.value = ''
  showCreate.value = true
}

async function submitCreate() {
  creating.value = true
  errorMessage.value = ''
  try {
    const result = await createEntry(meta.key, createValues.value)
    if (!result.ok) throw new Error(result.message)
    showCreate.value = false
    await reload()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '登记失败'
  } finally {
    creating.value = false
  }
}

async function runAction(action: string, row: EntryRow) {
  errorMessage.value = ''
  try {
    const result = await applyAction(meta.key, Number(row.id), action)
    if (!result.ok) throw new Error(result.message)
    if (meta.batch && action === '撤回记录') {
      receiptPanel.value = receiptsForRecord(Number(row.id))
    }
    await reload()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '操作失败'
  }
}

let requestNumber = 0
async function reload() {
  const current = ++requestNumber
  errorMessage.value = ''
  try {
    const payload = await listEntries(meta.key, filters.value)
    if (current !== requestNumber) return
    rows.value = payload.items
    total.value = payload.total
  } catch (error) {
    if (current === requestNumber) errorMessage.value = error instanceof Error ? error.message : '业务列表读取失败'
  }
}

onMounted(reload)
</script>
