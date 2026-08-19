// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initGameForFaction } from '../../contexts/GameContext';
import { CharacterCodexPanel } from './CharacterCodexPanel';

afterEach(cleanup);

describe('風雲史錄江逸面板', () => {
  it('呈現使用者提供的江逸原始肖像、基礎史傳與兩項鎖定人物篇', () => {
    const state = initGameForFaction('xiao', 'tianming');
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: '風雲史錄' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '風雲史錄' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '江逸' })).toBeTruthy();
    expect(screen.getByText(/大祁首任相國/)).toBeTruthy();
    expect(screen.getByText('待解鎖・致君上')).toBeTruthy();
    expect(screen.getByText('待解鎖・大井川戰報')).toBeTruthy();
    expect(screen.getAllByAltText('江逸原始角色肖像')).toHaveLength(2);
    expect(screen.getAllByAltText('江逸原始角色肖像').every((image) => image.getAttribute('src') === '/manus-storage/jiangyi-character-01_4295c9ce.jpg')).toBe(true);
  });

  it('提供返回戰局操作', () => {
    const onClose = vi.fn();
    render(<CharacterCodexPanel state={initGameForFaction('xiao', 'tianming')} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: '返回戰局' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('點擊待解鎖人物篇時顯示明確解鎖條件', () => {
    render(<CharacterCodexPanel state={initGameForFaction('xiao', 'tianming')} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '查看解鎖條件人物篇：致君上' }));
    expect(screen.getByRole('dialog', { name: '致君上人物篇' })).toBeTruthy();
    expect(screen.getByText('解鎖條件：任命江逸為丞相，並由他主持任一項政策。')).toBeTruthy();
  });

  it('兩篇人物篇解鎖後可閱讀正式內文，並可返回後再次閱覽', () => {
    const state = initGameForFaction('xiao', 'tianming');
    state.characterCodex = {
      't-jiang-yi': {
        unlockedAt: 100,
        stories: {
          'jiang-yi-policy': { unlockedAt: 200 },
          'jiang-yi-first-war': { unlockedAt: 300 },
        },
      },
    };
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：致君上' }));
    expect(screen.getByRole('dialog', { name: '致君上人物篇' })).toBeTruthy();
    expect(screen.getByText(/在下提筆向君上請安/)).toBeTruthy();
    expect(screen.getByText(/臣，江逸 叩首/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '返回圖鑑' }));

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：大井川戰報' }));
    expect(screen.getByRole('dialog', { name: '大井川戰報人物篇' })).toBeTruthy();
    expect(screen.getByText(/大井川大捷/)).toBeTruthy();
    expect(screen.getByText(/江丞相沒受傷吧/)).toBeTruthy();
  });

  it('將詳情覆蓋層掛到文件根節點，避免地圖縮放容器裁切', () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(<CharacterCodexPanel state={initGameForFaction('xiao', 'tianming')} onClose={vi.fn()} />, { container: host });

    const dialog = screen.getByRole('dialog', { name: '風雲史錄' });
    expect(dialog.parentElement).toBe(document.body);
    expect(host.contains(dialog)).toBe(false);
  });
});
