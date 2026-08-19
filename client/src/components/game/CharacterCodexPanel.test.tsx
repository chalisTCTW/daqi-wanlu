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
    expect(screen.getByText('未解鎖・故事一・相國初政')).toBeTruthy();
    expect(screen.getByText('未解鎖・故事二・統軍初戰')).toBeTruthy();
    expect(screen.getAllByAltText('江逸原始角色肖像')).toHaveLength(2);
    expect(screen.getAllByAltText('江逸原始角色肖像').every((image) => image.getAttribute('src') === '/manus-storage/jiangyi-character-01_4295c9ce.jpg')).toBe(true);
  });

  it('提供返回戰局操作', () => {
    const onClose = vi.fn();
    render(<CharacterCodexPanel state={initGameForFaction('xiao', 'tianming')} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: '返回戰局' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
