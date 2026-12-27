# TCP 端口转发

`client forward` 在客户端监听 TCP。每次本地程序接入时，它会在已认证的 QUIC 连接上开一条新流，由服务端连接指定目标。

## 先转发回显端口

沿用[本机回环](./start.md)的终端三和 `lab` 配对：

```bash
hysteria-rs client forward lab --route direct \
  --local 127.0.0.1:19091 --remote 127.0.0.1:19090
```

另开终端执行下面的 Python 3 片段。收到 `hello` 就证明数据经过了本地监听和远端目标两个端口。

```python
import socket

with socket.create_connection(('127.0.0.1', 19091), timeout=5) as client:
    client.sendall(b'hello\n')
    print(client.makefile('rb').readline().decode().strip())
```

## 访问另一台机器上的 HTTP 服务 {#http}

沿用[局域网配对示例](./pairing.md)。先在服务端确认原服务可以访问：`curl -I http://127.0.0.1:8080/`。然后在客户端执行：

```bash
hysteria-rs client forward laptop \
  --local 127.0.0.1:18080 --remote 127.0.0.1:8080
```

在客户端的浏览器打开 `http://127.0.0.1:18080/`。如果服务要求特定的 Host、TLS 名称或登录凭据，端口转发不会替你改写这些信息。

| 地址 | 谁在使用 | 作用 |
| --- | --- | --- |
| `127.0.0.1:18080` | 客户端本机 | 浏览器访问的 TCP 入口 |
| `192.168.1.20:14433` | 两端之间 | 邀请里指定的 UDP 入口，承载 QUIC |
| `127.0.0.1:8080` | 服务端本机 | 服务端代为连接的 TCP 目标，必须得到授权 |

## 转发何时连接？

看到 `forwarding` 只代表本地端口绑定成功。第一个本地请求到来后才开始连接；看到 `connected via` 再确认路径。后续请求可复用存活的连接，连接关闭后，下一个请求会触发新连接。已经中断的 TCP 会话不会自动恢复。

按 `Ctrl+C` 停止监听，不会删除配对。默认建议只绑定本机回环地址；若向其他机器开放本地监听，它们可能借用你已获授权的访问能力。
