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

## 运行服务

```text
hysteria-rs server run [--listen <IP:端口>] [--no-realm]
                       [--stun <主机:端口>] [--no-host-candidates]
                       [--heartbeat-secs <秒>] [--allow <目标>] [--obfs-file <文件>]
```

| 选项 | 说明 |
| --- | --- |
| `--listen` | 默认 `0.0.0.0:0`，IPv4 所有接口、系统分配端口。直连建议明确指定地址和固定 UDP 端口。 |
| `--no-realm` | 此次运行不向会合服务注册，保留已保存的配置。 |
| `--stun` | 指定 STUN 服务，可重复；不指定使用内置列表。 |
| `--no-host-candidates` | 不发布主机候选地址，可能影响同一局域网内的连接。 |
| `--heartbeat-secs` | 覆盖心跳间隔，默认按会合服务返回的会话有效期计算。 |
| `--allow` | 共享密码模式下的服务端目标列表。设备模式应在签发时指定。 |
| `--obfs-file` | 从文件读取 Salamander 密钥；对应的客户端邀请也要使用相同设置。不能代替认证。 |

## 授权设备

```text
hysteria-rs server add-device --name <标签> --allow <目标> --out <文件>
                              [--direct <地址>] [--stun <地址>]
                              [--obfs-file <文件>] [--passphrase-from-env]
hysteria-rs server devices
hysteria-rs server allow <客户端ID> <目标>...
hysteria-rs server revoke <客户端ID>
```

`--direct`、`--stun` 与 `--allow` 可以重复。默认自动生成口令并打印到标准输出。自动化环境可用 `--passphrase-from-env` 从 `HYSTERIA_RS_INVITE_PASSPHRASE` 读取，避免收集含口令的输出。`--out` 会写入指定路径，请勿覆盖已有邀请。

`server export-official` 用于导出包含凭据的 YAML，见[与官方客户端互通](../network/interop.md)。

## 证书和身份维护

`server rotate-cert` 替换证书；`server reset` 创建新身份，原有配对全部失效。二者都需要额外的 `--yes` 确认。它们不是普通重启命令。操作前应停止服务、备份状态、确认能向所有客户端安全发放新邀请。

## 独立测试服务

- `hysteria-rs echo-server --listen 127.0.0.1:19090`：在同一端口启动 TCP 和 UDP 回显，用于受控测试。
- `hysteria-rs stun-server --listen 127.0.0.1:3478`：启动 STUN Binding 应答器。这里的回环地址仅供本机实验，无法发现其他网络上的公网映射。
