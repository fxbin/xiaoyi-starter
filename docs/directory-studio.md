# 八语建站与 Lite 目录运营台

目录前台是静态页面。运营台是母工程的本机工具。它只编辑指定的 Lite 站，不会自行构建、部署或提交收录。

## 先建一个可操作的目录

在母工程根目录运行以下命令。示例包含三个资源、一个有序专题及八种语言的介绍。已有 Lite 站先备份数据，并核对模板是否已支持专题。

```sh
pnpm create:site --config examples/directory-eight.json --data examples/curated-data.json --target ../my-directory --plan
pnpm create:site --config examples/directory-eight.json --data examples/curated-data.json --target ../my-directory
pnpm directory:studio --target ../my-directory
```

打开终端输出的回环网址。Ctrl+C 停止服务。只有本机可信用户应能访问运营台。请勿映射到公网。可用 `--port 4289` 固定端口。

## 选择语言

| 目标 | 配置 |
| --- | --- |
| 目录和专题 | [directory-eight.json](../examples/directory-eight.json) 配合 [curated-data.json](../examples/curated-data.json) |
| 知识库 | [wiki-eight.json](../examples/wiki-eight.json) 配合 [正文翻译指南](../templates/wiki/docs/content-guide.md) |
| 浏览器工具 | [tool-eight.json](../examples/tool-eight.json) |

`site.defaultLocale` 使用根路径。`site.supportedLocales` 控制实际路由，也可在创建时用 `--locales en,zh-CN,ja` 选择子集。内置界面提供英语、简体中文、日语、韩语、德语、西班牙语、法语和巴西葡萄牙语，对应 `en,zh-CN,ja,ko,de,es,fr,pt-BR`。

单语不显示切换器，两到三种语言显示链接，四种以上使用可关闭的菜单。切换时保留同一页面路径。定制品牌、首页、隐私说明和 SEO 在 `locales` 中填写。目录正文按条目提供译文，未提供时显示原文。分类和标签来自数据。Wiki 文章、行业扩展及第三方组件需单独准备译文。SaaS 沿用上游机制。

## 从投稿到收录

1. **收件**。在站点配置的 `directory.submitUrl` 和 `directory.reportIssueUrl` 设置外部 HTTPS 表单或 `mailto:`。纠错网址可带 `{id}` 和 `{title}`。未配置时入口隐藏。外部投稿由运营者手动录入，不会自动进入队列。
2. **导入**。输入网址，点击“读取网页”（实验性），或直接填写。请求只接受 HTTPS 域名、默认端口、公开 IPv4，拒绝跳转。最多读取 HTML 开头 256 KiB，不执行脚本。若网站需要登录、使用动态渲染或 DNS 返回保留地址，改用“从 HTML 源码提取”，只粘贴无敏感内容的 head 片段。
3. **编辑**。核对标题、固定 ID、简介、分类、标签和使用提示。可逐项填写或修改译文。在“纠错与更新”选取已收录的通用资源。修订保留 ID，并按未实测处理。技能卡片须在原数据源维护。
4. **审核**。保存待审，只写 `docs/internal/directory-review.json`。再次编辑要重新保存。退回只留下审核记录。批准后才更新 `src/data/items.json`。如果其他窗口改过数据，刷新后重新核对。
5. **专题**。输入小写短横线形式的固定 ID，按目标顺序勾选成员并审核。专题地址为 `/collections/<slug>/`。详情页优先推荐同专题条目，再按共同标签和分类排序。
6. **验收**。在目标站执行下列命令。构建后重新加载预览。正式发布前检查授权、品牌、域名、联系地址、正文翻译、索引选项和构建警告。

```sh
cd ../my-directory
pnpm install --frozen-lockfile
pnpm verify:local
pnpm preview
```

## 可选的本机 AI 草稿（实验性）

默认不连接模型。仅在已有本机 Ollama 和本地模型时，从母工程执行以下命令。先把环境变量 `LOCAL_MODEL` 设为本机实际模型名。

```sh
pnpm directory:studio --target ../my-directory --model "$LOCAL_MODEL"
```

点击“AI 生成草稿”后，工具将标题、简介、使用提示及语言列表发送到 `127.0.0.1:11434/api/generate`。只接收分类、标签和译文。使用前核对本机服务及模型配置，勿填写私人资料。手动检查所有语言后再批准。模型不可用时仍可手动编辑。
