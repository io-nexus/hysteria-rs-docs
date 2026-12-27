# 与官方 Go 版本互通

`hysteria-rs` 是独立的 Rust 实现。它和官方 Go 版本使用同一套 Hysteria 2 网络协议，但命令行、邀请文件和应用层信令并不通用。请先确定哪一端运行哪个程序。

## Rust 服务端，官方客户端

先在 Rust 服务端[配置 Realms](./realms.md)，并确认目标可访问。下面为官方客户端生成一份独立的 YAML 配置，把它的本地 `18080` 转到服务端的 `8080`：

```bash
umask 077
hysteria-rs server export-official --name go-laptop \
  --allow 127.0.0.1:8080 \
  --tcp-forward 127.0.0.1:18080=127.0.0.1:8080 \
  --out go-laptop.yaml
```

设备模式下，每次导出都会创建一条授权。该命令需要已配置的会合服务，不能用来导出仅直连的配对。请选一个全新的私有文件名。

::: warning 文件包含明文凭据
YAML 包含会合地址、令牌、认证信息和证书指纹，不是加密邀请。通过受保护的通道交付给指定客户端，不要粘贴到在线 YAML 校验工具。保留 `pinSHA256`，不要关闭指纹检查。
:::

## 官方服务端，Rust 客户端

向服务端管理员索取完整的 Realm URI、认证字符串和证书 SHA-256 指纹。先通过可信渠道核验指纹，再在客户端执行：

```bash
read -rp '证书 SHA-256（64 位十六进制）: ' pin
read -rsp 'Realm URI: ' uri; echo
read -rsp '认证信息: ' auth; echo
printf '%s\n' "$uri" "$auth" | hysteria-rs client add-official --label go-server --pin "$pin"
unset uri auth
hysteria-rs client list
```

这条命令添加的是 Realms 连接。它和 `client import` 的输入不同，不需要 Rust 邀请。设备凭据使用 `userpass` 格式，共享密码按服务端配置填写。随后可对获准的 TCP 目标使用 `client forward go-server`。

## 已验证的范围

项目的互通记录使用官方 Go 实现的 `74e551a` 版本与官方会合服务程序。下面是特定测试环境的结果，不是对所有版本和公网环境的承诺。

| 组合 | 直接连接 | Realms |
| --- | --- | --- |
| Rust 客户端 → Go 服务端 | TCP 摘要一致，UDP 回显成功 | 双 NAT 实验中 4 MiB 回显一致 |
| Go 客户端 → Rust 服务端 | 默认配置下 TCP 和 UDP 均通过 | 双 NAT 实验中 4 MiB 回显一致 |
| Rust 客户端 → Rust 服务端 | TCP 和 UDP 均通过 | 双 NAT 实验中 4 MiB 回显一致 |

直连测试使用 Linux 回环，Realms 测试使用 Linux 网络命名空间模拟两台独立的 NAT 路由器。两者都不能预测具体运营商网络的打洞成功率。

- 上述 Go 客户端设置 `quic.disableChromeParrot: true` 后不声明数据报支持。此组合下，Rust 服务端不能向它发送 QUIC 数据报，TCP 不受影响。
- [应用信令扩展](../rust/signaling.md)只用于双方都支持该扩展的应用，不是官方 Realms 协议。
- [ByteFerry](https://byteferry.io.nexus/network/realms) 默认把 Rust 库集成在进程内，仍使用自己的配对文件、`.bfr` 线路邀请和文件权限。它的邀请不能交给 `hysteria-rs client import`。
