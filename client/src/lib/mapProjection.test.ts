import { describe, expect, it } from 'vitest';
import { MAP_NODES } from '../../../shared/gameData';
import { CELL_NODE, CELL_NODE_IDS, DISPLAY_HEIGHT, DISPLAY_WIDTH, toDisplay, toGame } from './mapProjection';

describe('地圖投影', () => {
  it('倉見府與丹陽府落在新地圖的對應位置', () => {
    const b = toDisplay(MAP_NODES.B.x, MAP_NODES.B.y);
    const a = toDisplay(MAP_NODES.A.x, MAP_NODES.A.y);
    expect(Math.hypot(b.x - 301, b.y - 1101)).toBeLessThan(8);
    expect(Math.hypot(a.x - 330, a.y - 292)).toBeLessThan(40);
  });

  it('所有城池都在新地圖範圍內', () => {
    for (const node of Object.values(MAP_NODES)) {
      const p = toDisplay(node.x, node.y);
      expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(DISPLAY_WIDTH);
      expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(DISPLAY_HEIGHT);
    }
  });

  it('反轉換可還原遊戲座標，供建造新城點選地圖使用', () => {
    for (const [x, y] of [[400, 300], [900, 700], [1300, 1100]]) {
      const d = toDisplay(x, y);
      const g = toGame(d.x, d.y);
      expect(Math.abs(g.x - x)).toBeLessThan(0.1);
      expect(Math.abs(g.y - y)).toBeLessThan(0.1);
    }
  });

  it('每個地理格子都對應到現有城池', () => {
    expect(CELL_NODE.length).toBe(1382);
    for (const code of CELL_NODE) expect(MAP_NODES[CELL_NODE_IDS[code]]).toBeTruthy();
  });
});
