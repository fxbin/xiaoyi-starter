# commerce/
> L2 | Parent: ../AGENTS.md

- xy-checkout.ts 从站内策略选择渠道。通过唯一购买请求关联原单与差价单。
- xy-project.ts 维护匿名项目恢复码和内部短会话。只暴露项目范围的权益。
- project-page.ts 同源匿名购买页校验完整恢复码。下单前移除旧报价，失败后要求重新查权，限流时提示等待。
- schema.sql 生成独立应用迁移。保存占位、冷却和客户统计视图。
- catalog.example.json 固定虚构商品与差价。只供测试和配置参考。
- commerce.test.ts 在 SQLite 模拟回调、跨项目访问和失败重放。
- project.spec.ts 在本机模拟恢复码错误、限流、结账失败、重新查权、购买和补差。
- guide.md 下发站内配置、路由、验收、对账与升级流程。

[PROTOCOL]: Update this header on change, then check AGENTS.md
