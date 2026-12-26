# 协议依据与教学边界

每轮实验按当前条件在本地生成。地址、耗时、租期、端口和输出是教学示例。读者可以直接离线操作，以下链接仅供有网络时进一步查阅。

| 主题 | 参考资料 | 本实验如何简化 |
| --- | --- | --- |
| DNS 与渲染 | [RFC 1034](https://www.rfc-editor.org/rfc/rfc1034.html) · [MDN 浏览器工作原理](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work) | 合并部分分层查询和并发渲染步骤，使用示例记录和新连接 |
| IPv4 与 NAT | [RFC 3022](https://www.rfc-editor.org/rfc/rfc3022.html) · [RFC 5737](https://www.rfc-editor.org/rfc/rfc5737.html) | 家用出口采用端口映射，未模拟多层 NAT 或两个私网之间的额外路由 |
| TCP 与 UDP | [RFC 9293](https://www.rfc-editor.org/rfc/rfc9293.html) · [RFC 768](https://www.rfc-editor.org/rfc/rfc768.html) | TCP 按段等待确认，省略滑动窗口、延迟确认和大部分拥塞控制 |
| HTTP 与 TLS | [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html) · [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446.html) | 用 HTTP/1.1 与简化的 TLS 1.3 说明概念，以图标代表受保护内容 |
| 性能 | [RFC 6349](https://www.rfc-editor.org/rfc/rfc6349.html) | 采用自定义单流窗口、排队和丢包近似，具体公式在实验 05 的原理讲解中。没有实施 RFC 6349 的测试流程 |
| 虚拟网络与 SSH | [WireGuard 概念](https://www.wireguard.com/) · [OpenSSH 手册](https://man.openbsd.org/ssh.1) | 使用逻辑路径说明虚拟网络，SSH 指纹仅为示意代号 |
| DHCP 与 ARP | [RFC 2131](https://www.rfc-editor.org/rfc/rfc2131.html) · [RFC 826](https://www.rfc-editor.org/rfc/rfc826.html) | 展示首次租约和下一跳查询，未模拟续租、地址冲突及真实交换设备 |
| IPv6 与双栈 | [RFC 4861](https://www.rfc-editor.org/rfc/rfc4861.html) · [RFC 4862](https://www.rfc-editor.org/rfc/rfc4862.html) · [RFC 5952](https://www.rfc-editor.org/rfc/rfc5952.html) · [RFC 8305](https://www.rfc-editor.org/rfc/rfc8305.html) | 两种记录同时返回，先发 IPv6，延后 250 ms 尝试 IPv4。缩写练习只接受十六进制地址 |
| 分片与 MTU | [RFC 791](https://www.rfc-editor.org/rfc/rfc791.html) · [RFC 1191](https://www.rfc-editor.org/rfc/rfc1191.html) · [RFC 8200](https://www.rfc-editor.org/rfc/rfc8200.html) | 使用基本 IP 头和单个 UDP 数据报，IPv6 路由器不分片 |
| 路由与 TTL | [RFC 1812](https://www.rfc-editor.org/rfc/rfc1812.html) · [RFC 792](https://www.rfc-editor.org/rfc/rfc792.html) | 固定虚拟路径与路由表，每跳 TTL 减 1，允许返回 ICMP 差错 |
| 保存与备份 | [MDN localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) | 浏览器对本地文件的持久化行为可能不同，提供显式 JSON 导入和导出 |

实验 12 采用单一来源、一次入站检查、无反向代理的自有服务。示例中静默丢弃表现为超时，没有匹配监听表现为拒绝。真实故障不能仅凭这一个现象下结论。
