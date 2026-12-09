<template>
  <section class="page" data-module="csp" data-testid="csp-view">
    <header class="page-head">
      <div>
        <h2>CSP策略</h2>
        <p class="page-desc">
          部署记录保留在原处；图片来源撤回后在这张策略卡上核对剩余范围，再按原编号续用。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/violation" data-testid="go-violation">去违规事件批量撤回</RouterLink>
        <RouterLink class="btn" to="/evidence" data-testid="go-evidence">图片来源登记</RouterLink>
      </div>
    </header>

    <p v-if="message" class="status-line" data-testid="csp-message">{{ message }}</p>
    <p v-if="errorMessage" class="error-text" data-testid="csp-error">{{ errorMessage }}</p>

    <div class="policy-grid">
      <article
        v-for="item in policies"
        :key="item.code"
        class="policy-card"
        :data-testid="`policy-${item.code}`"
        :data-review="item.pendingSizeReview ? 'pending' : 'ready'"
      >
        <header>
          <div>
            <h3>{{ item.name }}</h3>
            <span class="mono">{{ item.code }}</span>
            <span class="badge" :data-state="item.pendingSizeReview ? 'review' : 'ok'">
              {{ item.pendingSizeReview ? '范围已收窄，待复核' : '按已核准依据生效' }}
            </span>
          </div>
          <div class="policy-links">
            <a v-if="item.door" class="btn ghost" :href="`/drill/${item.door}`" :data-testid="`open-page-${item.code}`">
              打开演练页
            </a>

          </div>
        </header>

        <dl class="policy-facts">
          <div><dt>当前状态</dt><dd>{{ item.row?.status ?? '—' }}</dd></div>
          <div><dt>部署记录</dt><dd class="mono">{{ item.row?.['部署记录'] ?? '—' }}</dd></div>
          <div><dt>允许来源</dt><dd class="mono">{{ item.row?.['允许来源'] ?? '—' }}</dd></div>
          <div><dt>报告端点</dt><dd class="mono">{{ item.row?.['报告端点'] ?? '—' }}</dd></div>
        </dl>

        <div class="scope-block">
          <h4>仍可用</h4>
          <p v-if="!item.scope.length" class="muted" data-testid="scope-empty">没有剩余的有效图片来源依据</p>
          <ul v-else class="scope-list" data-testid="scope-list">
            <li v-for="token in item.scope" :key="token">{{ token }}</li>
          </ul>
          <h4>失去依据</h4>
          <p v-if="!item.lost.length" class="muted">无</p>
          <ul v-else class="scope-list lost" data-testid="lost-list">
            <li v-for="token in item.lost" :key="token">{{ token }}</li>
          </ul>
        </div>

        <div class="policy-actions">
          <button
            class="btn primary"
            type="button"
            :data-testid="`renew-${item.code}`"
            :disabled="!item.scope.length || working"
            @click="renew(item.code)"
          >
            按原编号续用
          </button>
          <button
            v-if="!item.scope.length && item.lost.length"
            class="btn"
            type="button"
            :data-testid="`approve-${item.code}`"
            :disabled="working"
            @click="approve(item.code)"
          >
            独立核准新依据
          </button>
        </div>

        <details v-if="item.receipts.length" class="receipt-detail" open>
          <summary>撤回结果（{{ item.receipts.length }}）</summary>
          <article v-for="receipt in item.receipts" :key="receipt.id" class="receipt-card" :data-testid="`csp-receipt-${receipt.id}`">
            <header><span>{{ receipt.at }}</span><span class="mono">{{ receipt.id }}</span></header>
            <p>核对记录：{{ receipt.records.map(r => `${r.id}（${r.code}）`).join('、') }}</p>
            <p>失去依据：{{ receipt.policies.find(p => p.code === item.code)?.lost.join('、') ?? '—' }}</p>
          </article>
        </details>

        <details v-if="item.renewals.length" class="receipt-detail" open>
          <summary>续用记录（{{ item.renewals.length }}）</summary>
          <article v-for="receipt in item.renewals" :key="receipt.id" class="receipt-card" :data-testid="`csp-renewal-${receipt.id}`">
            <header><span>{{ receipt.at }}</span><span class="mono">{{ receipt.id }}</span></header>
            <p>按剩余范围办结：{{ receipt.scope.join('、') }}</p>
          </article>
        </details>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import { approveFreshEvidence, drillPageUrl, listEntries, policyDetail, renewPolicy, syncDrillScope } from '@/api/local-service'
import type { EntryRow } from '@/data/types'

const policies = ref<ReturnType<typeof loadPolicies>>([])
const message = ref('')
const errorMessage = ref('')
const working = ref(false)

function loadPolicies() {
    const cspRows = listEntries('csp').items
    const drillRows = cspRows.filter(row => Boolean(drillPageUrl(String(row['稿件标识'] || ''))))
    return drillRows.map(row => {
        const code = String(row['稿件标识'] || '')
        const detail = policyDetail(code)
        return {
            code,
            name: String(row['策略名称'] || code),
            row: row as EntryRow,
            door: detail.door,
            scope: detail.scope,
            lost: detail.lost,
            receipts: detail.receipts,
            renewals: detail.renewals,
            pendingSizeReview: detail.pendingReview,
        }
    })
}

async function renew(code: string) {
    working.value = true
    errorMessage.value = ''
    message.value = ''
    try {
        const result = renewPolicy(code)
        if (!result.ok) throw new Error(result.message)
        message.value = result.message
        refresh()
        const target = drillPageUrl(code)
        if (target) window.location.assign(target)
    } catch (error) {
        errorMessage.value = error instanceof Error ? error.message : '续用失败'
    } finally {
        working.value = false
    }
}

async function approve(code: string) {
    working.value = true
    errorMessage.value = ''
    message.value = ''
    try {
        const result = approveFreshEvidence(code)
        if (!result.ok) throw new Error(result.message)
        message.value = result.message
        refresh()
    } catch (error) {
        errorMessage.value = error instanceof Error ? error.message : '核准失败'
    } finally {
        working.value = false
    }
}

function refresh() {
    policies.value = loadPolicies()
}

syncDrillScope()
refresh()
</script>
