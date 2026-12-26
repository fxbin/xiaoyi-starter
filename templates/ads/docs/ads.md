# 内容页广告

Lite 和 Wiki 每站选一家。目录仅在技能详情尾部放一位，Wiki 仅在文章正文后放一位。首页、搜索、隐私和错误页不插入广告。只使用手动广告单元，关闭平台自动广告，避免在其他页面注入。

1. 在 site.config.json 打开 features.ads，填写 ads.provider。预览用 pnpm build 和 pnpm preview。预览显示占位，不请求广告商。
2. AdSense 用 adsense。填写 client（ca-pub- 加 16 位数字）和 slot（10 位数字）。[官方展示广告代码](https://support.google.com/adsense/answer/105516?hl=en)。正式构建合并根目录 ads.txt。初次审核可先在无广告站按[官方验证方式](https://support.google.com/adsense/answer/7584263?hl=en)验证站点。
3. Adsterra 用 adsterra。只支持 [Native Banner](https://adsterra.com/blog/turn-a-profit-with-native-banners/)。从本人账户 GET CODE 提取 HTTPS scriptUrl。脚本须为 /32位十六进制键/invoke.js，容器为 container- 加同一键。核对脚本域名与后台完全一致。sellers 仅填平台给出的 ads.txt 行。不要粘贴任意 HTML 或弹窗脚本。
4. 站点自行接入合适的同意管理平台。按[Google 的地区政策](https://support.google.com/adsense/answer/13554116?hl=en)核对认证 CMP 和 TCF。按 [许可桥接](experience.md) 创建 integrations/consent.js。用户可以从页尾重新打开偏好。回调只允许明确的 true。拒绝或撤回不得加载广告。脚本加载失败、无填充标记或 15 秒内无可见素材节点时收起广告位。\n5. 域名审核通过并复核隐私文案后设 ads.approved 为 true。配置正式 HTTPS 域名、production、noindex=false 和 allowIndexingInProduction=true。执行 pnpm build:live 和 pnpm deploy:check:live。授权发布后再核对实际域名、广告商状态、同意管理和展示。不要自行点击广告。
