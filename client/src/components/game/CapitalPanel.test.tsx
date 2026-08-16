// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { FACTIONS, POLICY_TREES, TALENTS } from '../../../../shared/gameData';

const { gameContextMock } = vi.hoisted(() => ({ gameContextMock: { current: null as any } }));

vi.mock('../../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/GameContext')>();
  return { ...actual, useGame: () => gameContextMock.current };
});

import { CAPITAL_PANEL_GROUP_LABELS, CapitalPanel, PolicyDetailDialog } from './CapitalPanel';

function buildCapitalTestState(capitalPanelTab: 'jifu' | 'policy' | 'court'): any {
  const player = {
    id: 'han', name: FACTIONS.han.name, ruler: FACTIONS.han.ruler, color: FACTIONS.han.color,
    cities: ['E-1'], capital: 'E-1', food: 60000, nationalPower: 72,
    atWarWith: [], allies: [], relations: { an: 20 }, peaceCooldownUntil: {},
    vassalOf: null, vassals: [],
  };
  const neighbour = {
    id: 'an', name: FACTIONS.an.name, ruler: FACTIONS.an.ruler, color: FACTIONS.an.color,
    cities: ['A-1'], capital: 'A-1', food: 30000, nationalPower: 55,
    atWarWith: [], allies: [], relations: { han: 20 }, peaceCooldownUntil: {},
    vassalOf: null, vassals: [],
  };
  return {
    playerFactionId: 'han', capitalPanelTab,
    factions: { han: player, an: neighbour },
    cities: { 'E-1': { id: 'E-1', name: '汐州府' }, 'A-1': { id: 'A-1', name: '丹陽府' } },
    armies: {}, hegemonyState: { hegemonId: null, rankLeaderId: null },
    completedPolicies: { han: [] }, activePolicies: {}, recruitedTalents: {},
    courtTalents: { han: [] as Array<{ talentId: string; role: string; officeId?: string }> }, talentAssignments: {},
    gameYear: 1416,
  };
}

describe('CapitalPanel 都城機構分類', () => {
  it('依指定順序保留朝堂、政策律令與內閣三組入口', () => {
    expect(CAPITAL_PANEL_GROUP_LABELS).toEqual(['朝堂', '政策律令', '內閣']);
  });
});

describe('PolicyDetailDialog 政策詳情視窗', () => {
  it('呈現政策效果、執行門檻、成本與可指派朝臣', () => {
    const policy = POLICY_TREES[0];
    const html = renderToStaticMarkup(
      <PolicyDetailDialog
        policy={policy}
        playerFood={policy.cost + 500}
        activeProgress={undefined}
        completed={false}
        locked={false}
        ministers={[{ id: 'minister-1', name: '測試朝臣', attrs: ['政'], strategy: 4 }]}
        selectedMinisterId="minister-1"
        onSelectMinister={vi.fn()}
        onClose={vi.fn()}
        onStart={vi.fn()}
      />,
    );

    expect(html).toContain(`${policy.name}政策詳情`);
    expect(html).toContain('正面效果');
    expect(html).toContain('負面效果');
    expect(html).toContain('執行門檻');
    expect(html).toContain('消耗成本');
    expect(html).toContain('指派朝臣');
    expect(html).toContain('測試朝臣');
    expect(html).toContain('指派朝臣並施行');
  });
});

