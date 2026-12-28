#!/usr/bin/env node
/**
 * [INPUT]: 站点域名、验证文件及 sitemap 或 URL 清单。
 * [OUTPUT]: 预演或提交收录请求。
 * [POS]: 轻量站与 SaaS 共用 XML 链接提取。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 * Generic IndexNow URL submission script (https://www.indexnow.org/documentation).
 *
 * Usage:
 *   node submit-indexnow.mjs --host=example.com --dry-run
 *   node submit-indexnow.mjs --host=example.com
 *   node submit-indexnow.mjs --host=example.com --urls=/,/docs
 *   node submit-indexnow.mjs --host=example.com --urls=changed-urls.txt
 *   node submit-indexnow.mjs --host=example.com https://example.com/a https://example.com/b
 */

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const DEFAULT_ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS_PER_BATCH = 10_000;
const MAX_CHILD_SITEMAPS = 50;
const KEY_FILE_PATTERN = /^([0-9a-f]{32})\.txt$/i;
const KEY_VALUE_PATTERN = /^[0-9a-f]{32}$/i;
const DEFAULT_PUBLIC_CANDIDATES = [
  "public",
  "apps/web/public",
  "web/public",
  "static",
  "src/public",
  "site/public",
  "docs/public",
];

function parseCliArgs(argv) {
  const flags = {
    dryRun: false,
    skipLiveKeyCheck: false,
    transport: "auto",
  };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--") continue;
    if (token === "--help" || token === "-h") {
      flags.help = true;
      continue;
    }
    if (token === "--dry-run") {
      flags.dryRun = true;
      continue;
    }
    if (token === "--skip-live-key-check") {
      flags.skipLiveKeyCheck = true;
      continue;
    }
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      let key;
      let val;
      if (eqIdx !== -1) {
        key = token.slice(2, eqIdx);
        val = token.slice(eqIdx + 1);
      } else {
        key = token.slice(2);
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("-")) {
          throw new Error(`Missing value for flag --${key}`);
        }
        val = next;
        i++;
      }
      if (key === "host") flags.host = val;
      else if (key === "public-dir") flags.publicDir = val;
      else if (key === "endpoint") flags.endpoint = val;
      else if (key === "sitemap") flags.sitemap = val;
      else if (key === "urls") flags.urls = val;
      else if (key === "key") flags.key = val;
      else if (key === "key-location") flags.keyLocation = val;
      else if (key === "transport") flags.transport = val;
      else throw new Error(`Unknown flag: --${key}`);
      continue;
    }
    positional.push(token);
  }

  return { flags, positional };
}

function isDisallowedHostname(hostname) {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local")
  );
}

function resolveHost(flagHost, flagSitemap) {
  const rawHost = (flagHost ?? process.env.INDEXNOW_HOST ?? "").trim();
  const rawSitemap = (flagSitemap ?? "").trim();

  let candidate = rawHost;
  if (!candidate && rawSitemap) {
    let parsedSitemap;
    try {
      parsedSitemap = new URL(rawSitemap);
    } catch {
      throw new Error(`Invalid --sitemap URL: "${rawSitemap}".`);
    }
    candidate = parsedSitemap.host;
  }

  if (!candidate) {
    throw new Error(
      "Target host is required. Pass --host=<domain> (or set INDEXNOW_HOST, or pass --sitemap=<url>).",
    );
  }

  let parsed;
  try {
    parsed = /^https?:\/\//i.test(candidate)
      ? new URL(candidate)
      : new URL(`https://${candidate}`);
  } catch {
    throw new Error(`Invalid host "${candidate}".`);
  }

  if (!parsed.host || isDisallowedHostname(parsed.hostname)) {
    throw new Error(
      `Refusing non-public or local host "${parsed.host || candidate}". IndexNow only accepts public domains.`,
    );
  }

  return parsed.host;
}

function findKeyFilesInDir(dirPath) {
  if (!existsSync(dirPath)) return [];
  if (!statSync(dirPath).isDirectory()) return [];
  return readdirSync(dirPath)
    .filter((name) => KEY_FILE_PATTERN.test(name))
    .map((name) => ({
      filename: name,
      key: name.replace(/\.txt$/i, ""),
      keyFilePath: join(dirPath, name),
    }));
}

