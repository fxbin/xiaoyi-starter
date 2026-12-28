/**
 * [INPUT]: 读取轻量站共享层、能力清单、选配商业模块或 A7s 叠加层基线。
 * [OUTPUT]: 提供 syncOrPlanSite，报告叠加层一致路径与差异并按需快进。
 * [POS]: 保留业务修改，禁止通过叠加同步改写 A7s 核心。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { commercialFiles, isInsideDir, listTemplateFiles, overlayFiles, sha256Hex, UNMANAGED_SHARED_FILES } from './template-files.mjs'
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compare } from './releases.mjs'
import { STARTER_NAME, STARTER_VERSION } from './constants.mjs'

const ROOT_DIR = fileURLToPath(new URL('../../', import.meta.url))
const SHARED_DIR = join(ROOT_DIR, 'templates', 'shared')

export async function readSiteFile(root, rel) {
  const path = join(root, rel)
  try {
    let parent = root
    for (const part of rel.split('/').slice(0, -1)) {
      parent = join(parent, part)
      if (!(await lstat(parent)).isDirectory()) throw new Error(`Unsafe sync directory: ${parent}`)
    }
    const info = await lstat(path)
    if (!info.isFile() || info.nlink !== 1) throw new Error(`Unsafe sync file: ${path}`)
    return await readFile(path)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

export async function syncOrPlanSite({ targetPath, apply = false, overlay = false }) {
  if (!targetPath) {
    throw new Error('Missing required flag: --target <path>')
  }

  const realRoot = await realpath(ROOT_DIR)
  const resolvedTarget = resolve(targetPath)
  const physicalTarget = await realpath(resolvedTarget)

  if (isInsideDir(physicalTarget, realRoot)) {
    throw new Error(
      `Refusing to sync inside the starter repository itself (${physicalTarget}). Pass a standalone generated site path.`,
    )
  }

  const manifestPath = join(physicalTarget, overlay ? 'xiaoyi.overlay.json' : 'starter.json')
  const starterBuf = await readSiteFile(physicalTarget, 'starter.json')
  if (!starterBuf) {
    throw new Error(`Target directory does not contain starter.json: ${physicalTarget}`)
  }

  const core = JSON.parse(starterBuf.toString('utf8'))
  const manifest = overlay ? await readSiteFile(physicalTarget, 'xiaoyi.overlay.json') : starterBuf
  if (!manifest) throw new Error('Missing xiaoyi.overlay.json')
  const starter = JSON.parse(manifest.toString('utf8'))
  if (!overlay && core.generator === 'a7s-builder') {
    throw new Error(
      `This project (${physicalTarget}) is an A7s Builder-backed SaaS site (generator: "a7s-builder"). Do NOT run xiaoyi-starter sync:site on it. Upgrade SaaS core using upstream A7s Builder scripts/upgrade.mjs (see docs/xiaoyi-saas-guide.md).`,
    )
  }
  const bare = starter.backend === 'a7s-builder' && starter.composition?.a7sCommerce === false &&
    Array.isArray(starter.a7sModules) && starter.a7sModules.length === 0
  if (overlay && (core.generator !== 'a7s-builder' || starter.overlay !== STARTER_NAME ||
    (!bare && starter.backend !== 'a7s-builder-commerce'))) throw new Error('Expected XiaoYi overlay on A7s Builder')
  const legacy = overlay && starter.managedFiles === undefined
  const baselineHashes = legacy ? {} : starter.managedFiles
  if (
    (!overlay && (core.generator !== STARTER_NAME || !['lite', 'wiki', 'tool', 'app'].includes(core.template))) ||
    !baselineHashes || typeof baselineHashes !== 'object' || Array.isArray(baselineHashes) ||
    (!legacy && !Object.keys(baselineHashes).length) ||
    !Object.values(baselineHashes).every((hash) => typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash))
  ) {
    throw new Error('Expected a XiaoYi static or overlay managedFiles baseline.')
  }

  const currentFiles = overlay ? overlayFiles(ROOT_DIR) : await listTemplateFiles(SHARED_DIR)
  const kit = overlay ? { modules: [], files: [] } : await commercialFiles(ROOT_DIR,
    JSON.parse(await readSiteFile(physicalTarget, 'site.config.json') ?? '{}'))
  const manual = kit.files.filter(item => item.manual).map(item => item.rel)
  const kitFiles = kit.files.filter(item => !item.manual)
  currentFiles.push(...kitFiles)
  const currentMap = new Map()
  for (const item of currentFiles) {
    if (UNMANAGED_SHARED_FILES.has(item.rel)) continue
    const content = await readFile(item.full)
    currentMap.set(item.rel, { module: item.module, content, hash: sha256Hex(content) })
  }

  const unchanged = []
  const fastForward = []
  const conflict = []
  const localModified = []
  const removedInTemplate = []

  for (const [rel, current] of currentMap.entries()) {
    const targetBuf = await readSiteFile(physicalTarget, rel)
    const targetHash = targetBuf ? sha256Hex(targetBuf) : null
    const baseHash = typeof baselineHashes[rel] === 'string' ? baselineHashes[rel] : null

    if (targetHash === current.hash) {
      unchanged.push(rel)
    } else if (current.module && !baseHash) {
      conflict.push({ path: rel, reason: 'module-no-baseline', localHash: targetHash, templateHash: current.hash })
    } else if (legacy || (overlay && !baseHash && starter.overlayFiles?.includes(rel))) {
      conflict.push({ path: rel, reason: 'legacy-no-baseline', localHash: targetHash, templateHash: current.hash })
    } else if (targetHash === null && !baseHash) {
      fastForward.push({ path: rel, reason: 'new-in-template', fromHash: null, toHash: current.hash })
    } else if (baseHash && targetHash === baseHash && baseHash !== current.hash) {
      fastForward.push({ path: rel, reason: 'template-updated', fromHash: baseHash, toHash: current.hash })
    } else if (baseHash && targetHash !== baseHash && baseHash === current.hash) {
      localModified.push({ path: rel, localHash: targetHash, templateHash: current.hash })
    } else {
      conflict.push({
        path: rel,
        reason: baseHash ? 'both-modified' : 'no-baseline-hash',
        baseHash,
        localHash: targetHash,
        templateHash: current.hash,
      })
    }
  }

  for (const rel of Object.keys(baselineHashes).sort()) {
    if (!currentMap.has(rel)) {
      removedInTemplate.push(rel)
    }
  }

  const applied = []
  const baselineUpdates = unchanged.filter(rel => baselineHashes[rel] !== currentMap.get(rel).hash)
  const complete = !conflict.length && !removedInTemplate.length
  const fromVersion = starter.sharedVersion ?? starter.xiaoyiStarterVersion ?? 'unknown'
  if (apply && compare(fromVersion, STARTER_VERSION) > 0) throw new Error('拒绝将较新的共享层降级')
  const modules = kit.modules.map(name => ({
    name, from: starter.moduleVersions?.[name] ?? null, to: STARTER_VERSION,
    customized: localModified.filter(item => currentMap.get(item.path)?.module === name).map(item => item.path),
  }))
  if (apply && modules.some(item => item.from && compare(item.from, STARTER_VERSION) > 0)) throw new Error('拒绝商业模块降级')
  const recordVersion = complete && (fromVersion !== STARTER_VERSION || modules.some(item => item.from !== item.to))
  if (apply && (fastForward.length || baselineUpdates.length || recordVersion)) {
    const nextManaged = { ...baselineHashes }
    for (const entry of fastForward) {
      if (currentMap.get(entry.path).module && !complete) continue
      const dest = join(physicalTarget, entry.path)
      await mkdir(dirname(dest), { recursive: true })
      const local = await readSiteFile(physicalTarget, entry.path)
      if ((local ? sha256Hex(local) : null) !== entry.fromHash) {
        throw new Error(`Sync target changed during apply: ${entry.path}`)
      }
      await writeFile(dest, currentMap.get(entry.path).content, { flag: local ? 'w' : 'wx' })
      nextManaged[entry.path] = entry.toHash
      applied.push(entry.path)
    }
    // Keep unchanged entries recorded at current hash too
    for (const rel of unchanged) {
      nextManaged[rel] = currentMap.get(rel).hash
    }
    const updatedStarter = {
      ...starter,
      ...(legacy ? { overlayFiles: [...new Set([...(starter.overlayFiles ?? []), ...currentMap.keys()])] } : {}),
      ...(complete && !overlay ? { moduleVersions: Object.fromEntries(modules.map(item => [item.name, item.to])) } : {}),
      ...(complete ? { sharedVersion: STARTER_VERSION } : {}),
      managedFiles: Object.fromEntries(
        Object.entries(nextManaged).sort(([a], [b]) => a.localeCompare(b)),
      ),
    }
    const check = await readSiteFile(physicalTarget, overlay ? 'xiaoyi.overlay.json' : 'starter.json')
    if (!check?.equals(manifest)) throw new Error('Site manifest changed during sync')
    await writeFile(manifestPath, `${JSON.stringify(updatedStarter, null, 2)}\n`, 'utf8')
  }

  return {
    mode: apply ? 'apply' : 'plan',
    target: physicalTarget,
    fromVersion,
    layer: overlay ? 'overlay' : 'shared',
    baselineUpdates,
    ...(overlay ? { unchangedPaths: unchanged } : {}),
    legacy,
    modules,
    manualReview: [...new Set([
      ...(overlay ? [...(bare ? [] : ['tests/e2e-commerce/vite.e2e.config.ts']), 'site.config.json', 'package.json'] :
        kit.modules.length ? [...manual, 'package.json', 'pnpm-lock.yaml', 'site.config.json'] : []),
      ...(starter.composition ? ['capabilities.json', ...starter.composition.artifacts, 'package.json'] : []),
      ...(starter.commerceServer ? ['commerce-server/xiaoyi.overlay.json'] : []),
      ...(overlay ? (starter.overlayFiles ?? []).filter(path=>/^(src\/commerce|app-migrations|tests\/e2e-commerce)\//.test(path)) : []),
    ])],
    toVersion: STARTER_VERSION,
    summary: {
      unchanged: unchanged.length,
      fastForward: fastForward.length,
      conflict: conflict.length,
      localModified: localModified.length,
      removedInTemplate: removedInTemplate.length,
      applied: applied.length,
    },
    fastForward,
    conflict,
    localModified,
    removedInTemplate,
    applied,
  }
}
