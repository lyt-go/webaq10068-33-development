import { createRouter, createWebHistory } from 'vue-router'

import CspDrillView from '@/views/CspDrillView.vue'
import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 }
  },
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/csp', name: 'csp', component: CspDrillView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
