# 脚本拦截看板

登记跨域脚本拦截规则，核对启用前后的请求过滤及安全风险处置。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/views/CspDrillView.vue      CSP策略的剩余范围 / 续用 / 独立核准
│   ├── src/domain/           每个模块独立数据计算与状态逻辑（drill.ts 为演练流程）
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   ├── drill-runtime.ts      演练页运行时：无脚本页面 + 按来源动态下发 CSP
│   └── vite.config.ts        dev / preview 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

同一份构建里既跑工作台也跑演练页，生产预览用：

```bash
cd frontend
npm run serve        # vite preview，复用 drill-runtime 插件
```

## 演练流程（批量撤回 → 续用）

- 违规事件工作台新增「按所选编号批量撤回核对记录」：勾选或直接输入编号，一次撤回多条。
  选区只收「本轮作废」的已确认记录，未选中的北门记录不会被动到。
- 撤回会一并作废对应的一块图片来源，并在原事件上留下办结回执（记录编号、作废依据、
  受影响策略与失去的范围）；CSP 策略卡也能看到同一份撤回结果。
- 图片来源按「策略 + 演练页 + 用途」成块管理：撤回后该块图从实际 CSP 移除，CSP 由服务端按
  剩余范围动态下发。待复核期间演练页退回 `img-src 'self'`，同源基本图始终可用。
- 从原策略续用只吃剩余的有效依据，不补证据、不重新选图；没有剩余依据的策略（如失去临时图的
  西门）不能借别的策略恢复，需先为本策略「独立核准新依据」，再按原编号续用。
- 演练页 `/drill/east`、`/drill/west`、`/drill/north` 是无脚本页面，图片由 `127.0.0.1:5199`
  按来源拆成不同主机名提供；东门、西门、北门互不串用（西门与北门共用同一个报告端点）。
- 原部署记录保留在 CSP 策略上，撤回和续用都不改动它。

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 拦截规则 | `filtr` | 拦截规则 | 规则名称、匹配模式、生效范围 |
| 跨域白名单 | `domain` | 跨域白名单 | 域名、通配范围、协议限制 |
| 脚本标签 | `script` | 脚本标签 | 标签来源、脚本摘要、哈希校验 |
| CSP策略 | `csp` | CSP策略 | 策略名称、允许来源、报告端点 |
| 违规事件 | `violation` | 违规事件 | 受侵资源、违规类型、发生时刻 |
| 注入检测 | `inject` | 注入检测 | 检测规则、目标元素、检测时刻 |
| 沙箱隔离 | `sandbox` | 沙箱隔离 | 隔离标识、宿主页面、隔离等级 |
| 内嵌框架 | `iframe` | 内嵌框架 | 框架来源、权限声明、嵌套深度 |
| Cookie策略 | `cookie` | Cookie策略 | 站点范围、跨站行为、安全标记 |
| 重定向链 | `redirect` | 重定向链 | 起始URL、跳转次数、最终目标 |
| 表单提交 | `form` | 表单提交 | 表单编号、提交目标、字段加密 |
| 存储审计 | `storage` | 存储审计 | 存储类型、键名列表、数据体积 |
| Worker审查 | `worker` | Worker审查 | Worker脚本、消息端口、终止条件 |
| eval追踪 | `eval` | eval追踪 | 调用来源、参数预览、异常处理 |
| 导航策略 | `nav` | 导航策略 | 目标URL、打开方式、来源验证 |
| 协议检查 | `protoc` | 协议检查 | 请求URL、协议版本、证书链 |
| 资源哈希 | `hash` | 资源哈希 | 资源路径、算法名称、哈希数值 |
| 污点汇集 | `sink` | 污点汇集 | 汇点路径、来源分支、流经标记 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `script-guard-desk:entries` 这一项，或调用 `resetModule(模块)`。
