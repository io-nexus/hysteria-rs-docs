# 通过 SSH 配对与临时建连

已有可信 SSH 连接时，应用可以在远端启动 `hysteria-rs`、取得只允许访问本机 SSH 端口的邀请，再用 QUIC 建立第二条 SSH 连接。**第一次登录仍要有可用的入口**。若只想在 eShell 里操作，直接看 [Hysteria 加速与 TCP 回退](https://eshell.io.nexus/eshell/hysteria)。

## 两条连接分别做什么？

```text
原 SSH → 非 PTY 的 exec 通道 → hysteria-rs server setup --json --temporary
       ← 加密邀请、实际 UDP 端口；随后可交换打洞消息
新 SSH → QUIC / UDP → 临时 hysteria-rs → 127.0.0.1:22 → sshd
```

原 SSH 负责启动程序、配对和交换候选地址，不转发新连接的终端数据。临时服务本身就能应答[应用信令](./signaling.md)，不需要独立的 eShell Server 或 Realms。两端仍需要可用的 UDP 路径。若已部署常驻服务，需要跨网络发现对端，可改用 [Realms](../network/realms.md)。

## 交换一行请求和一行响应

1. 核实原 SSH 主机密钥并完成用户认证。另开不分配 PTY 的 exec 通道执行[服务端命令](../cli/server.md#setup)，不要在交互 Shell 里模拟键入。标准错误与协议流分开，禁止记录原始收发内容。
2. 写一行 UTF-8 JSON `Setup`，读一行 `Ready`。每行以换行符结束，**不含换行符时小于 64 KiB**。建议使用 `hy_link::bootstrap::Session` 处理分帧。`Setup` 不接受未知字段。
3. 用本次口令打开 `Ready.sealed`，校验邀请并构造 `Target`。`Ready` 还包含 `v`、服务端程序 `version` 和 `udp_port`。临时模式返回实际监听端口，持久模式回传约定端口，不表示已经监听。

| `Setup` 字段 | 填写规则 |
| --- | --- |
| `v`、`name` | 版本填 `1`。设备标签为 1–256 个 UTF-8 字节。 |
| `ssh_port` | 非零，服务端本机的 sshd 端口，不是路由器映射的外部端口。授权目标固定为 `127.0.0.1:<ssh_port>`。 |
| `udp_port` | 常驻服务使用非零端口；临时模式可填 `0` 让系统分配。 |
| `direct_host` | 客户端能访问的主机名或 IP，不含协议、端口或 IPv6 方括号。只有身份已配置或本次新建 Realms 时才可填空字符串。 |
| `passphrase` | 每次用 `generate_passphrase()` 生成新的随机口令。去掉两端空白后至少 12 字节。不要放进命令行、终端历史或日志。 |
| `rendezvous`、`token` | 可一起省略。只在首次创建持久身份时一起提供 `realm://主机[:端口]` 和非空令牌。已有身份改用 `server set-rendezvous`。 |
| `stun` | 可选的 STUN 地址列表。打洞时可能向 STUN 服务发出请求并向对端提供候选地址。 |

## Rust 示例：保留临时控制通道 {#example}

沿用 [hy-link 依赖](./overview.md#选择依赖)。下面的函数接收已执行 `hysteria-rs server setup --json --temporary` 的双向字节流、直连地址和远端 sshd 端口。它返回控制通道和 QUIC 连接，调用方负责保留两者。

```rust
use hy_identity::{invite::generate_passphrase, Invite};
use hy_link::{
    bootstrap::{Session, Setup},
    signaling::{connect_auto, SignalConnect},
    Connected, RouteMode, Target,
};
use std::time::Duration;
use tokio::{io::{AsyncRead, AsyncWrite}, time::timeout};

pub async fn temporary<S>(
    stream: S, host: String, ssh_port: u16, stun: Vec<String>,
) -> Result<(Session<S>, Connected), Box<dyn std::error::Error>>
where
    S: AsyncRead + AsyncWrite + Unpin + Send,
{
    let control = Session::new(stream);
    let request = Setup {
        v: 1, name: "ssh-demo".into(), ssh_port, udp_port: 0,
        direct_host: host, passphrase: generate_passphrase(),
        rendezvous: None, token: None, stun,
    };
    let ready = timeout(Duration::from_secs(15), control.setup(&request)).await??;
    let invite = Invite::open(&ready.sealed, &request.passphrase)?;
    let target = Target::from_invite(&invite)?;
    let signal = SignalConnect {
        my_device_id: invite.client_device_id.ok_or("缺少客户端设备 ID")?,
        answer_timeout: Duration::from_secs(8),
    };
    let conn = connect_auto(&target, &control, &signal, RouteMode::Direct).await?;
    Ok((control, conn))
}
```

`connect_auto` 将 SSH 信令路径与 `RouteMode::Direct` 指定的直连路径并行尝试。`conn.route.kind` 显示胜出的路径；这里的 `Direct` 并不关闭信令，也不代表用普通 TCP 回退。

拿到 `(control, conn)` 后，用 `conn.client.tcp(&format!("127.0.0.1:{ssh_port}")).await?` 打开授权的字节流，交给 SSH 客户端进行新的握手和登录。**临时连接的主机密钥必须和原 SSH 一致**。不要把证书固定或 SSH 标识行当成 SSH 主机验证，也不要向 sshd 发送 `client probe` 的随机测试数据。

在最后一个使用者离开后关闭 QUIC，再调用 `control.shutdown().await?`，确保远端收到标准输入 EOF。错误或取消时也要关闭 exec 通道。提前丢弃它会结束临时服务，即便胜出的是 UDP 直连。临时邀请无需导入本地配对库。

## 长期使用：把配对与启动分开

- **新建或复用身份**：通过上述私有通道调用 `server setup --json`，明确填写固定 UDP 端口。用同一用户和状态目录另行启动 `hysteria-rs server run --listen 0.0.0.0:8443 --tcp-only`（示例端口 `8443`）。`--tcp-only` 限制业务目标，外层仍监听 UDP。只向需要访问的网络开放入口。
- **只配对已有服务**：调用 `server setup --json --existing`。找不到原身份时停止，不会自动初始化替代身份。两种持久模式在响应后都可关闭控制通道。
- **响应丢失或超时**：不要盲目重试。每次成功的请求都会创建新的设备授权。先用相同状态目录执行 `server status --json`、`server devices`，核对身份和授权，再决定是否撤销多余设备。服务是否运行要另查进程、监听和实际连接。

eShell 将常驻服务交给 Linux 用户级 systemd 管理。它在原 SSH 会话中完成配对和测试，下次连接才使用新设置。终端、SFTP、tmux 和端口转发仍由 SSH 提供，不需要为每种功能单独运行代理。
