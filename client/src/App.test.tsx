// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundMusic, PROLOGUE_MUSIC_STATE_EVENT } from './App';

describe('全域常態背景音樂', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('只建立一個常態音訊，並在序幕期間暫停、結束後恢復為 50% 音量', async () => {
    render(<BackgroundMusic />);

    const music = screen.getByTestId('game-background-music') as HTMLAudioElement;
    expect(document.querySelectorAll('audio')).toHaveLength(1);
    expect(music.volume).toBe(0.5);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new CustomEvent(PROLOGUE_MUSIC_STATE_EVENT, { detail: { active: true } }));
    });
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new CustomEvent(PROLOGUE_MUSIC_STATE_EVENT, { detail: { active: false } }));
    });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
  });
});
