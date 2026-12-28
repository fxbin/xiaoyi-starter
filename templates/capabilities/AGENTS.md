# capabilities/
> L2 | Parent: ../AGENTS.md

- access.ts 让生成站的服务端从 A7s 会话或恢复码核实主体。
- analytics.mjs 自定义入口在生产同源和同意校验后发送固定事件。
- auth.sql 保存非商业匿名凭据摘要和到期时间。
- check-files.mjs 在本地浏览器核验所选文件格式。
- csv.mjs 通过 Papa Parse 读取 UTF-8 表格并防止公式执行。
- entitlements.sql 在无支付模式记录限时授权。
- files.mjs 校验输入上限并调用已选择的浏览器编解码器。
- guide.md 随站下发接入、隐私、凭据和检查说明。
- pdf.mjs 用本机字体和 pdf-lib 输出横向分页 PDF。
- seo-task.mjs 创建任务卡并核对证据、交付路径与重复意图。
- services.mjs 隔离主体数据。由站内后端或匿名会话提供身份。
- storage.sql 为独立 D1 绑定创建按主体隔离的表。
- verify-identity.mjs 通过 A7s 站内模拟账本核对身份、支付与退款。
- verify.mjs 依据能力清单检查站内接口，再运行固定验收命令。
- xlsx.mjs 用 fflate 和浏览器 XML 接口读写单表文本。

[PROTOCOL]: Update this header on change, then check AGENTS.md
