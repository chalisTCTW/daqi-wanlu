import { cpSync, existsSync, mkdirSync, rmSync, copyFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = resolve(process.env.DAQI_OFFLINE_PACKAGE_DIR || '/home/ubuntu/daqi-offline-apk');
const webDir = join(outputDir, 'web');
const sourceAssets = '/home/ubuntu/webdev-static-assets';

const assetMap = {
  'map-bg_222a82a5.webp': 'map-bg.webp',
  'land_mask_proper_9ec35430.png': 'land_mask_proper.png',
  'icon_village_6f85d293.png': 'icon_village.png',
  'icon_pass_471bf4bb.png': 'icon_pass.png',
  'icon_city_low_dae327a8.png': 'icon_city_low.png',
  'icon_city_high_d205ffe3.png': 'icon_city_high.png',
  'icon_capital_30187e87.png': 'icon_capital.png',
  'tutorial-character_b1383674.png': 'tutorial-character.png',
  'ukiyoe-bg_0e0476b1.png': 'ukiyoe-bg.png',
  'daqigame-menu-background_6f690d21.mp4': 'daqigame-menu-background.mp4',
  'daqigame-bgm-xinyou-taixuan_81239f4e.mp3': 'daqigame-bgm-xinyou-taixuan.mp3',
  'prologue-story-music_00f145b1.wav': 'prologue-story-music.wav',
  'prologue-scene-1-burning-palace_6904b744.png': 'prologue-scene-1-burning-palace.png',
  'prologue-scene-2-factions-divided_938a9d86.png': 'prologue-scene-2-factions-divided.png',
  'prologue-scene-3-tianchi-ruins_1b8c7d3e.png': 'prologue-scene-3-tianchi-ruins.png',
  'prologue-scene-4-spear-general_24504c3d.png': 'prologue-scene-4-spear-general.png',
  'prologue-scene-5-wei-ying_c2031107.png': 'prologue-scene-5-wei-ying.png',
  'prologue-scene-6-jiang-yi_b201deec.png': 'prologue-scene-6-jiang-yi.png',
  'prologue-scene-7-yin-zhen_9546a8a5.png': 'prologue-scene-7-yin-zhen.png',
  'edu-lishu_c73fd8be.ttf': 'edu-lishu.ttf',
  'jiangyi-character-01_4295c9ce.jpg': 'jiangyi_portrait_latest.jpg',
  'wei-ying-character-02_1f3e9e42.jpg': 'weiying_portrait_latest.jpg',
  'li-zhongge-character-03_c5921636.jpg': 'lizhongge_portrait_latest.jpg',
  'bai-jingyi-character-04_f93a9925.jpg': 'baijingyi_portrait_latest.jpg',
};

function assertSourceAssets() {
  const missing = Object.values(assetMap)
    .map((source) => join(sourceAssets, source))
    .filter((source) => !existsSync(source));
  if (missing.length) throw new Error(`缺少原始離線媒體：\n${missing.join('\n')}`);
}

function copyAsset(targetName, sourceName) {
  const target = join(webDir, 'manus-storage', targetName);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(sourceAssets, sourceName), target);
}

function main() {
  assertSourceAssets();
  const builtWebDir = join(projectDir, 'dist', 'public');
  if (!existsSync(builtWebDir)) throw new Error(`找不到 Vite 建置產物：${builtWebDir}。請先執行 VITE_DAQI_OFFLINE_BUILD=1 pnpm build。`);
  rmSync(webDir, { recursive: true, force: true });
  mkdirSync(webDir, { recursive: true });
  cpSync(builtWebDir, webDir, { recursive: true });
  for (const [targetName, sourceName] of Object.entries(assetMap)) copyAsset(targetName, sourceName);

  const manifest = Object.entries(assetMap).map(([targetName, sourceName]) => ({
    target: `/manus-storage/${targetName}`,
    source: sourceName,
    bytes: statSync(join(sourceAssets, sourceName)).size,
  }));
  writeFileSync(join(webDir, 'offline-media-manifest.json'), JSON.stringify({ version: 1, assets: manifest }, null, 2));
  console.log(`離線網頁已建立：${webDir}`);
  console.log(`已納入 ${manifest.length} 項原始媒體資產。`);
}

main();
