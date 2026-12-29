# 用 hy-link 建立连接

如果应用希望沿用 `hysteria-rs` 的配对、设备权限和选路，用 `hy-link`。如果应用已经有自己的身份和传输策略，可以直接使用 `hy2`、`hy-nat` 与 `hy-realm`，不必再运行外部命令。

## 选择依赖

| crate | 负责什么 |
| --- | --- |
| `hy-link` | 从配对记录构造目标、启动服务、选择路径、取消连接 |
| `hy-identity` | 持久身份、证书、设备授权、加密邀请与本地凭据引用 |
| `hy2` | QUIC 连接、HTTP/3 认证、TCP 流和 UDP 会话 |
| `hy-realm` | 会合客户端、注册和心跳、协调客户端与服务端打洞 |
| `hy-nat` | STUN、候选地址、UDP 打洞与套接字复用 |
| `hy2-proto` | 协议字段、消息编码与分片，不执行网络 I/O |
| `hysteria-rs` | 组合上述库的命令行程序 |

下面假设你已有程序源码访问权限，应用和 `hysteria-rs` 在同一级目录。把依赖写入应用的 `Cargo.toml`，不要从文档仓库引用：

```toml
[dependencies]
hy-link = { path = "../hysteria-rs/crates/hy-link" }
hy-identity = { path = "../hysteria-rs/crates/hy-identity" }
tokio = { version = "1", features = ["full"] }
```

## 从已有配对打开 TCP 流

把下面的程序保存为应用的 `src/main.rs`。先按[快速开始](../guide/start.md)创建配对并保留回显和服务端进程。运行 `cargo run -- <状态根目录> <服务端ID>`，把参数替换成实际值，第二个参数使用 `client list` 第一列，不能用标签代替。

```rust
use hy_identity::PairingStore;
use hy_link::{connect, RouteMode, Target};
use std::path::PathBuf;
use tokio::io::{AsyncReadExt, AsyncWriteExt};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    let root = PathBuf::from(args.next().ok_or("需要状态根目录")?);
    let id = args.next().ok_or("需要服务端 ID")?;
    let store = PairingStore::new(root.join("client"));
    let record = store.get(&id)?;
    let target = Target::from_pairing(&store, &record)?;
    let conn = connect(&target, RouteMode::Auto).await?;
    let mut stream = conn.client.tcp("127.0.0.1:19090").await?;
    stream.write_all(b"hello").await?;
    let mut reply = [0; 5];
    stream.read_exact(&mut reply).await?;
    assert_eq!(&reply, b"hello");
    println!("{}: hello", conn.route.kind);
    conn.client.close();
    Ok(())
}
```

`PairingStore` 接收的是 **client 子目录**，与命令行的状态根目录不同。`Target::from_pairing` 从本地凭据存储加载认证信息和证书指纹。不要将目标结构序列化到诊断报告。

## 在应用内启动服务端

下面是异步函数片段，`root` 是已执行过 `server init` 的状态根目录。先停止占用同一端口的 CLI 服务端，再由应用接管。保留句柄，退出时调用 `shutdown`。

```rust
use hy_identity::ServerIdentity;
use hy_link::{serve, ServeOptions};

async fn run_server(root: &std::path::Path) -> Result<(), Box<dyn std::error::Error>> {
    let identity = ServerIdentity::load(&root.join("server"))?;
    let opts = ServeOptions {
        listen: "127.0.0.1:14433".parse()?,
        realm: false,
        ..Default::default()
    };
    let server = serve(&identity, opts).await?;
    tokio::signal::ctrl_c().await?;
    server.shutdown().await;
    Ok(())
}
```

## 取消与重试

界面提供取消按钮时，用 `connect_until(&target, mode, cancel)`，其中 `cancel` 是完成后返回 `()` 的 Future。`LinkError::Network` 可逐项查看失败路径和阶段；`Trust` 与 `Unauthorized` 需要用户核实身份或授权，不能忽略。`Cancelled` 表示调用方已取消，不要立即自动重试。

如果已有认证过的消息通道，可以让它参与[候选地址交换](./signaling.md)。如果通道是 SSH exec，还可以[通过 SSH 配对与临时建连](./ssh.md)，不必先把邀请保存成文件。
