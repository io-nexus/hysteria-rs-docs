# 客户端命令与探测报告

`hysteria-rs client` 在本机管理配对并发起连接。下文的 `<设备>` 是 `client list` 显示的服务端 ID 或唯一标签，尖括号不需要输入。客户端和服务端共用[全局选项](./server.md)。

## 管理配对

```text
hysteria-rs client import --invite <邀请文件> [--allow-cert-change]
hysteria-rs client add-official --label <标签> --pin <证书指纹>
hysteria-rs client list
hysteria-rs client remove <设备>
```

`import` 先读取 `HYSTERIA_RS_INVITE_PASSPHRASE`，未设置时从标准输入读取。`New` 表示首次配对，`Updated` 表示同一身份和证书下更新了配对。只有确认[证书更换](../guide/pairing.md)才可显式接受新指纹。

`add-official` 读取 `HYSTERIA_RS_REALM_URI` 和 `HYSTERIA_RS_AUTH`，缺少的值会从标准输入读取。它用于[官方 Realms 服务端](../network/interop.md)。`remove` 只删除本机记录。

## 转发 TCP

```text
hysteria-rs client forward <设备> --local <IP:端口> --remote <主机:端口>
                           [--route auto|direct|realms]
```

`--local` 是客户端的 TCP 监听地址，`--remote` 从服务端的网络访问。`forward` 不是 UDP 端口转发器。需要 UDP 会话时，参见 [Rust 接口](../rust/transport.md)。

## 探测回显目标

```text
hysteria-rs client probe <设备> --remote <主机:端口> [--route auto|direct|realms]
                         [--bytes <字节数>] [--stun <主机:端口>] [--json]
                         [--punch-timeout-secs <秒>] [--no-host-candidates]
```

`probe` 默认发送 1,048,576 字节随机数据并完整读回，在内存里校验 SHA-256。只能对已获授权的 TCP 回显端口使用。不要把 `--bytes` 设置成大文件的大小，它不是流式文件传输命令。

`--route` 默认是 `auto`。`--stun` 只为本次探测覆盖配对中的 STUN 列表；`--punch-timeout-secs` 调整打洞超时，默认 10 秒。这两个参数不改变已保存的配对。

## 读懂 JSON 报告 {#report}

| 字段 | 含义 |
| --- | --- |
| `ok`、`bytes` | 校验是否一致、发送样本的字节数；不是双向流量总和。 |
| `route`、`peer`、`local_socket` | 成功的路径、实际对端和本地 UDP 套接字地址。 |
| `connect_ms` | 选路直到认证完成的耗时，单位毫秒。 |
| `transfer_ms` | 打开目标流、发送和读回等步骤的耗时，不等于单向传输时间。 |
| `sha256_sent`、`sha256_received` | 原始数据和回显结果的摘要。 |
| `fallback_from` | 最终路径成功前已报告的失败尝试。 |
| `punch` | 直连为 `null`。Realms 会显示两端候选地址、首个包类型和各阶段耗时。 |

脚本应先检查退出状态，再解析输出。连接阶段失败时可收到含 `ok: false` 和 `error` 的对象；配对读取或目标连接失败时可能只有标准错误，不能假设总有 JSON。详见[排错表](../network/troubleshooting.md#stages)。
