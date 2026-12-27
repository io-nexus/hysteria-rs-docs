# Realms 与 UDP 打洞

两台设备都没有固定的公网入口时，可以借助 Realms 找到彼此。会合服务交换候选地址，STUN 帮助设备发现 NAT 映射。打洞成功后，QUIC 使用打洞时的 UDP 套接字，两端直接传送数据。会合服务不转发业务流量。

## 准备会合服务

需要一个有权限使用的 Hysteria Realms 会合服务、它签发的令牌，以及两端都能用的 STUN 服务。下文的 `*.example.com` 都是占位地址，文档站本身不提供这些服务。`stun-server` 只提供 STUN 应答，不能充当会合服务。

在服务端把令牌放进仅当前用户可读的 `realm.token`，不要写在 URL 中或提交到 Git。新身份执行：

```bash
hysteria-rs server init --rendezvous realm://rv.example.com \
  --rendezvous-token-file ./realm.token
```

已有身份则**改用**下面的命令，它保留原来的 Realm 名称。更换会合服务后重新启动 `server run` 并给客户端更新邀请。

```bash
hysteria-rs server set-rendezvous realm://rv.example.com \
  --rendezvous-token-file ./realm.token
```

`realm://` 使用 HTTPS，默认端口 `443`。`realm+http://` 使用明文 HTTP，只适合隔离测试环境。`server show` 可以检查当前会合地址，默认只显示 Realm 名称的前缀。

## 启动服务端并签发邀请

先用单独的终端运行 `hysteria-rs echo-server --listen 127.0.0.1:19090`。然后执行：

```bash
hysteria-rs server add-device --name travel --allow 127.0.0.1:19090 \
  --stun stun.example.com:3478 --out travel.invite
hysteria-rs server run --stun stun.example.com:3478
```

前一个 `--stun` 写给客户端，后一个用于服务端自身。可以重复指定多个 STUN 地址，不指定则使用内置列表。看到 `realm: registered` 才表示注册成功；单有 `serving device` 只能说明本机 UDP 已监听。

## 强制验证打洞

在客户端[安全导入邀请](../guide/pairing.md)，文件名改为 `travel.invite`。再执行：

```bash
hysteria-rs client probe travel --route realms \
  --remote 127.0.0.1:19090 --bytes 4194304 --json
```

检查 `ok: true`、`route: "realms"` 和 `punch` 中的候选地址与耗时。此命令不会回退到直连。若两端处于同一局域网，成功也可能走了局域网候选地址；要验证跨 NAT，请放在两个不同的网络并核对 `peer`。

## 换网与限制

服务端使用心跳检查会话和公网映射。切换网络后等待重新注册，客户端再发起新的探测。保留状态目录，重启不需要重新创建身份。

如果两侧 NAT 都随机分配对外端口，或者网络阻止端到端 UDP，打洞可能失败。会合服务不会自动变成 TCP 中继。用[分阶段排错](./troubleshooting.md#stages)确认是 STUN、会合、打洞还是握手失败。
