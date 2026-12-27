import { readFileSync, existsSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const dist = new URL('../.vitepress/dist/', import.meta.url)
const origin = 'https://hysteria-rs.io.nexus'
const read = path => readFileSync(new URL(`.${path}`, dist), 'utf8')
const pages = new Map()
for (const [, loc] of read('/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const { pathname, origin: host } = new URL(loc)
  assert.equal(host, origin)
  const html = read(pathname.endsWith('/') ? `${pathname}index.html` : `${pathname}.html`)
  assert(html.includes(`rel="canonical" href="${loc}"`), `规范链接不匹配：${loc}`)
  pages.set(pathname, html)
}
assert(pages.has('/') && pages.has('/guide/start'), '站点地图未收录首页或快速开始')
assert(read('/robots.txt').includes(`${origin}/sitemap.xml`), 'robots.txt 缺少站点地图')

for (const [page, html] of pages) {
  for (const [, tag, ref] of html.matchAll(/<(a|img)\s[^>]*?\b(?:href|src)="([^"]+)"/g)) {
    const url = new URL(ref, origin + page)
    if (url.origin !== origin) continue
    const target = pages.get(url.pathname)
    const error = `无效链接：${page} → ${ref}`
    if (tag === 'img') {
      assert(existsSync(new URL(`.${url.pathname}`, dist)), error)
    } else {
      assert(target, error)
      if (url.hash) assert(target.includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), error)
    }
  }
}
console.log(`已检查 ${pages.size} 个页面的规范链接、图片和站内链接。`)
