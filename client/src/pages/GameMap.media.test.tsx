// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ResilientMapImage } from './GameMap';

describe('地圖原始圖示媒體韌性', () => {
  it('首次失敗會自動重試，連續失敗則顯示可見的手動重試控制', () => {
    render(<ResilientMapImage src="/manus-storage/icon_city_low_dae327a8.png" label="倉見城" />);

    const image = document.querySelector('img') as HTMLImageElement;
    expect(screen.getByRole('status', { name: '倉見城圖示載入中' }).textContent).toContain('…');
    fireEvent.error(image);
    expect((document.querySelector('img') as HTMLImageElement).src).toContain('retry=1');

    fireEvent.error(document.querySelector('img') as HTMLImageElement);
    const retry = screen.getByRole('button', { name: '倉見城圖示未載入，點擊重試' });
    expect(retry.textContent).toContain('重試');

    fireEvent.click(retry);
    expect((document.querySelector('img') as HTMLImageElement).src).toContain('retry=2');
    fireEvent.load(document.querySelector('img') as HTMLImageElement);
    expect(screen.queryByRole('status', { name: '倉見城圖示載入中' })).toBeNull();
    expect(screen.queryByRole('button', { name: '倉見城圖示未載入，點擊重試' })).toBeNull();
  });
});
