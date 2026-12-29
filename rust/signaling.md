# 复用应用信令通道

应用已经通过 WebSocket、HTTPS 长轮询或其他可信通道连接两端时，可以用 `hy_link::signaling` 交换地址。这个扩展替代 Realms 的会合步骤，不替代 STUN、设备配对或 QUIC 认证。两端都需要实现它，不能直接对接官方客户端。

如果应用已有 SSH 登录，可让远端执行 `server setup --json --temporary`。配对完成后，`hy_link::bootstrap::Session` 就是可用的 `SignalChannel`，不必自己实现分帧或应答器。见 [SSH 临时建连示例](./ssh.md#example)。

## 哪些消息走原通道？

1. 发起端通过 STUN 收集候选地址，发送一条 `offer`，其中包含会话 ID、设备 ID、时间、地址和本次打洞需要的临时信息。
2. 服务端验证消息后返回一条 `answer`。双方用候选地址尝试 UDP 打洞。
3. 客户端在成功的 UDP 路径上建立 QUIC 连接，核验证书和设备凭据。业务流量不经过消息通道。

给消息通道实现 `SignalChannel`。`send` 每次发送一条完整的 `Vec<u8>` 消息，`recv` 每次返回一条完整消息。若底层是字节流，应用需要自行分帧，并将这些消息与其他业务消息分开。通道必须先认证对端并保护消息的机密性，不要记录原始消息。

## 服务端处理请求

在运行中的 `RunningServer` 上创建应答器，复用服务端的 UDP 套接字。下面的片段假定已有 `server`、`identity`、`stun_servers` 和 `channel`。应答器要跨请求保留，不能每收到一次请求就重建。

```rust
use hy_link::signaling::SignalChannel;

let responder = server.signal_responder(identity.device_id(), stun_servers);
// 收到一条已认证的 offer 后：
let answer = responder.handle_offer(&offer_bytes).await?;
channel.send(answer).await?;
```

## 客户端只尝试信令路径

```rust
use hy_link::signaling::{connect_via, SignalChannel, SignalConnect};
use hy_link::{Connected, LinkError, Target};
use std::time::Duration;

async fn dial<C: SignalChannel>(target: &Target, channel: &C, id: String)
    -> Result<Connected, LinkError>
{
    let opts = SignalConnect {
        my_device_id: id,
        answer_timeout: Duration::from_secs(10),
    };
    connect_via(target, channel, &opts).await
}
```

`id` 是服务端认识的客户端设备 ID。若想同时尝试直连和 Realms，把最后一行改为 `hy_link::signaling::connect_auto(target, channel, &opts, hy_link::RouteMode::Auto).await`。成功后通过 `conn.route.kind` 确认是否为 `signaling`。

## 为什么请求会被拒绝？

| 错误 | 处理 |
| --- | --- |
| `WrongDevice` / `Mismatch` | 检查收发设备 ID 和消息路由，避免把另一台设备的响应交给当前连接。 |
| `Stale` | 核对两端时间；请求时间偏差超过 60 秒会被拒绝。 |
| `Replay` | 同一会话已处理。重试要重新发起连接，不要重发旧消息。 |
| `Timeout` | 在应答时限内没收到匹配的回答。先检查消息分发，再检查 UDP 打洞。 |

函数借用原通道。失败后应用仍能通过它通信，不需要因为一次打洞超时就断开已有会话。
