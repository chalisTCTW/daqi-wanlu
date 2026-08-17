import { readFile } from 'node:fs/promises';

const baseUrl = process.env.ASSET_BASE_URL;

if (!baseUrl) {
  console.error('請設定 ASSET_BASE_URL，例如：ASSET_BASE_URL=https://example.manus.space pnpm assets:verify');
  process.exit(1);
}

const manifestUrl = new URL('../docs/restored-assets.manifest.json', import.meta.url);
const manifest = JSON.parse(await readFile(manifestUrl, 'utf8'));
const root = baseUrl.replace(/\/$/, '');

const results = await Promise.all(manifest.assets.map(async (asset) => {
  const url = `${root}/manus-storage/${asset.storageFile}`;
  try {
    const response = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    return { file: asset.storageFile, status: response.status, ok: response.ok, url };
  } catch (error) {
    return { file: asset.storageFile, status: 'NETWORK_ERROR', ok: false, url, error: String(error) };
  }
}));

console.table(results.map(({ file, status, ok }) => ({ file, status, ok })));
const failed = results.filter((result) => !result.ok);

if (failed.length > 0) {
  console.error(`原始資產可用性檢查失敗：${failed.length}/${results.length} 項未能取得。`);
  process.exit(1);
}

console.log(`原始資產可用性檢查通過：${results.length}/${results.length} 項均為 HTTP 2xx。`);
