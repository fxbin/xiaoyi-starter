# Wiki 内容维护指南

本文档说明如何在本知识库站新增文章、维护双向链接与启用多语言内容覆盖。

## 1. 新增一篇文章

在 `content/articles/` 下新增 `.md` 文件（推荐用两位数字前缀控制阅读顺序，如 `07-faq.md`），顶部写 YAML Frontmatter：

```markdown
---
slug: faq
title: Frequently Asked Questions
section: Operations
sectionOrder: 3
order: 3
updated: 2026-12-25
summary: Concise summary (60–155 chars) used in cards, search index, and meta description.
tags: [faq, operations]
---

## First Heading

正文里可直接用 [[overview]] 或 [[deployment-and-rollback|部署指南]] 建立双向链接。
```

## 2. Frontmatter 字段说明

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `slug` | 是 | 全局唯一 URL 标识，仅使用小写字母、数字和连字符 |
| `title` | 是 | 页面标题（模板自动渲染为唯一 `<h1>`） |
| `section` | 是 | 左侧栏与分类页分组名称 |
| `sectionOrder` | 否 | 分组排序权重（数字越小越靠前，默认 99） |
| `order` | 否 | 分组内文章排序（默认 99） |
| `updated` | 否 | `YYYY-MM-DD` 更新日期，用于 RSS 与 `sitemap.xml` `lastmod` |
| `summary` | 是 | 摘要，同时用于卡片、搜索结果和 SEO description |
| `tags` | 否 | 标签数组，如 `[seo, geo]` |

## 3. 双向链接与断链保护

- 使用 `[[target-slug]]` 或 `[[target-slug|显示文字]]` 连接站内文章。
- 构建阶段自动校验所有 `[[...]]` 目标是否存在；找不到目标会直接报错，避免线上断链。
- 被引用的文章底部会自动生成 **Linked from** 反向链接列表。

## 4. 多语言内容覆盖

如果站点通过 `--locales en,zh-CN,ja` 启用了多语言：

1. 默认语言文章放在 `content/articles/*.md`。
2. 其他语言可在 `content/<locale>/articles/*.md` 放同名 `slug` 的翻译稿。
3. 尚未翻译的文章会诚实回退显示默认语言正文，同时界面导航、搜索与侧边栏保持目标语言。
