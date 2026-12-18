import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const styles = readFileSync(new URL('./index.css', import.meta.url), 'utf8');

describe('全域按鈕樣式', () => {
  it('以平面樣式提供按壓與鍵盤焦點回饋，不再加上浮雕陰影', () => {
    expect(styles).toContain('body button:not(:disabled)');
    expect(styles).not.toContain('0 3px 0 rgba(0,0,0,.42)');
    expect(styles).toContain('body button:not(:disabled):active');
    expect(styles).toContain('transform: translateY(1px)');
    expect(styles).toContain('body button:focus-visible');
    expect(styles).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