function verifyKeyFileContent(keyFilePath, expectedKey) {
  const fileContent = readFileSync(keyFilePath, "utf8").trim();
  if (fileContent !== expectedKey) {
    throw new Error(
      `Key file ${keyFilePath} content mismatch: expected "${expectedKey}", found "${fileContent}".`,
    );
  }
}

function resolveIndexNowKey(explicitKeyArg, explicitPublicDirArg) {
  const explicitKey = (explicitKeyArg ?? process.env.INDEXNOW_KEY ?? "").trim();
  const explicitPublicDirRaw = (explicitPublicDirArg ?? process.env.INDEXNOW_PUBLIC_DIR ?? "").trim();
  const cwd = process.cwd();

  const resolvedPublicDir = explicitPublicDirRaw ? resolve(cwd, explicitPublicDirRaw) : null;
  if (resolvedPublicDir && (!existsSync(resolvedPublicDir) || !statSync(resolvedPublicDir).isDirectory())) {
    throw new Error(`Public directory not found: ${resolvedPublicDir}`);
  }

  if (explicitKey) {
    if (!KEY_VALUE_PATTERN.test(explicitKey)) {
      throw new Error(
        `Invalid IndexNow key "${explicitKey}". Expected a 32-character hexadecimal string.`,
      );
    }

    const dirsToCheck = resolvedPublicDir
      ? [resolvedPublicDir]
      : DEFAULT_PUBLIC_CANDIDATES.map((rel) => resolve(cwd, rel)).filter((dir) => existsSync(dir));

    for (const dir of dirsToCheck) {
      const candidateFile = join(dir, `${explicitKey}.txt`);
      if (existsSync(candidateFile)) {
        verifyKeyFileContent(candidateFile, explicitKey);
        return { key: explicitKey, keyFilePath: candidateFile };
      }
    }
    return { key: explicitKey, keyFilePath: null };
  }

  if (resolvedPublicDir) {
    const matches = findKeyFilesInDir(resolvedPublicDir);
    if (matches.length !== 1) {
      throw new Error(
        `Expected exactly 1 IndexNow key file (<32-hex>.txt) in ${resolvedPublicDir}, found ${matches.length}.`,
      );
    }
    const match = matches[0];
    verifyKeyFileContent(match.keyFilePath, match.key);
    return { key: match.key, keyFilePath: match.keyFilePath };
  }

  const probedDirs = DEFAULT_PUBLIC_CANDIDATES.map((rel) => resolve(cwd, rel)).filter(
    (dir) => existsSync(dir) && statSync(dir).isDirectory(),
  );
  const allMatches = probedDirs.flatMap((dir) => findKeyFilesInDir(dir));

  if (allMatches.length === 1) {
    const match = allMatches[0];
    verifyKeyFileContent(match.keyFilePath, match.key);
    return { key: match.key, keyFilePath: match.keyFilePath };
  }

  const checkedList = DEFAULT_PUBLIC_CANDIDATES.join(", ");
  if (allMatches.length === 0) {
    throw new Error(
      `No IndexNow key file (<32-hex>.txt) found in probed directories (${checkedList}). Pass --public-dir=<path> or --key=<32-hex>.`,
    );
  }

  const foundList = allMatches.map((m) => m.keyFilePath).join(", ");
  throw new Error(
    `Expected exactly 1 IndexNow key file across probed directories (${checkedList}), found ${allMatches.length}: ${foundList}. Pass --public-dir=<path> or --key=<32-hex>.`,
  );
}

function execCurl({ method, url, headers = {}, body }) {
  const args = ["-sS", "--max-time", "60", "-X", method];
  for (const [headerName, headerValue] of Object.entries(headers)) {
    args.push("-H", `${headerName}: ${headerValue}`);
  }
  if (body !== undefined) {
    args.push("--data-binary", "@-");
  }
  args.push("-w", "\n%{http_code}", url);

  const stdout = execFileSync("curl", args, {
    input: body,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });

  const lastNewline = stdout.lastIndexOf("\n");
  if (lastNewline === -1) {
    throw new Error(`Unexpected curl output for ${url}`);
  }
  const text = stdout.slice(0, lastNewline);
  const status = Number(stdout.slice(lastNewline + 1).trim());
  if (!Number.isInteger(status) || status <= 0) {
    throw new Error(`Invalid HTTP status returned by curl for ${url}`);
  }
  return { status, text, transport: "curl" };
}

