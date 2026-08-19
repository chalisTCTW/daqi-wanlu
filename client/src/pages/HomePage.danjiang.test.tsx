// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { registerMutation, loginMutation, loadMutation, playerMeQuery, savesQuery } = vi.hoisted(() => ({
  registerMutation: vi.fn(),
  loginMutation: vi.fn(),
  loadMutation: vi.fn(),
  playerMeQuery: { data: null as { id: number; nickname: string } | null, isLoading: false },
  savesQuery: { data: [] as any[], isLoading: false, refetch: vi.fn() },
}));

vi.mock('../lib/trpc', () => ({
  trpc: {
    player: {
      me: {
        useQuery: () => playerMeQuery,
      },
      login: {
        useMutation: () => ({ mutateAsync: loginMutation, isPending: false }),
      },
      register: {
        useMutation: () => ({ mutateAsync: registerMutation, isPending: false }),
      },
    },
    saves: {
      list: {
        useQuery: () => savesQuery,
      },
      load: {
        useMutation: () => ({ mutateAsync: loadMutation, isPending: false }),
      },
    },
  },
}));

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
    registerMutation.mockResolvedValue({ id: 48, nickname: '丹江驗證玩家' });
    loginMutation.mockResolvedValue({ id: 49, nickname: '讀檔驗證玩家' });
    loadMutation.mockReset();
    playerMeQuery.data = null;
    savesQuery.data = [];
    savesQuery.refetch.mockReset();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
    registerMutation.mockReset();
    loadMutation.mockReset();
    savesQuery.refetch.mockReset();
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
    expect(videos).toHaveLength(2);
    videos.forEach((video) => {
      expect(video.src).toContain('/manus-storage/daqigame-menu-background_6f690d21.mp4');
    });
    expect(container.innerHTML).toContain('EduLishu');
  });

  it('由首頁經註冊、時代選擇與教學提示後，進入只呈現決戰丹江五國的政權選擇頁', async () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    expect(screen.getByRole('button', { name: '註冊帳號' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '開始新存檔' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '註冊帳號' }));
    await completeCloudTransition();

    fireEvent.change(screen.getByPlaceholderText('玩家暱稱'), { target: { value: '丹江驗證玩家' } });
    fireEvent.change(screen.getByPlaceholderText('密碼'), { target: { value: 'safe-test-password' } });
    fireEvent.click(screen.getByRole('button', { name: '註冊並開始' }));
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

  it('新存檔完成註冊後會實際掛載序章，並在第一張原始場景載入後自動推進', async () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '註冊帳號' }));
    await completeCloudTransition();
    fireEvent.change(screen.getByPlaceholderText('玩家暱稱'), { target: { value: '序章驗證玩家' } });
    fireEvent.change(screen.getByPlaceholderText('密碼'), { target: { value: 'safe-test-password' } });
    fireEvent.click(screen.getByRole('button', { name: '註冊並開始' }));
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
    expect(screen.getByText('登入以讀取存檔')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('玩家暱稱'), { target: { value: '讀檔驗證玩家' } });
    fireEvent.change(screen.getByPlaceholderText('密碼'), { target: { value: 'safe-test-password' } });
    fireEvent.click(screen.getByRole('button', { name: '登入' }));
    await act(async () => {
      await Promise.resolve();
    });
    await completeCloudTransition();

    expect(screen.getByRole('heading', { name: '讀取存檔' })).toBeTruthy();
    expect(screen.queryByLabelText('大祁萬年錄劇情序幕')).toBeNull();
  });

  it('毀損快照讀取失敗時保留在讀檔清單並只顯示固定錯誤訊息', async () => {
    playerMeQuery.data = { id: 49, nickname: '讀檔驗證玩家' };
    savesQuery.data = [{
      id: 7601,
      saveName: '毀損快照測試',
      era: 'danjiang',
      factionId: 'qi',
      updatedAt: Date.UTC(2026, 7, 16),
    }];
    loadMutation.mockResolvedValue({ gameData: '{' });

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
    expect(savesQuery.refetch).toHaveBeenCalledTimes(1);
  });

  it('登入時可選擇記住我，並將選擇安全傳給登入程序', async () => {
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '開始新存檔' }));
    await completeCloudTransition();
    fireEvent.change(screen.getByPlaceholderText('玩家暱稱'), { target: { value: '記住我玩家' } });
    fireEvent.change(screen.getByPlaceholderText('密碼'), { target: { value: 'safe-test-password' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /記住我/ }));
    fireEvent.click(screen.getByRole('button', { name: '登入' }));
    await act(async () => { await Promise.resolve(); });

    expect(loginMutation).toHaveBeenCalledWith({ nickname: '記住我玩家', password: 'safe-test-password', rememberMe: true });
  });

  it('受信任裝置已有有效登入時，可直接略過登入表單進入新遊戲序幕', async () => {
    playerMeQuery.data = { id: 77, nickname: '已記住玩家' };
    render(
      <GameProvider>
        <HomePage />
      </GameProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '開始新存檔' }));
    await completeCloudTransition();
    expect(screen.getByLabelText('大祁萬年錄劇情序幕')).toBeTruthy();
    expect(screen.queryByPlaceholderText('玩家暱稱')).toBeNull();
  });
});
