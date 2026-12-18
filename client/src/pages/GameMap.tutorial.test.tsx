// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { gameContextMock } = vi.hoisted(() => ({ gameContextMock: { current: null as any } }));

vi.mock('../contexts/GameContext', () => ({
  useGame: () => gameContextMock.current,
}));

import { MobileEventActions, resolveGameUiScale, TutorialOverlay } from './GameMap';

afterEach(cleanup);

function buildTutorialOverlayState(overrides: Record<string, unknown> = {}) {
  return {
    tutorialEnabled: true,
    tutorialVisible: true,
    tutorialMode: 'menu',
    activeTutorial: null,
    tutorialProgress: {},
    tutorialCompleted: [],
    tutorialContextPrompt: undefined,
    ...overrides,
  };
}

describe('Phase 47 教學覆蓋層介面', () => {
  it('將既有使用者的 100% 介面偏好遷移至 150%，並保留更大的手動選擇', () => {
    expect(resolveGameUiScale('100')).toBe(100);
    expect(resolveGameUiScale('75')).toBe(100);
    expect(resolveGameUiScale('125')).toBe(125);
    expect(resolveGameUiScale(null)).toBe(100);
  });

  it('開局選單呈現五項教學，且可關閉或開始指定任務', () => {
    const dispatch = vi.fn();
    gameContextMock.current = { state: buildTutorialOverlayState(), dispatch };
    render(<TutorialOverlay />);

    expect(screen.getByText(/治理引導/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '發展城鎮' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '任命朝臣' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '整理兵馬' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '執行政策' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '外交出使' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '發展城鎮' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'START_GUIDED_TUTORIAL', tutorialType: 'development' });
    fireEvent.click(screen.getByRole('button', { name: '✕' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'TOGGLE_TUTORIAL_VISIBLE' });
  });

  it('已完成任務顯示勾選並禁用，未完成任務仍可由重開選單繼續選擇', () => {
    gameContextMock.current = {
      state: buildTutorialOverlayState({ tutorialCompleted: ['development'] }),
      dispatch: vi.fn(),
    };
    render(<TutorialOverlay />);

    const completed = screen.getByRole('button', { name: '✓ 發展城鎮（已完成）' });
    expect(completed.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: '任命朝臣' }).hasAttribute('disabled')).toBe(false);
  });

  it('任務進行中清楚說明實際操作將自動推進，沒有跳步按鈕', () => {
    gameContextMock.current = {
      state: buildTutorialOverlayState({ tutorialMode: 'guided', activeTutorial: 'army', tutorialProgress: { army: 4 } }),
      dispatch: vi.fn(),
    };
    render(<TutorialOverlay />);

    expect(screen.getByText(/整理兵馬.*訓練軍隊/)).toBeTruthy();
    expect(screen.getByText(/完成真實操作後會自動前往下一步/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /下一步/ })).toBeNull();
  });

  it('以祁君蕭雲霽的寡人口吻呈現目前操作，並提供可存取的即時指示', () => {
    gameContextMock.current = {
      state: buildTutorialOverlayState({ tutorialMode: 'guided', activeTutorial: 'development', tutorialProgress: { development: 0 } }),
      dispatch: vi.fn(),
    };
    render(<TutorialOverlay />);

    expect(screen.getByText(/祁君 蕭雲霽｜發展城鎮・進入計府/)).toBeTruthy();
    expect(screen.getByText(/寡人指引/).textContent).toContain('計府');
  });

  it('教學導師原圖慢載入與失敗時會顯示明確提示，並可重試載入', () => {
    gameContextMock.current = {
      state: buildTutorialOverlayState({ tutorialMode: 'guided', activeTutorial: 'development', tutorialProgress: { development: 0 } }),
      dispatch: vi.fn(),
    };
    render(<TutorialOverlay />);

    const mentorImage = screen.getByAltText('祁君 蕭雲霽') as HTMLImageElement;
    expect(screen.getByText('載入導師…')).toBeTruthy();
    fireEvent.error(mentorImage);
    expect(screen.getByRole('button', { name: /導師圖片未載入/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /導師圖片未載入/ }));
    expect((screen.getByAltText('祁君 蕭雲霽') as HTMLImageElement).src).toContain('retry=1');
    fireEvent.load(screen.getByAltText('祁君 蕭雲霽'));
    expect(screen.queryByText('載入導師…')).toBeNull();
    expect(screen.queryByRole('button', { name: /導師圖片未載入/ })).toBeNull();
  });

  it('戰爭與霸主的情境提示優先顯示，並可由確認關閉', () => {
    const dispatch = vi.fn();
    gameContextMock.current = {
      state: buildTutorialOverlayState({ tutorialContextPrompt: 'war' }),
      dispatch,
    };
    render(<TutorialOverlay />);

    expect(screen.getByText(/戰爭功能說明/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '了解了' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'DISMISS_TUTORIAL_CONTEXT' });
  });
});

describe('行動端戰報卡操作列', () => {
  it('攻城、外交、霸主與宗府的代表性確認動作都會呼叫正確事件回呼', () => {
    const dismissSiege = vi.fn();
    const dismissDiplomacy = vi.fn();
    const dismissHegemony = vi.fn();
    const dismissRoyalBirth = vi.fn();
    render(<MobileEventActions actions={[
      { label: '確認戰果', onClick: dismissSiege },
      { label: '確認外交', onClick: dismissDiplomacy },
      { label: '謹記天下大勢', onClick: dismissHegemony },
      { label: '確認喜訊', onClick: dismissRoyalBirth, tone: 'secondary' },
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: '確認戰果' }));
    fireEvent.click(screen.getByRole('button', { name: '確認外交' }));
    fireEvent.click(screen.getByRole('button', { name: '謹記天下大勢' }));
    fireEvent.click(screen.getByRole('button', { name: '確認喜訊' }));

    expect(dismissSiege).toHaveBeenCalledTimes(1);
    expect(dismissDiplomacy).toHaveBeenCalledTimes(1);
    expect(dismissHegemony).toHaveBeenCalledTimes(1);
    expect(dismissRoyalBirth).toHaveBeenCalledTimes(1);
  });

  it('將次要戰報資訊預設收納，並可由手機觸控展開與收合', () => {
    render(<MobileEventActions
      details={{ summary: '展開攻城細節', content: <>攻守雙方：蕭氏大祁／安氏丹陽；目標：丹陽府。</> }}
      actions={[{ label: '確認戰果', onClick: vi.fn() }]}
    />);

    expect(screen.queryByText(/攻守雙方/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '展開攻城細節' }));
    expect(screen.getByText(/攻守雙方：蕭氏大祁／安氏丹陽/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '收起戰報細節' }));
    expect(screen.queryByText(/攻守雙方/)).toBeNull();
  });

  it.each([
    '目標城防細節', '突襲細節', '野戰細節', '攻城細節', '行軍細節', '守城細節', '外交細節', '同盟戰事細節',
    '稱霸影響', '國力評比細節', '宣戰後果', '邦屬影響', '調停後果', '徵召細節', '職位處理細節', '宗府細節',
  ])('可展開並收合「%s」類手機戰報詳情', (kind) => {
    const detail = `已展開${kind}`;
    render(<MobileEventActions details={{ summary: `展開${kind}`, content: <>{detail}</> }} actions={[]} />);

    expect(screen.queryByText(detail)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `展開${kind}` }));
    expect(screen.getByText(detail)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '收起戰報細節' }));
    expect(screen.queryByText(detail)).toBeNull();
    cleanup();
  });
});
