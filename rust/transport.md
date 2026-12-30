# QUIC 传输与诊断

`hy2` 在 Quinn 上实现 Hysteria 2。连接先经过 QUIC 和 TLS 握手，再通过 HTTP/3 完成认证。之后一个连接可以同时承载多个 TCP 代理流和 UDP 会话。

## 选择数据接口

| 应用需要 | 调用 | 注意事项 |
| --- | --- | --- |
| 有序字节流 | `client.tcp(addr).await` | 每个目标对应一个 `ProxyStream`；连接成功不代表所有目标都获授权。 |
| 发起端先发少量数据 | `client.tcp_with_prefix(addr, bytes).await` | 最多 4096 字节；与目标请求一起发送，失败时不要盲目重放。 |
| 数据报 | `client.udp()` | 先检查 `client.info().udp_enabled`，再用会话的 `send` 和 `recv`。数据报不保证到达或有序。 |
| 已打洞的 UDP 套接字 | `Client::connect_with_socket` | 复用原来的公网映射，不要在打洞成功后换一个本地 UDP 端口。 |

应用只需要普通 TCP 端口转发时，优先使用[命令行](../guide/forward.md)。要在同一个进程中复用已认证连接，可从 `hy_link::Connected` 的 `client` 字段调用这些方法。

## 区分流量控制和拥塞控制

`QuicConfig` 的接收窗口限制对端能发送多少未被消费的数据。单流接收窗口默认 8 MiB，连接接收窗口默认 20 MiB。前者约束单条流，后者由连接上的流共享。默认最大空闲时间 30 秒，保活间隔 10 秒。

拥塞控制根据网络反馈决定发送节奏。`client.info().tx_bps` 为 `0` 时使用 BBR，协商出非零速率时使用 Brutal。这里的速率单位是**字节每秒**，不是比特每秒。`ClientConfig` 的 `tx_bps`、`rx_bps` 是库参数，不是 CLI 的限速参数。

## 嵌入式服务的连接上限和退出 {#limits}

[在应用内启动服务端](./overview.md#在应用内启动服务端)时，`ServeOptions::max_connections` 默认是 `None`。设为 `Some(2)` 可限制同时打开的 QUIC 连接数，握手也占名额。同一条连接上的多个 TCP 流不各占一个连接名额。需要禁用 UDP 分段卸载时，设置 `opts.quic.enable_gso = false`。命令行的[资源档位](../cli/server.md#resources)不会自动应用到库调用。

对上例的 `server` 句柄，`server.server.open_connections()` 返回开放连接数，`server.server.sessions().authenticated_count()` 返回已认证连接数。若应用希望连续 90 秒没有已认证连接时停止服务，可用以下片段替换上例中单独等待 Ctrl+C 的那一行：

```rust
let sessions = server.server.sessions();
tokio::select! {
    result = tokio::signal::ctrl_c() => result?,
    _ = sessions.wait_idle(std::time::Duration::from_secs(90)) => {},
}
```

每个服务只安排一个任务等待 `wait_idle`，之后仍调用 `server.shutdown().await`。这里的空闲指没有已认证连接，不是 QUIC 的网络空闲超时，也不是用户多久没有输入。

## 先定位慢在哪里

1. 先看[探测报告](../cli/client.md#report)的建连与传输时间。若主要耗时是 `stun_ms`，调整接收窗口不会加快地址发现。
2. 保持对端、路径和样本大小一致，分别记录上传、下载、首字节和完整传输时间。`probe` 同时发送和读回，不能替代单向吞吐测试。
3. 对同一条连接取两次 `client.connection().stats()`，比较区间内的发送量、丢包和往返时间。把连接建立、磁盘读写和应用层校验与网络传输分开记录。

回环没有真实公网的延迟和 NAT 行为。相同网络上也可能存在上行和下行带宽差异，不要把某一次回显的结果当作长期吞吐上限。
