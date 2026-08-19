import { readFile } from 'node:fs/promises';

const baseUrl = process.env.ASSET_BASE_URL;

if (!baseUrl) {
  console.error('請設定 ASSET_BASE_URL，例如：ASSET_BASE_URL=https://example.manus.space pnpm assets:verify');
  process.exit(1);
}

const manifestUrl = new URL('../docs/restored-assets.manifest.json', import.meta.url);
const manifest = JSON.parse(await readFile(manifestUrl, 'utf8'));
const root = baseUrl.replace(/\/$/, '');
const parsedIntervalMs = Number.parseInt(process.env.ASSET_VERIFY_INTERVAL_MS ?? '750', 10);
const parsedRequestTimeoutMs = Number.parseInt(process.env.ASSET_VERIFY_TIMEOUT_MS ?? '10000', 10);
const intervalMs = Math.max(0, Number.isNaN(parsedIntervalMs) ? 750 : parsedIntervalMs);
const requestTimeoutMs = Math.max(1000, Number.isNaN(parsedRequestTimeoutMs) ? 10000 : parsedRequestTimeoutMs);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
for (const [index, asset] of manifest.assets.entries()) {
  const url = `${root}/manus-storage/${asset.storageFile}`;
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    const contentType = response.headers.get('content-type') || 'MISSING';
    const normalizedContentType = contentType.split(';')[0].trim().toLowerCase();
    const expectedContentType = asset.mediaType.toLowerCase();
    const mimeMatches = normalizedContentType === expectedContentType;
    results.push({
      file: asset.storageFile,
      status: response.status,
      contentType,
      expectedContentType,
      finalUrl: response.url,
      ok: response.ok && mimeMatches,
      url,
    });
  } catch (error) {
    results.push({
      file: asset.storageFile,
      status: 'NETWORK_ERROR',
      contentType: 'NETWORK_ERROR',
      expectedContentType: asset.mediaType,
      finalUrl: 'UNAVAILABLE',
      ok: false,
      url,
      error: String(error),
    });
  }

  if (index < manifest.assets.length - 1 && intervalMs > 0) {
    await sleep(intervalMs);
  }
}

console.table(results.map(({ file, status, contentType, expectedContentType, finalUrl, ok }) => ({
  file,
  status,
  contentType,
  expectedContentType,
  finalUrl,
  ok,
})));
const failed = results.filter((result) => !result.ok);

if (failed.length > 0) {
  console.error(`原始資產可用性檢查失敗：${failed.length}/${results.length} 項有非 2xx 或 MIME 不符。`);
  failed.forEach(({ file, status, contentType, expectedContentType, finalUrl }) => {
    console.error(`- ${file}: ${status} | ${contentType} | 預期 ${expectedContentType} | ${finalUrl}`);
  });
  process.exit(1);
}

console.log(`原始資產可用性檢查通過：${results.length}/${results.length} 項均為 HTTP 2xx，且 MIME 與 manifest 相符。檢查間隔：${intervalMs}ms；單筆逾時：${requestTimeoutMs}ms。`);
