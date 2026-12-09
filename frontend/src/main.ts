import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import { syncDrillScope } from '@/api/local-service'
import './styles/global.css'

// 每次打开工作台都把剩余范围同步给演练页，保证首次进入也能看到正确放行结果。
syncDrillScope()

const app = createApp(App)
app.use(router)
app.mount('#app')
