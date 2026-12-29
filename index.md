---
layout: home
hero:
  name: hysteria-rs
  text: Hysteria 2 的 Rust 实现
  tagline: 把远端设备上的 TCP 服务接到本地端口。两端有可达地址时直接连接，隔着 NAT 时可通过 Realms 协调打洞。业务数据在两台设备之间传输。
  image:
    src: /path.svg
    alt: Realms 负责交换候选地址，客户端和服务端通过 QUIC 直传数据
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/start
    - theme: alt
      text: 命令行参考
      link: /cli/server
    - theme: alt
      text: Rust 接入
      link: /rust/overview
features:
  - title: 设备配对
    details: 给每台设备单独签发邀请，指定它能访问的目标。设备丢失时，只撤销这一台。
    link: /guide/pairing
    linkText: 管理授权
  - title: TCP 端口转发
    details: 用一个本地端口访问远端的回环服务。分清本地监听、UDP 入口和远端目标三个地址。
    link: /guide/forward
    linkText: 转发端口
  - title: Realms 打洞
    details: 配置会合服务和 STUN，强制走 Realms 测试，确认连接确实经过了打洞。
    link: /network/realms
    linkText: 跨网络连接
  - title: 连接故障排查
    details: 从探测报告分辨地址发现、打洞、QUIC 握手、设备认证和目标服务的问题。
    link: /network/troubleshooting
    linkText: 按阶段排查
---

## 从哪一页开始？

- **第一次使用**：准备好 `hysteria-rs` 命令后，先在[同一台电脑上传输 1 MiB](./guide/start.md)，再切换到两台设备。
- **已有 Hysteria 2 服务**：查看[与官方 Go 版本互通](./network/interop.md)，确认连接方向、凭据格式与已验证的范围。
- **想让 SSH 走 QUIC**：按 [eShell 操作指南](https://eshell.io.nexus/eshell/hysteria)临时试用或安装服务。自己开发 SSH 客户端时，参考[通过 SSH 配对与临时建连](./rust/ssh.md)。
- **开发文件传输或远程桌面应用**：用 [hy-link 建立连接](./rust/overview.md)。已有可信消息通道时，还可以[复用应用信令](./rust/signaling.md)。

这是 io.nexus 的独立 Rust 实现手册，不是 [Hysteria 官方文档](https://v2.hysteria.network/)。[文档仓库](https://github.com/io-nexus/hysteria-rs-docs)公开，程序源码仓库非公开。
