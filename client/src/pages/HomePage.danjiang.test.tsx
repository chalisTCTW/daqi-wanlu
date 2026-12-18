// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { saveOfflineGame } from '../lib/offlineStorage';
import { GameProvider } from '../contexts/GameContext';
import HomePage from './HomePage';

async function completeCloudTransition() {
  await act(async () => {
    vi.advanceTimersByTime(400);
  });
}

describe('Phase 48 決戰丹江首頁入口整合流程', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('首頁不會另行掛載背景音訊，避免與全域常態音樂重複播放', () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    expect(screen.queryByTestId('menu-background-music')).toBeNull();
  });

  it('首頁使用 ZIP 中恢復的原始背景影片，且保有可載入的中文字型', () => {
    const { container } = render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    const videos = Array.from(container.querySelectorAll('video')) as HTMLVideoElement[];
    expect(videos).toHaveLength(1);
    videos.forEach((video) => {
      expect(video.src).toContain('/media/daqigame-menu-background_6f690d21.mp4');
    });
    expect(container.querySelector('.paper-home')).toBeTruthy();
    expect(readFileSync(`${process.cwd()}/client/src/index.css`, 'utf8')).toContain("--daqi-font: 'EduLishu'");
  });

  it('由首頁經設定玩家名稱、時代選擇與教學提示後，進入只呈現決戰丹江五國的政權選擇頁', async () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    expect(screen.getByRole('button', { name: '設定' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '開始新存檔' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '設定' }));
    fireEvent.change(screen.getByPlaceholderText('本機玩家名稱'), { target: { value: '丹江驗證玩家' } });
    fireEvent.click(screen.getByRole('button', { name: '保存名稱' }));
    fireEvent.click(screen.getByRole('button', { name: '開始新存檔' }));
    await act(async () => {
      await Promise.resolve();
    });
    await completeCloudTransition();

    expect(screen.getByText('1389年，尹末天下大亂')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '略過序章' }));
    await completeCloudTransition();

    expect(screen.getByText('選擇時代')).toBeTruthy();
    fireEvent.click(screen.getByText('決戰丹江'));
    await completeCloudTransition();

    expect(screen.getByText('倉見引路人')).toBeTruthy();
    expect(screen.getByText(/無論您選擇哪一個時代/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '否，直接開始' }));
    await completeCloudTransition();

    expect(screen.getByText('公元 1436 年 · 天下紛爭')).toBeTruthy();
    for (const factionName of ['蕭氏大祁', '安氏丹陽', '殷氏鶴島', '蒼狼山越', '瞿氏滇南']) {
      expect(screen.getAllByText(factionName).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText('祁原城').length).toBeGreaterThan(0);
    expect(screen.queryByText('李氏宮蘭')).toBeNull();
    expect(screen.queryByText('韓氏汐州')).toBeNull();
  });

  it('設定玩家名稱後開始新存檔會實際掛載序章，並在第一張原始場景載入後自動推進', async () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '設定' }));
    fireEvent.change(screen.getByPlaceholderText('本機玩家名稱'), { target: { value: '序章驗證玩家' } });
    fireEvent.click(screen.getByRole('button', { name: '保存名稱' }));
    fireEvent.click(screen.getByRole('button', { name: '開始新存檔' }));
    await act(async () => { await Promise.resolve(); });
    await completeCloudTransition();

    expect(screen.getByLabelText('大祁萬年錄劇情序幕')).toBeTruthy();
    const openingScene = document.querySelector<HTMLImageElement>('.prologue-scene-media[src*="prologue-scene-1-burning-palace"]');
    expect(openingScene).toBeTruthy();
    fireEvent.load(openingScene!);
    await act(async () => {
      vi.advanceTimersByTime(1_100);
    });
    expect(screen.getByLabelText('劇情進度：第 1 秒，共 51 秒')).toBeTruthy();
  });

  it('既有存檔讀取入口會直接進入存檔列表，不播放新遊戲劇情序幕', async () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '讀取存檔' }));
    await completeCloudTransition();

    expect(screen.getByRole('heading', { name: '讀取存檔' })).toBeTruthy();
    expect(screen.queryByLabelText('大祁萬年錄劇情序幕')).toBeNull();
  });

  it('毀損快照讀取失敗時保留在讀檔清單並只顯示固定錯誤訊息', async () => {
    saveOfflineGame({ saveName: '毀損快照測試', era: 'danjiang', factionId: 'qi', gameData: '{', isAutoSave: false });

    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '讀取存檔' }));
    await completeCloudTransition();
    fireEvent.click(screen.getByText('毀損快照測試'));
    await act(async () => { await Promise.resolve(); });

    expect(screen.getByRole('heading', { name: '讀取存檔' })).toBeTruthy();
    expect(screen.getByText('讀取檔案失敗')).toBeTruthy();
    expect(screen.getByText('毀損快照測試')).toBeTruthy();
  });

  it('讀檔中斷後重新載入首頁時自動回到讀檔清單並消費守衛標記', async () => {
    sessionStorage.setItem('daqi:pending-save-load', '1');

    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );
    await act(async () => { await Promise.resolve(); });

    expect(screen.getByRole('heading', { name: '讀取存檔' })).toBeTruthy();
    expect(screen.getByText('讀取檔案失敗')).toBeTruthy();
    expect(sessionStorage.getItem('daqi:pending-save-load')).toBeNull();
  });

  it('開始新存檔不需要帳號，直接進入劇情序幕', async () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '開始新存檔' }));
    await completeCloudTransition();
    expect(screen.getByLabelText('大祁萬年錄劇情序幕')).toBeTruthy();
    expect(screen.queryByPlaceholderText('本機玩家名稱')).toBeNull();
  });
});
