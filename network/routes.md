# 直连与自动选路

先执行 `hysteria-rs client list`。配对中 `direct` 非空，表示有可尝试的 UDP 地址；出现 `realms via`，表示有会合服务信息。两者都没有时，改 `--route` 也无法凭空增加地址。

| `--route` | 需要什么 | 行为 |
| --- | --- | --- |
| `direct` | 一个或多个直连地址 | 只尝试直连，不向会合服务请求对端地址 |
| `realms` | 会合配置、可用的 STUN 与 UDP 路径 | 只尝试打洞，适合单独验收 Realms |
| `auto`（默认） | 至少有一种可用配置 | 并行尝试已配置的路径，保留最先成功的连接 |

这里的 `auto` **只在 QUIC 路径中选择**，不会在 UDP 不通时直接拨目标服务的 TCP 端口。以 [eShell](https://eshell.io.nexus/eshell/hysteria#modes) 为例，「Hysteria 自动」遵循这个规则；「智能连接」才允许应用另选 TCP。已有 SSH 连接还可以作为[临时打洞的信令通道](../rust/ssh.md)，不要求部署 Realms。

## 怎样提供直连地址？

`server run --listen` 决定实际绑定的 UDP 地址；`server add-device --direct` 把**从客户端看得见的地址**写入邀请。它们不一定相同。例如路由器把公网 UDP 端口映射到内网主机时，客户端需要的是映射后的入口。`0.0.0.0` 只能用来监听，不能当作对端地址。

如果要同时支持局域网直连和出门后打洞，先完成 [Realms 配置](./realms.md)，再给邀请增加 `--direct`，并让服务端使用固定的 UDP 端口。仅使用 Realms 时可以交给系统分配端口。

## 验证最终走了哪条路

假设 `travel` 同时配置了两条路径，授权的 `19090` 运行的是回显服务。对同一配对分别执行：

```bash
hysteria-rs client probe travel --remote 127.0.0.1:19090 --route direct --json
hysteria-rs client probe travel --remote 127.0.0.1:19090 --route realms --json
hysteria-rs client probe travel --remote 127.0.0.1:19090 --route auto --json
```

以成功报告的 `route` 为准。`fallback_from` 只列出成功之前已经返回的网络错误。列表为空不代表所有路径都成功，也可能是另一条还没完成就被取消了。

## 哪些错误不会换路重试？

地址解析失败、网络超时等错误可以让其他尝试继续。证书不匹配、凭据被拒绝或调用方取消时，本次尝试终止。目标不在允许列表发生在连接建立之后，换路也不会获得新权限。

自动选路不做连接热备，不会在传输中途把同一字节流迁到另一条连接。应用需要自行决定断线后能否重试或续传。
