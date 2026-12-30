# 通过 SSH 配对与临时建连

已有可信 SSH 连接时，应用可以在远端启动 `hysteria-rs`、取得只允许访问本机 SSH 端口的邀请，再用 QUIC 建立第二条 SSH 连接。**第一次登录仍要有可用的入口**。若只想在 eShell 里操作，直接看 [Hysteria 加速与 TCP 回退](https://eshell.io.nexus/eshell/hysteria)。

## 两条连接分别做什么？

```text
原 SSH → 非 PTY 的 exec 通道 → hysteria-rs server setup --json --temporary
       ← 加密邀请、实际 UDP 端口；随后可交换打洞消息
新 SSH → QUIC / UDP → 临时 hysteria-rs → 127.0.0.1:22 → sshd
```

原 SSH 负责启动程序、配对和交换候选地址，不转发新连接的终端数据。临时服务本身就能应答[应用信令](./signaling.md)，不需要独立的 eShell Server 或 Realms。两端仍需要可用的 UDP 路径。若已部署常驻服务，需要跨网络发现对端，可改用 [Realms](../network/realms.md)。

## 小内存主机和固定 UDP 入口 {#restricted}

在 `hysteria-rs` 源码根目录运行 `cargo build --locked --profile ssh -p hysteria-rs`，本机构建产物是 `target/ssh/hysteria-rs`。这里的 `ssh` 是减小程序体积的 **Cargo 构建配置**，与下面的运行参数 `--profile minimal` 不同。选择与远端架构、系统库兼容的程序；远端不需要安装 Rust。

如果管理网只允许一个 UDP 端口，应用可在**已验证、非 PTY 的 SSH exec 通道**执行以下命令。将示例地址替换为该主机实际持有的管理地址，并只允许预期来源访问该端口：

```sh
hysteria-rs server setup --json --temporary --listen 192.0.2.10:8443 \
  --profile minimal --max-connections 2 --idle-exit-secs 90 --gso auto
```

这条命令仍需应用发送下一节的 `Setup`。`--listen` 只决定本地 UDP 绑定，不改变 SSH 目标或 `direct_host`。固定端口已被占用时，优先核对并复用原有连接，不要再启动第二个监听者。没有已认证连接时，示例中的进程最多空等 90 秒；正常关闭仍需发送 EOF。详见[资源档位与运行参数](../cli/server.md#resources)。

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

最后一个使用者离开后，先关闭 QUIC，再用 `control.shutdown().await?` 关闭写端，向远端发送 EOF。**写端关闭不代表远端已经清理完毕**。保留 SSH 控制连接，在有限时间内等待读端结束或远端命令退出，再释放连接。错误或取消时也要关闭 exec 通道。提前丢弃它会结束临时服务，即便胜出的是 UDP 直连。临时邀请无需导入本地配对库。

## 长期使用：把配对与启动分开

- **新建或复用身份**：通过上述私有通道调用 `server setup --json`，明确填写固定 UDP 端口。用同一用户和状态目录另行启动 `hysteria-rs server run --listen 0.0.0.0:8443 --tcp-only`（示例端口 `8443`）。`--tcp-only` 限制业务目标，外层仍监听 UDP。只向需要访问的网络开放入口。
- **只配对已有服务**：调用 `server setup --json --existing`。找不到原身份时停止，不会自动初始化替代身份。两种持久模式在响应后都可关闭控制通道。
- **响应丢失或超时**：不要盲目重试。每次成功的请求都会创建新的设备授权。先用相同状态目录执行 `server status --json`、`server devices`，核对身份和授权，再决定是否撤销多余设备。服务是否运行要另查进程、监听和实际连接。

## eShell 如何选择服务端 {#eshell}

未预配对时，[智能连接](https://eshell.io.nexus/eshell/hysteria#smart)先经 SSH 检查身份和资源，匹配已有配对时复用授权。首次启用临时服务需要确认，常驻安装需要二次确认。智能连接成功后在同一标签重新验证 SSH；从已登录标签手动试用则新开标签。终端、SFTP、tmux 和端口转发仍由 SSH 提供。

- [使用跳板机](https://eshell.io.nexus/eshell/hysteria#jump)时，默认不绕过跳板。若加速跳板机，授权目标是跳板机本机的 SSH 端口，后续经 SSH 转发到内网目标。只有明确选择加速目标时，QUIC 才直接到目标主机。
- 常驻服务可由 Linux 用户级 systemd 管理，或由已登录 root 的 OpenWrt/Kwrt 使用 procd 管理。macOS 支持状态检查和临时启动，不安装常驻服务。
- [Hysteria 设备](https://eshell.io.nexus/eshell/hysteria#devices)可查看设备 ID、证书指纹和关联会话。移除本地配对不是撤销远端授权；要撤销请在对应服务端核对客户端 ID 后使用 [`server revoke`](../guide/pairing.md#revoke)。
