import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sources = [
  readFileSync(new URL('./App.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./pages/HomePage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./pages/FactionSelect.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./pages/GameMap.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./components/PrologueSequence.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./components/game/CharacterCodexPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./lib/characterCodex.ts', import.meta.url), 'utf8'),
  readFileSync(new URL('./index.css', import.meta.url), 'utf8'),
  readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
  readFileSync(new URL('../../shared/gameData.ts', import.meta.url), 'utf8'),
].join('\n');

const assetManifest = JSON.parse(
  readFileSync(new URL('../../docs/restored-assets.manifest.json', import.meta.url), 'utf8'),
) as { schemaVersion: number; assets: Array<{ storageFile: string; source: string; mediaType: string }> };

const restoredAssets = [
  'map-bg_222a82a5.webp',
  'land_mask_proper_9ec35430.png',
  'icon_village_6f85d293.webp',
  'icon_pass_471bf4bb.webp',
  'icon_city_low_dae327a8.webp',
  'icon_city_high_d205ffe3.webp',
  'icon_capital_30187e87.webp',
  'tutorial-character_b1383674.png',
  'ukiyoe-bg_0e0476b1.webp',
  'daqigame-menu-background_6f690d21.mp4',
  'daqigame-bgm-xinyou-taixuan_81239f4e.mp3',
  'prologue-story-music_00f145b1.mp3',
  'prologue-scene-1-burning-palace_6904b744.webp',
  'prologue-scene-2-factions-divided_938a9d86.webp',
  'prologue-scene-3-tianchi-ruins_1b8c7d3e.webp',
  'prologue-scene-4-spear-general_24504c3d.webp',
  'prologue-scene-5-wei-ying_c2031107.webp',
  'prologue-scene-6-jiang-yi_b201deec.webp',
  'prologue-scene-7-yin-zhen_9546a8a5.webp',
  'edu-lishu_c73fd8be.woff2',
  'jiangyi-character-01_4295c9ce.jpg',
  'wei-ying-character-02_1f3e9e42.jpg',
  'li-zhongge-character-03_c5921636.jpg',
  'bai-jingyi-character-04_f93a9925.jpg',
];

const staleAssetHashes = [
  'f3a65fff', 'beb6abb0', 'a150ca5b', '91189486', 'e420fffb', '78158fe2',
  '01027c15', '743b3c25', 'aa77ba61', 'e03e1d40', '8d48fc86', '12aa020b',
  'f6f327fb', 'd5d641c5', '57f5ee0e', '3c5ea7c6', 'e17e194d', '067cf15e',
  '247cc41c',
];

/** 新版介面已不使用、但原檔仍完整保留於 media 的素材。 */
const retainedUnusedAssets = ['land_mask_proper_9ec35430.png', 'ukiyoe-bg_0e0476b1.webp'];

const codexPortraits = [
  'jiangyi-character-01_4295c9ce.jpg',
  'wei-ying-character-02_1f3e9e42.jpg',
  'li-zhongge-character-03_c5921636.jpg',
  'bai-jingyi-character-04_f93a9925.jpg',
];

describe('原始遊戲資產回歸契約', () => {
  it('關鍵圖片、影片與音訊均使用已恢復的原始資產路徑', () => {
    restoredAssets
      .filter((asset) => !retainedUnusedAssets.includes(asset))
      .forEach((asset) => expect(sources).toContain(asset));
  });

  it('暫不使用的原始素材仍保留在 media，不被刪除', () => {
    retainedUnusedAssets.forEach((asset) => {
      expect(existsSync(new URL(`../public/media/${asset}`, import.meta.url))).toBe(true);
    });
  });

  it('逐檔 manifest 與恢復來源清單一致，且來源與媒體型別皆被記錄', () => {
    expect(assetManifest.schemaVersion).toBe(1);
    expect(assetManifest.assets.map((asset) => asset.storageFile)).toEqual(restoredAssets);
    assetManifest.assets.forEach((asset) => {
      expect(['ZIP', '使用者單獨提供']).toContain(asset.source);
      expect(asset.mediaType).toContain('/');
    });
  });

  it('不再引用已知會回傳 403 的舊資產雜湊', () => {
    staleAssetHashes.forEach((hash) => expect(sources).not.toContain(hash));
  });

  it('不再使用暫時生成的首頁背景，且 EduLishu 直接指向使用者提供的原字型', () => {
    expect(sources).not.toContain('daqigame-menu-background-repaired');
    expect(sources).toContain("font-family: 'EduLishu'");
  });

  it('人物相關 UI 使用已恢復的教學導師原圖，且不依賴失效的外部人才或君主肖像', () => {
    expect(sources).toContain('tutorial-character_b1383674.png');
    expect(sources).not.toMatch(/\/manus-storage\/[^'"`]*portrait/i);
    expect(sources).not.toMatch(/\/manus-storage\/[^'"`]*(?:ruler|talent|avatar)/i);
  });

  it('風雲史錄四位人物均直接引用使用者提供的原始肖像，且不依賴外部圖片', () => {
    codexPortraits.forEach((portrait) => expect(sources).toContain(`media('${portrait}')`));
    expect(sources).not.toMatch(/https?:\/\/[^'"`\s]+\.(?:png|jpe?g|webp)/i);
  });

  it('城池、關隘與村落圖示透過 HTML 圖像容器載入，避免 SVG image 經儲存 CDN 重新導向後破圖', () => {
    const gameMapSource = readFileSync(new URL('./pages/GameMap.tsx', import.meta.url), 'utf8');
    expect(gameMapSource).toMatch(/ResilientMapImage src=\{media\('icon_pass_471bf4bb\.webp'\)\}|media\('icon_pass_471bf4bb\.webp'\)/);
    expect(gameMapSource).toMatch(/ResilientMapImage src=\{media\('icon_city_low_dae327a8\.webp'\)\}|media\('icon_city_low_dae327a8\.webp'\)/);
    expect(gameMapSource).toMatch(/ResilientMapImage src=\{media\('icon_village_6f85d293\.webp'\)\}|media\('icon_village_6f85d293\.webp'\)/);
    expect(gameMapSource).not.toMatch(/<image[^>]+(?:icon_pass|icon_city_|icon_village)/);
  });
});
