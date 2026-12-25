export function ensureSupportedNodeVersion(rawVersion = process.versions.node) {
  const major = Number(String(rawVersion).split('.')[0])
  if (!Number.isInteger(major) || major < 24) {
    throw new Error(`Node.js >= 24.0.0 is required (current: v${rawVersion}).`)
  }
}