describe('CapitalPanel 都城分組與政策樹互動', () => {
  it('實際渲染三組機構入口與稷府精簡功能說明，且不再顯示評比規則', () => {
    gameContextMock.current = { state: buildCapitalTestState('jifu'), dispatch: vi.fn() };
    render(<CapitalPanel />);

    expect(screen.getAllByText('朝堂')).toHaveLength(2);
    expect(screen.getAllByText('政策律令')).toHaveLength(2);
    expect(screen.getByText('內閣')).toBeTruthy();
    expect(screen.getByText(/稷府掌列國國情、邦交與霸主關係/)).toBeTruthy();
    expect(screen.queryByText(/AI國家/)).toBeNull();
    expect(screen.queryByText(/有效城池/)).toBeNull();
  });

  it('點擊政策樹節點後開啟詳情視窗，呈現效果、門檻、成本與可指派朝臣', () => {
    const rootPolicy = POLICY_TREES.find(policy => !policy.prerequisite)!;
    const matchingTalent = TALENTS.find(talent => talent.faction === 'han' && talent.attrs.some(attr => rootPolicy.requiredAttr.includes(attr)))!;
    const state = buildCapitalTestState('policy');
    state.courtTalents.han = [{ talentId: matchingTalent.id, role: 'minister' }];
    gameContextMock.current = { state, dispatch: vi.fn() };
    render(<CapitalPanel />);

    fireEvent.click(screen.getByText(rootPolicy.name));

    expect(screen.getByRole('dialog', { name: `${rootPolicy.name}政策詳情` })).toBeTruthy();
    expect(screen.getByText('正面效果')).toBeTruthy();
    expect(screen.getByText('負面效果')).toBeTruthy();
    expect(screen.getByText('執行門檻：', { exact: false })).toBeTruthy();
    expect(screen.getByText('消耗成本：', { exact: false })).toBeTruthy();
    expect(screen.getByText('指派朝臣（依智略排序；僅限已任官朝臣，執行期間不可處理其他任務）')).toBeTruthy();
    expect(screen.getByRole('option', { name: new RegExp(matchingTalent.name) })).toBeTruthy();
  });
});

describe('CapitalPanel 行動端重大決策確認', () => {
  it('僭越必須先顯示資格、成本與後果，再發出既有 action', () => {
    const state = buildCapitalTestState('jifu');
    state.hegemonyState = { hegemonId: null, rankLeaderId: 'han' };
    const dispatch = vi.fn();
    gameContextMock.current = { state, dispatch };
    render(<CapitalPanel mobile />);

    fireEvent.click(screen.getByText('僭越'));
    expect(screen.getByText('第 2 步：確認重大決策')).toBeTruthy();
    expect(screen.getByText('詔告天下，正式僭越')).toBeTruthy();
    expect(screen.getByText('前置條件')).toBeTruthy();
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'PROCLAIM_HEGEMONY' });

    fireEvent.click(screen.getByText('確認僭越'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'PROCLAIM_HEGEMONY' });
  });

  it('解鎖客卿與驅逐人才均先經確認卡才觸發 action', () => {
    const guestState = buildCapitalTestState('jifu');
    guestState.capitalPanelTab = 'court';
    guestState.guestOfficerSlots = 2;
    guestState.completedPolicies = { han: ['p1', 'p2', 'p3', 'p4', 'p5'] } as any;
    const guestDispatch = vi.fn();
    gameContextMock.current = { state: guestState, dispatch: guestDispatch };
    const { unmount } = render(<CapitalPanel mobile />);

    fireEvent.click(screen.getByText('解鎖客卿'));
    expect(screen.getByText(/解鎖第 3 席客卿/)).toBeTruthy();
    fireEvent.click(screen.getByText('確認解鎖'));
    expect(guestDispatch).toHaveBeenCalledWith({ type: 'UNLOCK_GUEST_OFFICER', factionId: 'han' });
    unmount();

    const talent = TALENTS.find((candidate) => candidate.faction === 'han')!;
    const expelState = buildCapitalTestState('jifu');
    expelState.capitalPanelTab = 'court';
    expelState.courtTalents = { han: [{ talentId: talent.id, role: 'idle' }] };
    expelState.recruitedTalents = { [talent.id]: talent };
    const expelDispatch = vi.fn();
    gameContextMock.current = { state: expelState, dispatch: expelDispatch };
    render(<CapitalPanel mobile />);

    fireEvent.click(screen.getByText('禮賢館（1）'));
    fireEvent.click(screen.getByText('驅逐'));
    expect(screen.getByText(new RegExp(`驅逐「${talent.name}」`))).toBeTruthy();
    fireEvent.click(screen.getByText('確認驅逐'));
    expect(expelDispatch).toHaveBeenCalledWith({ type: 'EXPEL_IDLE_TALENT', factionId: 'han', talentId: talent.id });
  });
});
