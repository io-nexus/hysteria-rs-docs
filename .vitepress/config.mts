import { defineConfig } from 'vitepress'

const origin = 'https://hysteria-rs.io.nexus'
const repo = 'https://github.com/io-nexus/hysteria-rs-docs'

export default defineConfig({
  lang: 'zh-CN',
  title: 'hysteria-rs 文档',
  description: 'Hysteria 2 的 Rust 实现。用命令行配对设备、转发 TCP 端口，通过 Realms 建立点对点连接，或在 Rust 应用中集成 hy-link。',
  cleanUrls: true,
  srcExclude: ['README.md', '.agents/**', 'temp/**'],
  head: [['link', { rel: 'icon', href: '/logo.svg', type: 'image/svg+xml' }]],
  sitemap: { hostname: origin },
  transformHead({ pageData }) {
    if (pageData.isNotFound) return []
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
    return [['link', { rel: 'canonical', href: `${origin}/${path}` }]]
  },
  themeConfig: {
    logo: '/logo.svg',
    nav: [
      { text: '使用指南', link: '/guide/start', activeMatch: '^/guide/' },
      { text: '网络与排错', link: '/network/routes', activeMatch: '^/network/' },
      { text: '命令行', link: '/cli/server', activeMatch: '^/cli/' },
      { text: 'Rust 接入', link: '/rust/overview', activeMatch: '^/rust/' },
      { text: 'io.nexus', link: 'https://io.nexus/projects' }
    ],
    sidebar: [
      { text: '使用指南', items: [
        { text: '快速开始：本机回环', link: '/guide/start' },
        { text: '设备配对与撤销', link: '/guide/pairing' },
        { text: 'TCP 端口转发', link: '/guide/forward' }
      ] },
      { text: '网络与排错', items: [
        { text: '直连与自动选路', link: '/network/routes' },
        { text: 'Realms 与 UDP 打洞', link: '/network/realms' },
        { text: '与官方 Go 版本互通', link: '/network/interop' },
        { text: '连接故障排查', link: '/network/troubleshooting' }
      ] },
      { text: '命令行参考', items: [
        { text: '服务端命令', link: '/cli/server' },
        { text: '客户端命令与探测报告', link: '/cli/client' }
      ] },
      { text: 'Rust 接入', items: [
        { text: '用 hy-link 建立连接', link: '/rust/overview' },
        { text: '通过 SSH 配对与临时建连', link: '/rust/ssh' },
        { text: '复用应用信令通道', link: '/rust/signaling' },
        { text: 'QUIC 传输与诊断', link: '/rust/transport' }
      ] }
    ],
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
          modal: {
            noResultsText: '没有找到相关内容', resetButtonTitle: '清空搜索',
            displayDetails: '显示详情', backButtonTitle: '返回',
            footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' }
          }
        }
      }
    },
    socialLinks: [{ icon: 'github', link: repo, ariaLabel: 'GitHub 文档仓库' }],
    editLink: { pattern: `${repo}/edit/main/:path`, text: '在 GitHub 上编辑此页' },
    outline: { label: '本页目录', level: [2, 3] },
    docFooter: { prev: '上一页', next: '下一页' },
    sidebarMenuLabel: '目录', returnToTopLabel: '回到顶部',
    darkModeSwitchLabel: '外观', lightModeSwitchTitle: '切换到浅色模式', darkModeSwitchTitle: '切换到深色模式',
    notFound: { title: '没有找到此页', quote: '请检查地址，或搜索命令和错误信息。', linkText: '返回文档首页' },
    footer: { message: `<a href="${repo}">文档源码</a> · <a href="https://io.nexus/">io.nexus</a>` }
  }
})
