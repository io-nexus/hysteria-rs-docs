# hysteria-rs 中文文档

[在线手册](https://hysteria-rs.io.nexus/) · [快速开始](guide/start.md) · [Rust 接入](rust/overview.md)

本站介绍 Hysteria 2 的独立 Rust 实现。仓库只包含公开文档、示意图和站点构建文件，不分发程序、私有源码或设备凭据。

## 本地维护

使用 Node.js 22 和 npm。在仓库根目录执行 `npm ci`，然后 `npm run dev`（`127.0.0.1:5174`）。正文按 `guide/`、`network/`、`cli/`、`rust/` 分类，导航在 `.vitepress/config.mts`。代码示例使用回环或保留的示例地址，切勿提交真实邀请或令牌。

`npm run build` 生成 `.vitepress/dist`，并校验站点地图、规范链接、图片和站内锚点。`npm run preview` 在 `127.0.0.1:4174` 预览产物，`npm run check` 可单独检查已有产物。

## 自动发布

Cloudflare Pages 项目 `hysteria-rs-docs` 直接连接 GitHub 仓库 `io-nexus/hysteria-rs-docs`。推送到 `main` 触发生产构建：根目录执行 `npm run build`，发布 `.vitepress/dist`。GitHub Actions 只检查构建，不需要 Cloudflare 密钥。发布后对照 Pages 生产提交与 GitHub `main`，从正式域名核对改动正文和 `/sitemap.xml`。
