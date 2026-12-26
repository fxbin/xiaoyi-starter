# 目录数据格式说明 (`src/data/items.json`)

Lite 模板只消费本文件中的元数据字段，**不会执行技能，也不会镜像外部原文**。

默认生成六条示例。用 `--data` 或配置项 `dataSource.localPath` 指定 JSON，命令行路径优先。相对路径以命令执行目录为准。若指定 `--sample-only`，忽略所有文件输入。导入的条目会写入公开页面，使用前请确认其授权与隐私范围。

## 顶层结构

```json
{
  "asOf": "2026-12-20",
  "count": 24,
  "isSampleDataset": false,
  "originLabel": "Local JSON import (24 entries)",
  "items": [ ... ]
}
```

## 单条条目字段（`items[]`）

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 全局唯一标识（如 `anthropics/skills/skills/pdf`），用于区分同名条目 |
| `slug` | 是 | 由 `id` 派生的唯一 URL 片段，生成 `/skills/<slug>/` |
| `name` | 是 | 条目短名称（允许在不同仓库中重复） |
| `repository` | 是 | 来源仓库标识（如 `openai/skills`） |
| `path` | 是 | 仓库内相对路径 |
| `commit` | 否 | 固定版本提交哈希（无可靠来源时为 `null`） |
| `source` | 否 | 原作者/上游直链（必须为 `https://`；示例数据为 `null`） |
| `licenseSignal` | 是 | 许可信号（如 `Apache-2.0`、`MIT`、`review`、`sample`） |
| `licenseSource` | 否 | 许可文件链接 |
| `tested` | 是 | 布尔值；未实测必须保持 `false` |
| `ownerProject` | 是 | 是否属于自有项目 |
| `category` | 是 | 分类名称 |
| `categorySlug` | 是 | 分类 URL 片段，生成 `/categories/<categorySlug>/` |
| `title` | 是 | 面向任务结果的简短英文标题 |
| `summary` | 是 | 一两句任务说明 |
| `check` | 是 | 使用前建议核对的一件事 |
| `isSample` | 否 | 自制示例标记；不得把示例标成真实上游来源 |

## 替换数据步骤

1. 更新 `src/data/items.json`（确保每条 `id` 和 `slug` 唯一，未实测保持 `tested: false`）。
2. 执行 `pnpm test && pnpm build && pnpm deploy:check`。
3. 浏览 `/`、分类页和详情页核对条目数量、来源链接和 `Not yet tested` 状态。

## 通用资源输入

在建站参数 --data 指定的 JSON 的 items 里加入 `{"kind":"resource","id":"guide","title":"Guide","url":"https://docs.example/","category":"Reference","summary":"Documentation index","note":"Check the version first"}`。用实际 HTTPS 链接替换示意地址。生成时从网址取得域名和路径。沿用 /skills/ 地址以保留旧链接。按站替换原技能站的说明和标签。

## 多语言和专题

- 站点启用的语言写入 `site.supportedLocales`。默认语言读取条目原文，其他语言按语言代码查 `translations`。
- 条目可带 `"tags":["writing","markdown"]` 和 `"translations":{"zh-CN":{"title":"写作指南","summary":"对照语法示例。","check":"先查看版本。"}}`。标签进入搜索和相关推荐。
- 顶层 `collections` 是有序数组。每个专题使用唯一的小写短横线路径和已存在的条目 ID。按 `itemIds` 顺序展示。
- 详情优先推荐同一专题的条目，然后考虑共同标签和分类。最多展示三条，不重复当前条目。

```json
{
  "collections": [{
    "slug": "first-site",
    "title": "Build a site",
    "description": "Start a site and write a page.",
    "itemIds": ["guide"],
    "translations": {"zh-CN": {"title": "搭建网站", "description": "建立网站并编写页面。"}}
  }]
}
```

## 本机审核

在母工程运行 `pnpm directory:studio --target <本站目录>`。仅支持通用资源与专题。外部表单或邮件由运营者录入。批准只写入本地数据，不会发布。审核队列位于 `docs/internal/directory-review.json`。不要分发工作目录。
