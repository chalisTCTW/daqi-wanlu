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

  it('安氏丹陽預設呈現魏英原始肖像、待解鎖條件與兩篇正式人物篇', () => {
    const state = initGameForFaction('an', 'tianming');
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: '魏英' })).toBeTruthy();
    expect(screen.getAllByAltText('魏英原始角色肖像').every((image) => image.getAttribute('src') === '/manus-storage/wei-ying-character-02_1f3e9e42.jpg')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '查看解鎖條件人物篇：朝會記事' }));
    expect(screen.getByText('解鎖條件：任命魏英為任一朝臣，並由他主持任一項政策。')).toBeTruthy();
  });

  it('魏英未收錄時使用正確人物名稱，並以統一側欄卡片呈現所有人物', () => {
    const state = initGameForFaction('xiao', 'tianming');
    const { container } = render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '查看人物圖鑑：魏英，尚未收錄' }));
    expect(screen.getByText('當帳號於任一戰局持有魏英後，即可永久收錄其基本生平、卡牌與人物篇條件。')).toBeTruthy();
    expect(screen.queryByText('當帳號於任一戰局持有江逸後，即可永久收錄其基本生平、卡牌與人物篇條件。')).toBeNull();

    const cards = document.body.querySelectorAll('.character-codex-list-card');
    expect(cards).toHaveLength(4);
    expect(Array.from(cards).every((card) => card.tagName === 'BUTTON')).toBe(true);
    expect(container).toBeTruthy();
  });

  it('魏英兩篇人物篇解鎖後可閱讀正式全文並重看', () => {
    const state = initGameForFaction('an', 'tianming');
    state.characterCodex = {
      't-wei-ying': {
        unlockedAt: 100,
        stories: {
          'wei-ying-court-record': { unlockedAt: 200 },
          'wei-ying-wind-sickness': { unlockedAt: 300 },
        },
      },
    };
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：朝會記事' }));
    expect(screen.getByText(/得見少國主之雄心/)).toBeTruthy();
    expect(screen.getByText(/五月初三 魏英/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '返回圖鑑' }));

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：風疾' }));
    expect(screen.getByText(/魏英上將軍病了/)).toBeTruthy();
    expect(screen.getByText(/寡人需要見他/)).toBeTruthy();
  });

  it('可從蕭氏大祁圖鑑切換至李重葛，顯示原始肖像與法家人物篇條件', () => {
    const state = initGameForFaction('xiao', 'tianming');
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '查看人物圖鑑：李重葛，已收錄' }));
    expect(screen.getByRole('heading', { name: '李重葛' })).toBeTruthy();
    expect(screen.getAllByAltText('李重葛原始角色肖像').every((image) => image.getAttribute('src') === '/manus-storage/li-zhongge-character-03_c5921636.jpg')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '查看解鎖條件人物篇：破廟' }));
    expect(screen.getByText('解鎖條件：任命李重葛為司丞，且完成玩家的第一項法家政策。')).toBeTruthy();
  });

  it('由李重葛解鎖通知開啟圖鑑時，直接呈現李重葛人物卡', () => {
    const state = initGameForFaction('xiao', 'tianming');
    state.pendingCodexNotification = {
      entryId: 't-li-zhong-ge',
      title: '風雲史錄・李重葛',
      message: '已收錄李重葛的基本生平、卡牌與人物篇解鎖條件。',
    };
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: '李重葛' })).toBeTruthy();
  });

  it('李重葛兩篇人物篇解鎖後可閱讀使用者指定的正式全文並重看', () => {
    const state = initGameForFaction('xiao', 'tianming');
    state.characterCodex = {
      't-li-zhong-ge': {
        unlockedAt: 100,
        stories: {
          'li-zhongge-ruined-temple': { unlockedAt: 200 },
          'li-zhongge-resist-fields': { unlockedAt: 300 },
        },
      },
    };
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：破廟' }));
    expect(screen.getByText(/大雨滂沱，倉見城外一座破敗的土地廟裡/)).toBeTruthy();
    expect(screen.getByText(/無規矩則無秩序/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '返回圖鑑' }));

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：抗田' }));
    expect(screen.getByText(/樺山郡送來的卷宗/)).toBeTruthy();
    expect(screen.getByText(/大祁何以萬年/)).toBeTruthy();
  });

  it('可切換至白靜伊，顯示原始肖像、兩項安氏條件與正式人物篇', () => {
    const state = initGameForFaction('an', 'tianming');
    state.characterCodex = {
      ...(state.characterCodex || {}),
      't-bai-jing-yi': { unlockedAt: 100, stories: {} },
    };
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '查看人物圖鑑：白靜伊，已收錄' }));
    expect(screen.getByRole('heading', { name: '白靜伊' })).toBeTruthy();
    expect(screen.getAllByAltText('白靜伊原始角色肖像').every((image) => image.getAttribute('src') === '/manus-storage/bai-jingyi-character-04_f93a9925.jpg')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '查看解鎖條件人物篇：丹陽府，寒雨' }));
    expect(screen.getByText('解鎖條件：以安氏丹陽任命白靜伊，並完成一次對蕭氏大祁的出使示好。')).toBeTruthy();
  });

  it('白靜伊兩篇人物篇解鎖後可閱讀與重看使用者指定全文', () => {
    const state = initGameForFaction('an', 'tianming');
    state.characterCodex = {
      't-bai-jing-yi': {
        unlockedAt: 100,
        stories: {
          'bai-jingyi-cold-rain': { unlockedAt: 200 },
          'bai-jingyi-tianwu': { unlockedAt: 300 },
        },
      },
    };
    render(<CharacterCodexPanel state={state} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：丹陽府，寒雨' }));
    expect(screen.getByText(/藥草香壓不住濃重的血腥味/)).toBeTruthy();
    expect(screen.getByText(/若孤今日活下來/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '返回圖鑑' }));

    fireEvent.click(screen.getByRole('button', { name: '閱讀人物篇：天武' }));
    expect(screen.getByText(/煙硝瀰漫的天武城外/)).toBeTruthy();
    expect(screen.getByText(/永遠踏不碎祁人/)).toBeTruthy();
  });

  it('將詳情覆蓋層掛到文件根節點，避免地圖縮放容器裁切', () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(<CharacterCodexPanel state={initGameForFaction('xiao', 'tianming')} onClose={vi.fn()} />, { container: host });

    const dialog = screen.getByRole('dialog', { name: '風雲史錄' });
    expect(dialog.parentElement).toBe(document.body);
    expect(host.contains(dialog)).toBe(false);
  });

  it('人物篇全解鎖後顯示管仲靈蘊，並以二段確認召喚且標示本存檔已使用', () => {
    const state = initGameForFaction('xiao', 'tianming');
    state.characterCodex = {
      ...(state.characterCodex || {}),
      't-jiang-yi': {
        unlockedAt: 100,
        spiritUnlockedAt: 400,
        stories: {
          'jiang-yi-policy': { unlockedAt: 200 },
          'jiang-yi-first-war': { unlockedAt: 300 },
        },
      },
    };
    const onSummonSpirit = vi.fn();
    const { rerender } = render(<CharacterCodexPanel state={state} onClose={vi.fn()} onSummonSpirit={onSummonSpirit} />);

    expect(screen.getByText('管仲')).toBeTruthy();
    expect(screen.getByText('年歲未知')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '召喚管仲' }));
    expect(screen.getByRole('dialog', { name: '召喚管仲確認' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '確認召喚' }));
    expect(onSummonSpirit).toHaveBeenCalledWith('t-jiang-yi');

    rerender(<CharacterCodexPanel state={{ ...state, summonedSpirits: { 't-jiang-yi': { summonedAt: 500, talentId: 'spirit-guan-zhong' } } }} onClose={vi.fn()} onSummonSpirit={onSummonSpirit} />);
    expect(screen.getByText('本存檔已召喚')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '召喚管仲' })).toBeNull();
  });
});
