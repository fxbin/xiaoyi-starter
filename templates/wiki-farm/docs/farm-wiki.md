# 模拟经营 Wiki 换站指南

Honeybrook 是虚构的英文农场示例。示例数字单位 g 是游戏金币。版本号、村民、生日与价格都为演示设置。

## 选用条件

选择 examples/wiki-farm.json 可生成 wiki.profile=farm 的独立站。适用于固定季长、单季作物、单次一件产出的种植系统。若核心是合成与材料追踪，改用 wiki.profile=game。已有站只改配置不会更换整套组件。

## 换站清单

1. 记录目标游戏、版本、平台、种植条件和官方或实测来源。检查不同平台的成长与价格规则。更换 site.config.json 内的品牌、网址、SEO、搜索与首页文案。
2. 替换 public/honeybrook.webp 和 public/almanac.webp。首图左侧给标题留白。图集为 4 × 4，索引从左上角 0 到右下角 15。更换作物和人物时核对每个图标，保留文本标签。
3. 在 content/farm.json 写入 patch、source、days、seasons。days 为 1 至 56 的整数。每个作物和村民的键都须对应 content/articles 下同 slug 的文章。以数字字段为计算依据。核对标题、别名、说明和双向链接。勿只改文章里的数值。
4. 作物填写 season、icon、grow、again、seed、sell。grow 是首收所需完整天数，again 是再生间隔，0 表示收割后移除。seed 是单颗种子价格，sell 是单件售价。村民填写 season、day、icon 和 loves 数组。每个礼物都指向一条作物记录。
5. 如有跨季、品质、多件产出、温室、加速或节庆禁种规则，先扩展 src/lib/harvest.ts 和 tests/farm.test.mjs，再修改界面。当前算法不含这些条件。专属文案为英语，其他语言需同步翻译专属控件和条目。
6. 替换样稿，核实来源后才改 sample 为 false。正式构建会拒绝演示标记；非演示资料需要 HTTPS 来源。校验不能证明来源真实、版本正确或素材可用。每次版本更新实际跑一遍游戏，对照播种、首收、末收和送礼。

## 计算与验收

播种日记为第零天。首收日 = 播种日 + grow。可以在季末最后一天收获。再生作物只买一颗种子。开启补种时，一次性作物在收获当天重新播种，只计算本季能成熟的轮次。来不及成熟的计划不下种，显示 Too late。单格净额 = 收获次数 × 单件售价 − 用种数量 × 种子价格。默认售出全部收成，不计劳动力、工具和送礼消耗。

示例春季第 5 天种草莓，收获日为 12、16、20、24、28，净额 160g。胡萝卜同日补种净额为 90g，关闭补种为 18g。第 24 天播种胡萝卜还有一收，第 25 天已晚。冬季地块休耕，仍可查询礼物。

使用 pnpm build、pnpm test、pnpm launch:check、pnpm budget:check、pnpm security:scan 和 pnpm ux:check。换数据后更新 scripts/ux-check.mjs 中的 farming 用例。日历选择保存在当前网址，可刷新恢复。禁用脚本时可从静态表格查价格、成长天数和村民喜好。

非商业预览构建后运行 pnpm wiki:offline。脚本在 docs/internal 新建离线目录。整体复制该目录，打开 index.html 验证。只交付审核过的预览文件。上线应走正式构建，禁止部署离线副本。