async function httpRequest({ method = "GET", url, headers = {}, body, transport = "auto" }) {
  new URL(url);

  if (transport === "curl") {
    return execCurl({ method, url, headers, body });
  }

  try {
    const res = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    return { status: res.status, text, transport: "fetch" };
  } catch (error) {
    if (transport === "fetch") {
      throw error;
    }
    return execCurl({ method, url, headers, body });
  }
}

function decodeXmlEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractLocEntries(xml) {
  const urls = [];
  const regex = /<loc>\s*([^<\s][^<]*?)\s*<\/loc>/gi;
  for (const match of xml.matchAll(regex)) {
    urls.push(decodeXmlEntities(match[1].trim()));
  }
  return urls;
}

function isSitemapIndex(xml) {
  return /<sitemapindex\b/i.test(xml);
}

async function fetchSitemapUrlsRecursive(entryUrl, transport) {
  const visited = new Set();
  const collectedUrls = [];
  const transportsUsed = new Set();
  let childCount = 0;

  async function visit(sitemapUrl, isChild) {
    if (visited.has(sitemapUrl)) return;
    if (isChild) {
      childCount++;
      if (childCount > MAX_CHILD_SITEMAPS) {
        throw new Error(
          `Exceeded maximum child sitemap limit (${MAX_CHILD_SITEMAPS}) while reading ${entryUrl}.`,
        );
      }
    }
    visited.add(sitemapUrl);

    const res = await httpRequest({
      method: "GET",
      url: sitemapUrl,
      headers: { Accept: "application/xml,text/xml;q=0.9,*/*;q=0.8" },
      transport,
    });
    if (res.status !== 200) {
      throw new Error(`Failed to fetch sitemap ${sitemapUrl}: HTTP ${res.status}`);
    }
    transportsUsed.add(res.transport);

    const locs = extractLocEntries(res.text);
    if (isSitemapIndex(res.text)) {
      for (const childUrl of locs) {
        await visit(childUrl, true);
      }
    } else {
      collectedUrls.push(...locs);
    }
  }

  await visit(entryUrl, false);
  return {
    rawUrls: collectedUrls,
    sitemapCount: visited.size,
    sourceTransport: [...transportsUsed].join(",") || "fetch",
  };
}

function normalizeAndFilterUrls(rawUrls, host) {
  const seen = new Set();
  const normalized = [];

  for (const entry of rawUrls) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const candidate = trimmed.startsWith("/") ? `https://${host}${trimmed}` : trimmed;
    let parsed;
    try {
      parsed = new URL(candidate);
    } catch {
      continue;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
    if (parsed.host !== host) continue;

    const finalUrl = parsed.toString();
    if (!seen.has(finalUrl)) {
      seen.add(finalUrl);
      normalized.push(finalUrl);
    }
  }

  return normalized;
}

function parseManualUrlInput(urlsArg, positional) {
  const raw = [];
  if (urlsArg) {
    const resolved = resolve(process.cwd(), urlsArg);
    if (existsSync(resolved) && statSync(resolved).isFile()) {
      const content = readFileSync(resolved, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith("#")) {
          raw.push(trimmed);
        }
      }
    } else {
      for (const item of urlsArg.split(",")) {
        if (item.trim()) raw.push(item.trim());
      }
    }
  }
  for (const item of positional) {
    if (item.trim()) raw.push(item.trim());
  }
  return raw;
}

