# 连接故障排查

先分清是**连不上设备**，还是**连上后打不开目标**。`client list` 只读本地配对，`forwarding` 只说明监听成功。要验证完整路径，请在已授权的回显端口上运行 `probe`，或用真正的业务客户端访问转发端口。

## 缩小范围

1. 核对两边的状态目录。服务端用 `server show` 和 `server devices` 看身份与授权，客户端用 `client list` 核对配对。
2. 在服务端本机访问目标，确认它在监听，地址写法与允许列表一致。
3. 对[同一回显目标分开探测](./routes.md)，比较 `direct` 和 `realms`。`auto` 成功不能说明两条路都通。

## 按失败阶段定位 {#stages}

| 提示或阶段 | 先检查什么 |
| --- | --- |
| `no paired server` | 客户端状态目录或标签错误。重名时用 `client list` 第一列的服务端 ID。 |
| `no route configured` | 配对缺少指定模式的地址。核对 `direct` 列表和会合服务信息。 |
| `resolve` / `socket` | 地址能否解析、端口格式、地址族与本地绑定条件。 |
| `stun` | 是否允许出站 UDP 和返回流量，所选 STUN 服务是否响应。 |
| `rendezvous` | 服务端是否已注册，双方的会合服务、令牌与 Realm 是否一致，HTTPS 证书是否有效。 |
| `punch` | 双方取得地址但对端数据包未到。检查 UDP 策略、NAT 类型及同网回环能力。 |
| `quic` | 小包打洞成功不等于 QUIC 握手可用。检查路径 MTU、UDP 丢包和双方端口。 |
| `server certificate does not match` | 停止并核实服务端身份。不要自动接受新证书。 |
| `server rejected our credential` | 核对设备是否已撤销、邀请是否属于当前身份。换一条路径不能修复认证。 |
| `target not allowed` | 核对服务端目标列表与 `--remote`，不是 `--local` 或 `--direct`。 |

## 打洞很快，为什么建立连接仍然很慢？

查看 `punch.stun_ms`、`punch.rendezvous_ms`、`punch.punch_ms`，分别对应发现地址、会合和打洞。`connect_ms` 还包括握手与认证。若耗时集中在 STUN，先检查响应是否稳定，不要只调高 `--punch-timeout-secs`。该参数不能延长其他阶段的时限。

同一 NAT 下，使用主机候选地址可能成功，而仅靠公网映射会失败。`client probe --no-host-candidates` 可用来比较不发送本机候选地址的效果；这不是关闭所有内网路径的开关。

## 隧道里打洞能通，直连仍超时 {#gso}

先分开测试两条路径。eShell 的 `HY2 signaling` 表示通过 SSH 协调打洞，`HY2 direct` 才是直连。打洞可能使用不同的地址或端口；前者成功不能证明指定的 UDP 入口可达。

1. 检查实际监听地址、UDP 端口、允许的来源和回程路径。临时服务可用 [`--listen` 固定入口](../rust/ssh.md#restricted)。不要为排错而向整个公网开放端口。
2. 如果小包能通过、服务端已认证，但后续 UDP 数据成批丢失，保持地址、端口和测试负载不变，给测试服务加 `--gso off` 后再比较。旧版临时服务可能只支持 `--no-gso`；先查看对应子命令的 `--help`。关闭分段卸载可能增加 CPU 开销，不修改系统网卡设置。
3. `--gso auto` 只检查本机线索，如 CGNAT 或 Tailscale IPv6 监听地址、OpenWrt 标志、`tailscale0`、`tun0`、`wg0` 等接口。无关接口也可能触发关闭，远端隧道可能检测不到。它不是网络探测，也不能修复防火墙拦截。

若连接偶发被拒或进程提前退出，检查[连接上限和空闲退出](../cli/server.md#resources)。`--resource-stats` 的 `open` 包含握手中的连接，而 `authenticated` 才表示已认证连接。`server status --json` 的 `active_devices` 是有效授权数，不能用来判断在线人数。

## 怎样提供排错信息？

提供版本、所选模式、错误阶段和耗时即可。需要更多细节时，在命令前加 `--log hy_realm=debug`。报告中的 `peer`、`local_socket`、候选地址和设备标识可能暴露网络信息，请先脱敏。不要提交令牌、完整 URI、私钥、邀请、口令或导出的客户端配置。
