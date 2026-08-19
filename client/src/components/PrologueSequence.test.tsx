// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrologueSequence, { PROLOGUE_COPY_SCALE } from './PrologueSequence';

function signalOpeningSceneReady() {
  const openingImage = document.querySelector<HTMLImageElement>('.prologue-scene-media[src*="prologue-scene-1-burning-palace"]');
  if (!openingImage) throw new Error('opening scene image was not rendered');
  fireEvent.load(openingImage);
}

describe('新遊戲劇情序幕', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('依延長後的時間軸呈現劇情文字，並可快轉至下一段', () => {
    render(<PrologueSequence onComplete={vi.fn()} />);

    expect(screen.getByText('1389年，尹末天下大亂')).toBeTruthy();
    const openingScene = screen.getByLabelText('燃燒中的日式宮殿與年幼君主的黑色剪影');
    expect(openingScene.className).toContain('is-active');
    expect(openingScene.querySelector('img')?.getAttribute('src')).toContain('prologue-scene-1-burning-palace');
    signalOpeningSceneReady();
    expect(screen.getByRole('button', { name: '快轉下一段' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '快轉下一段' }));
    expect(screen.getByRole('button', { name: '快轉下一段' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '快轉下一段' }));
    expect(screen.getByRole('button', { name: '快轉劇情' })).toBeTruthy();
    expect(screen.getByText('各地駐臣各個心懷鬼胎…')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(11_100);
    });
    expect(screen.getByText('1403年，天池城')).toBeTruthy();
    expect(screen.getByLabelText('劇情進度：第 19 秒，共 51 秒')).toBeTruthy();
  });

  it('可隨時略過序章，且完整播放會自動結束', () => {
    const onComplete = vi.fn();
    render(<PrologueSequence onComplete={onComplete} />);

    fireEvent.click(screen.getByRole('button', { name: '略過序章' }));
    expect(onComplete).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(52_000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('同時出現的文本會按出現先後分別置於中央上方與下方，並保留 75% 字級標記', () => {
    render(<PrologueSequence onComplete={vi.fn()} />);
    signalOpeningSceneReady();

    act(() => {
      vi.advanceTimersByTime(10_100);
    });
    const earlyText = screen.getByText('各地駐臣各個心懷鬼胎…');
    const laterText = screen.getByText('有人選擇恪守本分……有人選擇了……割據自立……');
    expect(earlyText.getAttribute('data-copy-position')).toBe('above');
    expect(laterText.getAttribute('data-copy-position')).toBe('below');
    expect(earlyText.getAttribute('data-copy-scale')).toBe(String(PROLOGUE_COPY_SCALE * 100));

    act(() => {
      vi.advanceTimersByTime(12_000);
    });
    expect(screen.getByText('1403年，天池城').getAttribute('data-copy-position')).toBe('above');
    expect(screen.getByText('一個被鐵蹄踏碎的童年').getAttribute('data-copy-position')).toBe('below');
  });

  it('在角色介紹段落顯示左下姓名與 75% 語錄，並在結尾黑幕顯示第一章章回標題', () => {
    render(<PrologueSequence onComplete={vi.fn()} />);
    signalOpeningSceneReady();

    act(() => {
      vi.advanceTimersByTime(35_100);
    });
    expect(screen.getByText('安氏丹陽－魏英')).toBeTruthy();
    expect(screen.getByText('我用千軍萬馬踏碎長夜，不是為了守護黎明，而是為了讓整個世界，跪伏在我的旌旗之下。')).toBeTruthy();
    expect((screen.getByTestId('prologue-story-music') as HTMLAudioElement).volume).toBe(0.5);

    act(() => {
      vi.advanceTimersByTime(13_000);
    });
    const chapterTitle = screen.getByLabelText('第一章：風起倉見');
    expect(chapterTitle.getAttribute('data-chapter-title')).toBe('active');
    expect(screen.getByText('第一章')).toBeTruthy();
    expect(screen.getByText('風起倉見')).toBeTruthy();
    expect(screen.queryByLabelText('四方軍隊剪影從各角朝中心衝刺')).toBeNull();
  });

  it('進入序幕時獨占劇情音樂，卸載時通知恢復原有背景音樂', () => {
    const musicStates: boolean[] = [];
    const observeMusicState = (event: Event) => {
      musicStates.push(Boolean((event as CustomEvent<{ active?: boolean }>).detail?.active));
    };
    window.addEventListener('daqi:prologue-music-state', observeMusicState);
    const { unmount } = render(<PrologueSequence onComplete={vi.fn()} />);

    unmount();
    window.removeEventListener('daqi:prologue-music-state', observeMusicState);

    expect(musicStates).toEqual([true, false]);
  });

  it('劇情音樂被自動播放政策阻擋時提供明確開啟控制，並可在互動後恢復播放', async () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    play.mockRejectedValueOnce(new Error('autoplay blocked'))
      .mockResolvedValueOnce(undefined);
    render(<PrologueSequence onComplete={vi.fn()} />);

    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole('button', { name: '開啟劇情音樂' })).toBeTruthy();
    fireEvent.pointerDown(screen.getByRole('button', { name: '開啟劇情音樂' }));
    fireEvent.click(screen.getByRole('button', { name: '開啟劇情音樂' }));
    await act(async () => { await Promise.resolve(); });
    expect(play).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: '開啟劇情音樂' })).toBeNull();
  });

  it('在第一張場景載入前顯示載入狀態，載入完成後才自動推進時間線', () => {
    render(<PrologueSequence onComplete={vi.fn()} />);

    expect(screen.getByRole('status').textContent).toContain('正在載入序章');
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByLabelText('劇情進度：第 0 秒，共 51 秒')).toBeTruthy();

    signalOpeningSceneReady();
    act(() => {
      vi.advanceTimersByTime(1_100);
    });
    expect(screen.getByLabelText('劇情進度：第 1 秒，共 51 秒')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
