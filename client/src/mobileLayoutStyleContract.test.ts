import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8');

describe('行動戰略版可讀性與觸控尺寸契約', () => {
  it('將城池、都城、外交、確認與戰報面板的正文基準維持於 16px', () => {
    expect(css).toContain(".mobile-strategic-layout {");
    expect(css).toContain('font-size: calc(16px * var(--daqi-font-scale));');
    expect(css).toContain('.mobile-city-summary, .mobile-capital-panel, .mobile-diplomacy-panel, .mobile-command-confirm-card, .mobile-event-layer { font-size: calc(16px * var(--daqi-font-scale)); }');
    expect(css).toContain('.mobile-subflow { margin: 0 0 12px; padding: 9px 10px; border: 1px solid rgba(200, 169, 98, .46); border-radius: 8px; background: rgba(70, 54, 27, .30); color: #ded1b6; font-size: 16px;');
    expect(css).toContain('.mobile-city-note { margin: 0 0 10px; color: #cfc3af; font-size: 16px;');
    expect(css).toContain('.mobile-report-detail-foldout { margin-top: 7px; padding: 10px;');
    expect(css).toContain('font-size: 16px; line-height: 1.5;');
    expect(css).toContain('.mobile-battle-report-card > div:first-child > div:not(:first-child) { font-size: 16px !important; line-height: 1.55 !important; }');
  });

  it('將城池、政務、外交、確認及戰報的主要控制維持於至少 44px', () => {
    expect(css).toContain('.mobile-faction-chip { min-height: 44px;');
    expect(css).toContain('.mobile-pause-button { width: 44px; height: 44px;');
    expect(css).toContain('.mobile-icon-close { width: 44px; height: 44px;');
    expect(css).toContain('.mobile-primary-action, .mobile-secondary-action { min-height: 44px !important;');
    expect(css).toContain('.mobile-capital-panel button, .mobile-city-detail-panel button, .mobile-diplomacy-panel button { min-height: 44px;');
    expect(css).toContain('.mobile-event-layer > div button { min-height: 44px !important;');
    expect(css).toContain('.mobile-battle-report-card button { min-height: 44px !important;');
    expect(css).toContain('.home-setting-field > span, .home-setting-field legend { color: #fff0cd; font-size: 16px; font-weight: 900; }');
  });

  it('支援 80–110% 的持久化行動縮放，並讓低高度橫向的面板與首頁可捲動、不裁切', () => {
    expect(css).toContain('--daqi-mobile-ui-scale: 1;');
    expect(css).toContain('.game-ui-scale-layer--mobile {');
    expect(css).toContain('max-height: calc(100dvh - 150px);');
    expect(css).toContain('.mobile-command-confirm-card { width: min(510px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow-y: auto;');
    expect(css).toContain('@media (max-height: 420px) and (orientation: landscape)');
    expect(css).toContain('.home-primary-actions .ancient-button { min-height: 40px;');
    expect(css).toContain('env(safe-area-inset-right)');
  });
});
