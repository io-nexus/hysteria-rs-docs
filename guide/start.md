# 快速开始：本机回环

在一台电脑上启动一个回显服务，给客户端签发邀请，再通过 Hysteria 2 发出 1 MiB 随机数据。收到的数据与原文一致，说明配对、认证、目标授权和 TCP 转发都已打通。这个实验只用回环地址，不需要公网 IP、STUN 或 Realms。

## 准备命令行程序

本手册对应 `hysteria-rs 0.1.0`。请使用项目维护者提供的可执行文件，或在已有访问权限的 **程序源码** 根目录编译。文档仓库不包含程序，官方 Go 命令 `hysteria` 也不能代替它。

下面使用 Bash。源码构建需要 Rust、Cargo 和用于编译原生依赖的 C 工具链。把可执行文件所在目录加入每个终端的 `PATH`。

```bash
cargo build --locked --release -p hysteria-rs
export PATH="$PWD/target/release:$PATH"
hysteria-rs --version
```

## 终端一：启动回显服务

```bash
hysteria-rs echo-server --listen 127.0.0.1:19090
```

保持窗口打开。回显服务会把收到的字节原样发回。不要对数据库、SSH 或其他业务端口运行 `probe`，它会向目标写入随机数据。

## 终端二：创建身份并监听 UDP

在一个空的工作目录执行。终端三也要进入这个目录。实验状态与日常使用的配对信息分开保存。

```bash
umask 077
export HYSTERIA_RS_STATE_DIR="$PWD/demo-state"
hysteria-rs server init
hysteria-rs server add-device --name lab \
  --direct 127.0.0.1:14433 --allow 127.0.0.1:19090 \
  --out lab.invite
hysteria-rs server run --listen 127.0.0.1:14433 --no-realm
```

`add-device` 会写入 `lab.invite`，并在终端显示一行解锁口令。留给下一步使用，不要上传终端截图。看到 `serving device` 和 `127.0.0.1:14433` 后保持运行。

::: tip 为什么有两个端口？
`14433` 是客户端拨入的 UDP 端口，`19090` 是服务端代为访问的 TCP 目标。`--direct` 告诉客户端连接哪里；`--allow` 限制连上之后能访问什么。
:::

## 终端三：导入邀请并校验 {#probe}

用 Bash 隐藏输入，把口令经标准输入交给客户端。不要把口令写进命令行历史。

```bash
export HYSTERIA_RS_STATE_DIR="$PWD/demo-state"
read -rsp '邀请口令: ' pass; echo
printf '%s\n' "$pass" | hysteria-rs client import --invite lab.invite
unset pass
hysteria-rs client list
hysteria-rs client probe lab --route direct --remote 127.0.0.1:19090 --json
```

只应在 `read` 提示时输入口令。如果终端会把粘贴的多行文本当作输入，请分行执行。成功报告中应包含以下字段，实际还会列出地址、耗时和摘要：

```json
{ "ok": true, "route": "direct", "bytes": 1048576, "punch": null }
```

确认 `sha256_sent` 和 `sha256_received` 一致。`punch` 为空是正常现象：这次没有使用打洞。失败时从[连接故障排查](../network/troubleshooting.md)查起。

## 接下来做什么？

保留前两个终端，可以直接做[端口转发实验](./forward.md)。结束时分别按 `Ctrl+C` 停止前台服务。再次运行只需启动回显、用相同状态目录运行 `server run`，然后执行 `probe`，不必重复发邀请。

在两台电脑间使用时，`127.0.0.1` 不再代表同一台机器。请按[设备配对](./pairing.md)改用客户端能到达的 UDP 地址，或改为 [Realms](../network/realms.md)。
