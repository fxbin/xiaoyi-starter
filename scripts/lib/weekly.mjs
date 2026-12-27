/**
 * [INPUT]: GitHub 发布、差异清单、可选隔离演练、站点登记。
 * [OUTPUT]: 外部站点差异、生成站分层改动周报和本机 JSON 证据。
 * [POS]: 周期检查与发布解耦，联网失败也保留站点结果。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { checkRelease, releaseDiff } from './releases.mjs'
import { rehearse } from './rehearsal.mjs'
import { inventory, internal, saveLocal } from './sites.mjs'
import { STARTER_VERSION } from './constants.mjs'

function cell(s) {
  return String(s ?? '待验证').replace(/[|<>\r\n[\]`]/g, ' ')
}

export function renderReport({ at, release, diff, drill, sites, error }) {
  const lines = ['# XiaoYi Starter 维护周报', '', at + ' · 母工程 ' + STARTER_VERSION, '']
  if (release) {
    lines.push('锁定 ' + release.pinned.tag + ' · [官方发布 ' + release.latest.tag + '](' + release.latest.url + ')')
    if (release.status === 'current') lines.push('标签和提交均一致，保持当前版本。')
    else if (release.status === 'available') lines.push('有新版。先核对受影响的业务与升级预演，再决定是否切换。')
    else lines.push('发布记录和本机锁定不一致，停止自动演练并人工核对。')
  }
  if (diff) {
    lines.push('', '[查看上游差异](' + diff.compareUrl + ') · ' + diff.count + ' 个文件。' + diff.advice + '。')
    const names = { migrations: '迁移', payments: '交易', identity: '账号与权限', bridge: '桥接与构建', static: '静态站复用候选' }
    for (const [key, paths] of Object.entries(diff.groups)) {
      lines.push('- ' + names[key] + '涉及 ' + paths.length + ' 个路径 ' + paths.slice(0, 2).map(cell).join('、'))
    }
    lines.push('按路径初筛，分类有重叠。逐文件明细见同名 JSON。')
  }
  if (drill) lines.push('', '本地演练 ' + drill.from.tag + ' → ' + drill.to.tag + '。' + drill.recommendation,
    '需人工合并 ' + (drill.overlayManualMerge.join('、') || '无') + '。')
  else lines.push('', '本次未运行跨版本演练。')
  if (error) lines.push('', '**核对未完成** ' + cell(error))
  lines.push('', '## 站点与结果', '', '| 站点 | 模板 | 创建版 / 共享版 | A7s | 耗时（分） | 公共 / 站型 / 行业 / 站内 | 建议 |',
    '|---|---|---|---|---:|---|---|')
  for (const site of sites) {
    const ready = site.ready
    let advice = site.recommended
    if (diff?.count && site.a7s) advice += '，复核上游影响'
    if (diff?.groups.static.length && !site.a7s) advice += '，按需比对复用文件'
    lines.push('| ' + [site.name ?? site.target, site.profile ? site.template + '/' + site.profile : site.template, site.version ? site.version + ' / ' + site.sharedVersion : null,
      site.a7s ?? '—', ready ? (ready.seconds / 60).toFixed(1) : null,
      ready ? [ready.sharedFiles, ready.templateFiles, ready.profileFiles, ready.customFiles].map(n=>n ?? '待核').join(' / ') : null, advice].map(cell).join(' | ') + ' |')
  }
  lines.push('', '### 文件复核', '')
  for (const site of sites) {
    const label = cell(site.name ?? site.target)
    if(site.external){
      lines.push('- '+label+' · 外部版本 '+cell(site.revision)+' · '+site.files+' 项基线，'+site.custom.length+' 项变化')
      continue
    }
    if (!site.changes) {
      lines.push('- ' + label + ' · ' + cell(site.error))
      continue
    }
    const { fastForward, conflict, localModified, conflictPaths, removedPaths } = site.changes
    lines.push('- ' + label + ' 可更新 ' + fastForward + '，当前受管文件有本地改动 ' + localModified + '，冲突 ' + conflict +
      '，上游移除 ' + removedPaths.length + '。')
    for (const file of conflictPaths) lines.push('  - 先核对 ' + cell(file))
  }
  lines.push('', '## 上线反馈', '', '下表只列每站最近一次有证据的区间。未导入的数据保留待验证。', '',
    '| 站点 | 区间 / 版本 | 搜索曝光 / 点击 | 完成任务用户 | 实付客户 / 退款单 | 广告展示 / 收入 | 反馈 |',
    '|---|---|---|---|---|---|---|')
  for (const site of sites) {
    const row = site.latest
    lines.push('| ' + [site.name ?? site.target, row ? row.start + ' 至 ' + row.end + ' / ' + row.revision : null,
      row?.search ? row.search.impressions + ' / ' + row.search.clicks : null, row?.usage?.completedUsers,
      row?.paid ? row.paid.customers + ' / ' + row.paid.refundedOrders : null,
      row?.ads ? [row.ads.provider,row.ads.impressions,'/',row.ads.revenueMicros/1e6,row.ads.currency].join(' ') : null,
      row?.feedback?.finding].map(cell).join(' | ') + ' |')
  }
  lines.push('', '来源为站主导入的生产汇总。当前站点配置不能证明部署情况。未更新版本锁，未部署。')
  return lines.join('\n') + '\n'
}

export async function weekly(options, storage = internal, check = checkRelease) {
  const at = new Date().toISOString()
  const report = { at, sites: await inventory(options.root, storage) }
  try {
    const release = check()
    report.release = release
    if (release.status === 'available') {
      report.diff = releaseDiff(release.pinned, release.latest, options.source)
      if (options['verify-new']) report.drill = await rehearse({
        from: release.pinned, to: release.latest, source: options.source,
      })
    } else if (release.status !== 'current') throw new Error('标签异常，停止候选验证')
  } catch (error) {
    report.error = error.message
  }
  const dir = join(storage, 'reports')
  const prefix = join(dir, at.replaceAll(':', '-'))
  await mkdir(dir, { recursive: true, mode: 0o700 })
  await saveLocal(prefix + '.json', report)
  await writeFile(prefix + '.md', renderReport(report), { mode: 0o600 })
  return { report: prefix + '.md', status: report.release?.status ?? 'unknown', sites: report.sites.length,
    changed: report.diff?.count, error: report.error }
}
