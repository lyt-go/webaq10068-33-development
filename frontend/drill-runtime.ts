import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer, type Server } from 'node:http'
import { deflateSync } from 'node:zlib'
import type { Plugin } from 'vite'

// 演练页运行时：无脚本页面 + 动态 CSP。
// 工作台把「当前放行的图片来源」写进同源 cookie，演练页由服务端据此下发 CSP 头。
// 图片由另一个本机端口提供，并按来源拆成不同主机名，确保不同来源互不串用。

const IMAGE_PORT = Number(process.env.DRILL_IMAGE_PORT || 5199)
const SCOPE_COOKIE = 'sg_drill_scope'

type DoorKey = 'east' | 'west' | 'north'
type Door = {
  key: DoorKey
  label: string
  policy: string
  images: { id: string; label: string; src: string }[]
}

function drillBase(): string {
  return `http://127.0.0.1:${IMAGE_PORT}`
}

function doors(): Door[] {
  return [
    {
      key: 'east', label: '东门', policy: 'CSP-7010',
      images: [
        { id: 'base', label: '同源基本图', src: '/drill-assets/base.png' },
        { id: 'route', label: '路线图', src: `http://east-route.localhost:${IMAGE_PORT}/img/route.png` },
        { id: 'temp', label: '临时图', src: `http://east-temp.localhost:${IMAGE_PORT}/img/temp.png` },
      ],
    },
    {
      key: 'west', label: '西门', policy: 'CSP-7020',
      images: [
        { id: 'base', label: '同源基本图', src: '/drill-assets/base.png' },
        { id: 'temp', label: '临时图', src: `http://west-temp.localhost:${IMAGE_PORT}/img/temp.png` },
      ],
    },
    {
      key: 'north', label: '北门', policy: 'CSP-7030',
      images: [
        { id: 'base', label: '同源基本图', src: '/drill-assets/base.png' },
        { id: 'temp', label: '临时图', src: `http://north-temp.localhost:${IMAGE_PORT}/img/temp.png` },
      ],
    },
  ]
}

type DoorState = { scope?: string[]; review?: boolean; renewed?: string | null }
type CookieScope = { doors?: Record<string, DoorState> }

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at < 0) continue
    out[part.slice(0, at).trim()] = decodeURIComponent(part.slice(at + 1).trim())
  }
  return out
}

function readScope(req: IncomingMessage): CookieScope {
  const raw = parseCookies(req.headers.cookie)[SCOPE_COOKIE]
  if (!raw) return {}
  try {
    return JSON.parse(raw) as CookieScope
  } catch {
    return {}
  }
}

function buildCsp(door: Door, req: IncomingMessage) {
  const raw = readScope(req)
  const state = raw.doors?.[door.key] ?? {}
  const allowed = [...new Set((state.scope ?? []).map(item => String(item).trim()).filter(Boolean))]
  const directives = ["default-src 'none'", `img-src 'self' ${allowed.join(' ')}`.trim()]
  // 西门与北门共用同一个报告端点，东门单独使用自己的端点。
  const report = door.key === 'east' ? `${drillBase()}/report/east` : `${drillBase()}/report/wing`
  directives.push(`report-uri ${report}`)
  directives.push("style-src 'unsafe-inline'")
  return { csp: directives.join('; '), state }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function renderDoor(door: Door, state: DoorState): string {
  const status = state.renewed
    ? `续用已按剩余范围办结：${escapeHtml(state.renewed)}`
    : state.review
      ? '本次仍用基本防护，未随续用恢复的图仍需复核'
      : '按已核准来源放行'
  const rows = door.images.map(image => {
    return `<li><span>${escapeHtml(image.label)}</span><img data-drill-image="${image.id}" src="${escapeHtml(image.src)}" width="240" height="140" alt="${escapeHtml(door.label + image.label)}" /></li>`
  }).join('')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(door.label)}演练页</title></head>
<body>
<h1>${escapeHtml(door.label)}演练页</h1>
<p data-drill-status>${status}</p>
<p data-drill-policy>${escapeHtml(door.policy)}</p>
<ul data-drill-images>${rows}</ul>
</body></html>`
}

// 无脚本页面上的图：每块图一张纯色 PNG，按来源着色，便于肉眼核对。
function makePng(r: number, g: number, b: number): Buffer {
  const width = 240
  const height = 140
  const table: number[] = []
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  const chunks: Buffer[] = []
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    let crc = 0xffffffff
    for (let i = 0; i < body.length; i++) crc = table[(crc ^ body[i]) & 0xff] ^ (crc >>> 8)
    crc = (crc ^ 0xffffffff) >>> 0
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(type, 4, 'ascii')
    const tail = Buffer.alloc(4)
    tail.writeUInt32BE(crc, 0)
    chunks.push(head, data, tail)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // truecolor
  chunk('IHDR', ihdr)
  const raw: number[] = []
  for (let y = 0; y < height; y++) {
    raw.push(0)
    for (let x = 0; x < width; x++) raw.push(r, g, b)
  }
  chunk('IDAT', deflateSync(Buffer.from(raw)))
  chunk('IEND', Buffer.alloc(0))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ...chunks])
}

const COLORED = {
  base: makePng(34, 120, 90),
  route: makePng(40, 90, 200),
  temp: makePng(220, 140, 30),
}

function startImageServer(): Server {
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', drillBase())
    if (req.method === 'POST' && url.pathname.startsWith('/report/')) {
      res.writeHead(204)
      res.end()
      return
    }
    const match = url.pathname.match(/^\/img\/(base|route|temp)\.png$/)
    if (match) {
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' })
      res.end(COLORED[match[1] as keyof typeof COLORED])
      return
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
  })
  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.warn(`[drill] 图片端口 ${IMAGE_PORT} 已被占用，沿用已有服务`)
      return
    }
    throw error
  })
  server.listen(IMAGE_PORT, '0.0.0.0', () => {
    console.log(`[drill] 图片来源监听 http://127.0.0.1:${IMAGE_PORT}`)
  })
  return server
}

function probe(pathname: string): string | null {
  const match = pathname.match(/^\/drill-assets\/(base|route|temp)\.png$/)
  return match ? match[1] : null
}

function handleDrill(req: IncomingMessage, res: ServerResponse): boolean {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  const asset = probe(url.pathname)
  if (asset) {
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' })
    res.end(COLORED[asset as keyof typeof COLORED])
    return true
  }
  const match = url.pathname.match(/^\/drill\/(east|west|north)$/)
  if (!match) return false
  const door = doors().find(item => item.key === match[1]) as Door
  const { csp, state } = buildCsp(door, req)
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'content-security-policy': csp,
  })
  res.end(renderDoor(door, state))
  return true
}

/** 把演练页与图片来源注册到 dev / preview 服务。 */
export function drillRuntime(): Plugin {
  let imageServer: Server | null = null
  const ensure = () => {
    if (!imageServer) imageServer = startImageServer()
  }
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (handleDrill(req, res)) return
    next()
  }
  return {
    name: 'script-guard-drill-runtime',
    configureServer(server) {
      ensure()
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      ensure()
      server.middlewares.use(middleware)
    },
  }
}