function chunkArray(items, chunkSize) {
  const chunks = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

function printHelp() {
  console.log(
    [
      "Usage: node submit-indexnow.mjs --host=<domain> [options] [url ...]",
      "",
      "Options:",
      "  --host=<domain>              Target public host (or env INDEXNOW_HOST; inferred from --sitemap if set)",
      "  --public-dir=<path>          Static public directory containing <32-hex>.txt (or env INDEXNOW_PUBLIC_DIR)",
      "  --key=<32-hex>               IndexNow verification key (or env INDEXNOW_KEY; auto-detected if omitted)",
      "  --key-location=<url>         Public verification file URL (default: https://<host>/<key>.txt)",
      `  --endpoint=<url>             IndexNow API endpoint (default: ${DEFAULT_ENDPOINT})`,
      "  --sitemap=<url>              Sitemap XML URL (default: https://<host>/sitemap.xml)",
      "  --urls=<list-or-file>        Comma-separated URLs/paths or newline file path",
      "  --transport=auto|fetch|curl  HTTP transport mode (default: auto)",
      "  --skip-live-key-check        Skip fetching keyLocation before POST",
      "  --dry-run                    Validate key and parse URLs without POSTing to IndexNow",
      "  -h, --help                   Show this help message",
    ].join("\n"),
  );
}

async function main() {
  const { flags, positional } = parseCliArgs(process.argv.slice(2));
  if (flags.help) {
    printHelp();
    return;
  }

  if (!["auto", "fetch", "curl"].includes(flags.transport)) {
    throw new Error(`Unsupported --transport "${flags.transport}". Use auto, fetch, or curl.`);
  }

  const host = resolveHost(flags.host, flags.sitemap);
  const endpoint = (flags.endpoint ?? process.env.INDEXNOW_ENDPOINT ?? DEFAULT_ENDPOINT).trim();
  const sitemapUrl = (flags.sitemap || `https://${host}/sitemap.xml`).trim();
  const { key, keyFilePath } = resolveIndexNowKey(flags.key, flags.publicDir);
  const keyLocation = (
    flags.keyLocation ??
    process.env.INDEXNOW_KEY_LOCATION ??
    `https://${host}/${key}.txt`
  ).trim();

  let rawUrls;
  let source;
  let sourceTransport = "local";
  let sitemapCount = 0;

  if (flags.urls || positional.length > 0) {
    rawUrls = parseManualUrlInput(flags.urls, positional);
    source = "manual";
  } else {
    const sitemapResult = await fetchSitemapUrlsRecursive(sitemapUrl, flags.transport);
    rawUrls = sitemapResult.rawUrls;
    sitemapCount = sitemapResult.sitemapCount;
    source = sitemapUrl;
    sourceTransport = sitemapResult.sourceTransport;
  }

  const urlList = normalizeAndFilterUrls(rawUrls, host);
  if (urlList.length === 0) {
    throw new Error(`No valid URLs found for host "${host}" from source "${source}".`);
  }

  const chunks = chunkArray(urlList, MAX_URLS_PER_BATCH);

  if (flags.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          host,
          endpoint,
          keyLocation,
          localKeyFile: keyFilePath,
          source,
          ...(sitemapCount > 0 ? { sitemapCount } : {}),
          sourceTransport,
          totalUrls: urlList.length,
          batchCount: chunks.length,
          sampleUrls: urlList.slice(0, 5),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (!flags.skipLiveKeyCheck) {
    const keyRes = await httpRequest({
      method: "GET",
      url: keyLocation,
      headers: { Accept: "text/plain,*/*;q=0.8" },
      transport: flags.transport,
    });
    if (keyRes.status !== 200 || keyRes.text.trim() !== key) {
      throw new Error(
        `Live key check failed for ${keyLocation}: HTTP ${keyRes.status}, body="${keyRes.text.trim().slice(0, 120)}"`,
      );
    }
  }

  const batches = [];
  for (let idx = 0; idx < chunks.length; idx++) {
    const chunk = chunks[idx];
    const payload = JSON.stringify({
      host,
      key,
      keyLocation,
      urlList: chunk,
    });

    const postRes = await httpRequest({
      method: "POST",
      url: endpoint,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: payload,
      transport: flags.transport,
    });

    if (postRes.status !== 200 && postRes.status !== 202) {
      throw new Error(
        `IndexNow batch ${idx + 1}/${chunks.length} failed: HTTP ${postRes.status} — ${postRes.text}`,
      );
    }

    batches.push({
      batch: idx + 1,
      count: chunk.length,
      status: postRes.status,
      transport: postRes.transport,
      response: postRes.text.trim() || "(empty)",
    });
  }

  console.log(
    JSON.stringify(
      {
        dryRun: false,
        host,
        endpoint,
        keyLocation,
        source,
        ...(sitemapCount > 0 ? { sitemapCount } : {}),
        totalUrls: urlList.length,
        batchCount: chunks.length,
        batches,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(`[indexnow] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
