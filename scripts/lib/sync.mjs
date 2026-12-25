import { createHash } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, posix, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STARTER_NAME, STARTER_VERSION, UPSTREAM_A7S } from './constants.mjs'

const ROOT_DIR = fileURLToPath(new URL('../../', import.meta.url))
const SHARED_DIR = join(ROOT_DIR, 'templates', 'shared')
const ALLOWED_DOT_DIRS = new Set(['.agents', '.github'])
const UNMANAGED_SHARED_FILES = new Set(['src/styles/design-tokens.css'])

export function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function isInsideDir(candidate, parent) {
  const rel = relative(parent, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

async function listManagedSharedFiles(dir = SHARED_DIR, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true })
  const results = []
  for (const entry of entries) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === 'dist-live' ||
      entry.name === '.DS_Store' ||
      entry.name === '.git' ||
      (entry.isDirectory() && entry.name.startsWith('.') && !ALLOWED_DOT_DIRS.has(entry.name)) ||
      entry.name.startsWith('.env') ||
      entry.name.startsWith('.dev.vars') ||
      entry.name.endsWith('.secrets.json')
    ) {
      continue
    }
    const rel = prefix ? posix.join(prefix, entry.name) : entry.name
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...(await listManagedSharedFiles(full, rel)))
    } else if (entry.isFile() && !UNMANAGED_SHARED_FILES.has(rel)) {
      results.push({ rel, full })
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel))
}

export async function readIfExists(path) {
  try {
    const info = await lstat(path)
    if (!info.isFile()) return null
    return await readFile(path)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

export async function syncOrPlanSite({ targetPath, apply = false }) {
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

  const starterJsonPath = join(physicalTarget, 'starter.json')
  const starterBuf = await readIfExists(starterJsonPath)
  if (!starterBuf) {
    throw new Error(`Target directory does not contain starter.json: ${physicalTarget}`)
  }

  const starter = JSON.parse(starterBuf.toString('utf8'))
  if (starter.generator === 'a7s-builder') {
    throw new Error(
      `This project (${physicalTarget}) is an A7s Builder-backed SaaS site (generator: "a7s-builder"). Do NOT run xiaoyi-starter sync:site on it. Upgrade SaaS core using upstream A7s Builder scripts/upgrade.mjs (see docs/xiaoyi-saas-guide.md).`,
    )
  }
  const baselineHashes =
    starter.managedFiles && typeof starter.managedFiles === 'object' ? starter.managedFiles : {}

  const currentFiles = await listManagedSharedFiles()
  const currentMap = new Map()
  for (const item of currentFiles) {
    const content = await readFile(item.full)
    currentMap.set(item.rel, { content, hash: sha256Hex(content) })
  }

  const unchanged = []
  const fastForward = []
  const conflict = []
  const localModified = []
  const removedInTemplate = []

  for (const [rel, current] of currentMap.entries()) {
    const targetBuf = await readIfExists(join(physicalTarget, rel))
    const targetHash = targetBuf ? sha256Hex(targetBuf) : null
    const baseHash = typeof baselineHashes[rel] === 'string' ? baselineHashes[rel] : null

    if (targetHash === current.hash) {
      unchanged.push(rel)
    } else if (targetHash === null) {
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
  if (apply && fastForward.length > 0) {
    const nextManaged = { ...baselineHashes }
    for (const entry of fastForward) {
      const dest = join(physicalTarget, entry.path)
      await mkdir(dirname(dest), { recursive: true })
      await writeFile(dest, currentMap.get(entry.path).content)
      nextManaged[entry.path] = entry.toHash
      applied.push(entry.path)
    }
    // Keep unchanged entries recorded at current hash too
    for (const rel of unchanged) {
      nextManaged[rel] = currentMap.get(rel).hash
    }
    const updatedStarter = {
      ...starter,
      generator: STARTER_NAME,
      xiaoyiStarterVersion: STARTER_VERSION,
      upstream: UPSTREAM_A7S,
      managedFiles: Object.fromEntries(
        Object.entries(nextManaged).sort(([a], [b]) => a.localeCompare(b)),
      ),
    }
    await writeFile(starterJsonPath, `${JSON.stringify(updatedStarter, null, 2)}\n`, 'utf8')
  }

  return {
    mode: apply ? 'apply' : 'plan',
    target: physicalTarget,
    fromVersion: starter.xiaoyiStarterVersion ?? 'unknown',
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
