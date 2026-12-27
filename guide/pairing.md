# 设备配对与撤销

假设服务端的局域网地址是 `192.168.1.20`，它有一个只监听 `127.0.0.1:8080` 的 HTTP 服务。下面只给一台笔记本授权，不改变 HTTP 服务的监听范围。请把示例地址替换为自己的地址，并在独立于回环实验的状态目录操作。

## 签发设备邀请

在服务端运行。首次 `init` 创建持久身份、证书和 Realm 名称，不指定会合服务器时只提供直连。已有身份时再次 `init` 不会覆盖它。

```bash
umask 077
hysteria-rs server init
hysteria-rs server show
hysteria-rs server add-device --name laptop \
  --allow 127.0.0.1:8080 --direct 192.168.1.20:14433 \
  --out laptop.invite
hysteria-rs server run --listen 192.168.1.20:14433
```

`--allow` 的主机和端口按请求的目标匹配。即使 `localhost` 也解析为回环地址，允许 `127.0.0.1:8080` 并不等于允许 `localhost:8080`。为多个服务授权时重复 `--allow`，不要为了省事允许所有目标。

## 导入并确认身份

1. 通过可信渠道传递加密邀请，另用一个可信渠道传递解锁口令。不要把两者放在同一封邮件、工单或日志里。
2. 在客户端使用下列命令，按[快速开始](./start.md#probe)的方式输入口令。CLI 直接从标准输入读取时不主动隐藏终端回显。
3. 用 `client list` 核对服务端 ID、地址和证书指纹前缀。`laptop` 是此次邀请写入的配对标签。

```bash
read -rsp '邀请口令: ' pass; echo
printf '%s\n' "$pass" | hysteria-rs client import --invite laptop.invite
unset pass
hysteria-rs client list
```

随后可以[访问 HTTP 服务](./forward.md#http)。每台设备都应单独签发邀请。把同一个邀请导入多台设备，会让它们共用一个凭据，撤销时也会一起失效。

## 修改权限和撤销设备 {#revoke}

在服务端的另一个终端使用相同状态目录。`server devices` 列出的是**客户端 ID**，与 `client list` 里显示的服务端 ID 不同。

```bash
hysteria-rs server devices
read -rp '要修改的客户端 ID: ' id
hysteria-rs server allow "$id" 127.0.0.1:8080 127.0.0.1:8081
```

`allow` **替换**整张列表。要保留原来的 `8080`，必须把它一同列出。若设备丢失，先确认 ID，再执行：

```bash
hysteria-rs server revoke "$id"
hysteria-rs server devices
```

状态将变成 `REVOKED`。服务端拒绝该凭据的新连接，并在周期检查时断开已有连接，其他设备不受影响。客户端的 `client remove laptop` 只删除本地配对，不能撤销服务端授权。

## 更新邀请和证书

同一个服务端 ID、相同指纹的新邀请会更新本地配对。重新签发会创建新的客户端凭据，更新完成后别忘了撤销旧记录。备份状态目录时要把关联的私钥和凭据当作敏感数据保护；仅保存标签和服务器地址不能恢复身份。

如果提示证书变化，先停止连接，通过独立可信渠道向管理员核实新证书的 SHA-256 和邀请来源。只有确认管理员确实更换了证书，才在导入新邀请时加 `--allow-cert-change`。不要删除旧配对来绕过检查。
