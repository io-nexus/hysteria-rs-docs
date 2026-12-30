# 服务端命令

`hysteria-rs server` 管理服务身份、设备授权与 UDP 监听。想直接跑通一组命令，先做[本机回环](../guide/start.md)。以下用法中尖括号表示必填值，方括号表示可选项，不要原样输入括号。

## 全局选项

| 参数 | 环境变量 | 说明 |
| --- | --- | --- |
| `--state-dir <目录>` | `HYSTERIA_RS_STATE_DIR` | 默认在当前用户的应用数据目录。显式指定的是根目录，程序会再创建 `server` 或 `client` 子目录。 |
| `--log <过滤器>` | `HYSTERIA_RS_LOG` | 默认 `info`。日志写到标准错误，便于单独读取 `probe --json`。 |
| `--help`、`--version` | 无 | 查看本机用法或程序版本。子命令后也可以追加 `--help`。 |

## 创建和查看身份

```text
hysteria-rs server init [--auth devices|password] [--cert-name <名称>]
                        [--rendezvous <地址>] [--rendezvous-token-file <文件>]
                        [--realm-name <名称>]
hysteria-rs server show [--reveal-realm]
hysteria-rs server set-rendezvous <地址> [--rendezvous-token-file <文件>]
```

- 默认 `devices` 为每台客户端分配独立凭据和目标列表，能[单独撤销](../guide/pairing.md#revoke)。`password` 让所有客户端共用密码和服务端的目标列表，不能单独撤销。
- `init` 不覆盖已有身份。要更新会合地址使用 `set-rendezvous`。令牌按文件、`HYSTERIA_RS_REALM_TOKEN`、标准输入的顺序读取。
- 默认随机生成 Realm 名称。一般不需要 `--reveal-realm`，不要分享完整输出。

## 通过 SSH 配对 {#setup}

```text
hysteria-rs server setup --json [--existing]
hysteria-rs server setup --json --temporary [--listen <IP:端口>] [运行参数]
hysteria-rs server status [--json]
```

`setup` 是应用接口，**不要在交互终端中粘贴凭据**。调用方通过已验证、保密、不分配 PTY 的通道向标准输入写一行 `Setup`，从标准输出读一行 `Ready`。每次成功配对都新增一台设备，只允许连接 `127.0.0.1:<ssh_port>`。要求 `devices` 认证，不适用于共享密码。详见 [SSH 请求字段与 Rust 示例](../rust/ssh.md)。

| 调用方式 | 服务端身份 | 谁负责监听 UDP |
| --- | --- | --- |
| `setup --json` | 首次创建或复用已有身份 | 另行运行 `server run`，使用同一状态目录和约定端口 |
| `setup --json --existing` | 只加载已有身份，缺失即失败 | 已有服务；不启动或重启它 |
| `setup --json --temporary` | 每次新建临时身份，不使用常驻配对库 | 本命令启动，收到标准输入 EOF 后退出 |

临时模式默认绑定 `0.0.0.0:<请求中的 udp_port>`，端口 `0` 由系统分配。`--listen` 覆盖绑定地址和端口，邀请使用请求中的 `direct_host` 和实际监听端口。地址必须属于本机；绑定失败不会自动改为监听所有接口。管理网受限时可[固定接口和端口](../rust/ssh.md#restricted)。

`status --json` 读取指定状态目录中的身份，返回协议版本 `v`、程序版本 `version`、`device_id`、证书指纹 `certificate`、`auth_mode`、`realm_configured` 和 `active_devices`。后者是未撤销的授权数量，不是在线连接数。**能读到身份不代表服务在运行**，也不代表 Realms 注册或 UDP 握手成功。

## 运行服务

```text
hysteria-rs server run [--listen <IP:端口>] [--no-realm] [--tcp-only]
                       [--stun <主机:端口>] [--no-host-candidates]
                       [--heartbeat-secs <秒>] [--allow <目标>] [--obfs-file <文件>]
                       [运行参数]
```

| 选项 | 说明 |
| --- | --- |
| `--listen` | 默认 `0.0.0.0:0`，IPv4 所有接口、系统分配端口。直连建议明确指定地址和固定 UDP 端口。 |
| `--no-realm` | 此次运行不向会合服务注册，保留已保存的配置。 |
| `--tcp-only` | 只转发 TCP 目标，关闭 UDP 业务转发。客户端到服务端的 QUIC 仍使用 UDP，不是改为 TCP 监听。 |
| `--stun` | 指定 STUN 服务，可重复；不指定使用内置列表。 |
| `--no-host-candidates` | 不发布主机候选地址，可能影响同一局域网内的连接。 |
| `--heartbeat-secs` | 覆盖心跳间隔，默认按会合服务返回的会话有效期计算。 |
| `--allow` | 共享密码模式下的服务端目标列表。设备模式应在签发时指定。 |
| `--obfs-file` | 从文件读取 Salamander 密钥；对应的客户端邀请也要使用相同设置。不能代替认证。 |

## 资源档位与运行参数 {#resources}

以下选项用于 `server run` 和 `server setup --json --temporary`，**不能加到只做持久配对的 `setup` 命令上**。本节对应 `84b2b2a`。旧版请分别检查 `server run --help` 和 `server setup --help`，必须限制资源时先确认程序支持对应选项。

例如，已有设备身份且只需在本机测试 SSH 转发时，先确认 UDP 8443 空闲，再在同一状态目录启动：

```sh
hysteria-rs server run --listen 127.0.0.1:8443 --no-realm --tcp-only \
  --profile light --max-connections 4 --gso auto --resource-stats
```

这个例子只接受本机连接。`--tcp-only` 不会把已有授权收窄到 SSH；要限制目的端口，应核对设备的允许列表。`--profile` 改变工作线程和单条 QUIC 连接的窗口，不自动设置连接数或退出时间。

| `--profile` | Tokio 工作线程 | 单流 / 整条连接接收窗口 | 发送窗口 | 入站双向流上限 |
| --- | --- | --- | --- | --- |
| `minimal` | 1 | 256 KiB / 1 MiB | 1 MiB | 8 |
| `light` | 2 | 1 MiB / 4 MiB | 4 MiB | 32 |
| `standard`（默认） | 运行时默认 | 8 MiB / 20 MiB | Quinn 默认 | 1024 |
| `performance` | 运行时默认 | 16 MiB / 64 MiB | 64 MiB | 2048 |

小窗口可降低高并发时的内存压力，也可能降低高延迟线路的吞吐。窗口不是预分配量或进程内存上限，工作线程数也不是进程总线程数。所有档位配对时仍需约 19 MiB 的 Argon2id 工作区。可先按每次 `minimal` 配对预留至少 48 MiB 可用内存，再另计内存盘上的程序、其他进程和并发负载。这是规划参考，不是 CLI 启动门槛；[eShell 的自动选档](https://eshell.io.nexus/eshell/hysteria#resources)会额外检查资源。

| 运行参数 | 默认与作用 |
| --- | --- |
| `--max-connections N` | 默认不另设上限。限制同时打开的 QUIC 连接，含握手中和正在关闭的连接；待处理的 Initial 队列也限制为 N。不是 SSH 标签数或流数。 |
| `--idle-exit-secs N` | 默认不按空闲时间退出。连续 N 秒没有**已认证连接**时退出。已认证连接即使没有输入也算在线；只有未完成的握手不能延长存活。 |
| `--gso auto\|on\|off` | 默认允许系统支持的 UDP 分段卸载（GSO），并非 `auto`。`auto` 依据本机隧道特征判断，`off` 禁用。`--no-gso` 等效于 `--gso off`，不可与 `--gso` 并用。见[隧道丢包排查](../network/troubleshooting.md#gso)。 |
| `--resource-stats` | 启动后及每 10 秒向标准错误写一行 `resources ` 加 JSON，报告档位、工作线程数、开放和已认证连接数、当前和峰值常驻内存（KiB）及总线程数。无法读取的 procfs 指标为 `null`。 |

两个数字上限均需正整数。临时服务启用空闲退出时，等待第一行请求也有时限，返回 `Ready` 后重新计时。收到标准输入 EOF 会立即开始退出，即使仍有客户端。`server run` 不依赖标准输入，若交给进程管理器常驻，不要误设会触发反复重启的空闲退出策略。

## 授权设备

```text
hysteria-rs server add-device --name <标签> --allow <目标> --out <文件>
                              [--direct <地址>] [--stun <地址>]
                              [--obfs-file <文件>] [--passphrase-from-env [--json]]
hysteria-rs server devices
hysteria-rs server allow <客户端ID> <目标>...
hysteria-rs server revoke <客户端ID>
```

`--direct`、`--stun` 与 `--allow` 可以重复。默认自动生成口令并打印到标准输出。自动化环境可用 `--passphrase-from-env` 从 `HYSTERIA_RS_INVITE_PASSPHRASE` 读取，避免收集含口令的输出。`--out` 会写入指定路径，请勿覆盖已有邀请。

`add-device --json` 要求同时使用 `--passphrase-from-env`。标准输出是只含 `v`、`device_id`、`client_device_id` 的回执，邀请仍写入 `--out`，不要把回执当成邀请。若不需要落盘邀请，只想授权远端的 SSH 端口，用 [setup](#setup)。

`server export-official` 用于导出包含凭据的 YAML，见[与官方客户端互通](../network/interop.md)。

## 证书和身份维护

`server rotate-cert` 替换证书；`server reset` 创建新身份，原有配对全部失效。二者都需要额外的 `--yes` 确认。它们不是普通重启命令。操作前应停止服务、备份状态、确认能向所有客户端安全发放新邀请。

## 独立测试服务

- `hysteria-rs echo-server --listen 127.0.0.1:19090`：在同一端口启动 TCP 和 UDP 回显，用于受控测试。
- `hysteria-rs stun-server --listen 127.0.0.1:3478`：启动 STUN Binding 应答器。这里的回环地址仅供本机实验，无法发现其他网络上的公网映射。
