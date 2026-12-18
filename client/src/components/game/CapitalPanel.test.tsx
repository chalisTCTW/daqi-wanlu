// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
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
    const desktop = render(<CapitalPanel />);

    const crumb = desktop.container.querySelector('.capital-crumb')!;
    expect(crumb.textContent).toContain('內閣');
    expect(crumb.textContent).toContain('稷府');
    expect(screen.getByText(/稷府掌列國國情、邦交與霸主關係/)).toBeTruthy();
    desktop.unmount();

    const mobileView = render(<CapitalPanel mobile />);
    expect(within(mobileView.container).getAllByText('朝堂').length).toBeGreaterThan(0);
    const tabbar = mobileView.container.querySelector('.mobile-capital-tabbar')!;
    expect(tabbar.textContent).toContain('政策');
    expect(tabbar.textContent).toContain('稷府');
    expect(screen.queryByText(/AI國家/)).toBeNull();
    expect(screen.queryByText(/有效城池/)).toBeNull();
  });

  it('不在稷府列出已滅且無城池的政權，避免提供失效外交入口', () => {
    const state = buildCapitalTestState('jifu');
    state.factions.an = { ...state.factions.an, cities: [], capital: '', atWarWith: [], allies: [] };
    state.defeatedFactions = { an: { factionId: 'an', originalCapitalId: 'A-1', defeatedAtMonthIndex: 1, defeatedByFactionId: 'han' } };
    gameContextMock.current = { state, dispatch: vi.fn() };
    const view = render(<CapitalPanel />);

    expect(within(view.container).queryByText(new RegExp(FACTIONS.an.name))).toBeNull();
    expect(within(view.container).getAllByText(new RegExp(FACTIONS.han.name)).length).toBeGreaterThan(0);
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

  it('手機政策樹預設收納節點描述與條件，並可展開與收合', () => {
    const policy = POLICY_TREES.find(item => !item.prerequisite)!;
    gameContextMock.current = { state: buildCapitalTestState('policy'), dispatch: vi.fn() };
    const mobileView = render(<CapitalPanel mobile />);
    const panel = within(mobileView.container);

    expect(mobileView.container.querySelector('.mobile-capital-panel')).toBeTruthy();
    expect(panel.queryByText(policy.description)).toBeNull();
    const policyDetailButton = panel.getAllByRole('button', { name: '展開政策詳情' })[0]!;
    expect(policyDetailButton.className).toContain('mobile-court-detail-toggle');
    fireEvent.click(policyDetailButton);
    expect(panel.getByText(policy.description)).toBeTruthy();
    fireEvent.click(panel.getByRole('button', { name: '收起政策詳情' }));
    expect(panel.queryByText(policy.description)).toBeNull();
    mobileView.unmount();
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
    expect(screen.getByRole('button', { name: '展開才能詳情' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '展開才能詳情' }));
    expect(screen.getByRole('button', { name: '收起才能詳情' })).toBeTruthy();
    expect(screen.getByLabelText(/賦糧/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '收起才能詳情' }));
    fireEvent.click(screen.getByText('驅逐'));
    expect(screen.getByLabelText('朝堂手機操作步驟').parentElement?.textContent).toContain('目前：第 3 步');
    expect(screen.getByText(new RegExp(`驅逐「${talent.name}」`))).toBeTruthy();
    fireEvent.click(screen.getByText('確認驅逐'));
    expect(expelDispatch).toHaveBeenCalledWith({ type: 'EXPEL_IDLE_TALENT', factionId: 'han', talentId: talent.id });
  });
});

describe('CapitalPanel 手機稷府詳情收納', () => {
  it('預設收納列國資源詳情，並可透過觸控控制展開與收合', () => {
    gameContextMock.current = { state: buildCapitalTestState('jifu'), dispatch: vi.fn() };
    const mobileView = render(<CapitalPanel mobile />);
    const panel = within(mobileView.container);

    expect(panel.queryByText('中央軍：0')).toBeNull();
    const detailButtons = panel.getAllByRole('button', { name: '展開列國詳情' });
    fireEvent.click(detailButtons[0]!);
    const hasCompactText = (target: string) => (_: string, element: Element | null) => element?.textContent?.replace(/\s/g, '') === target;
    expect(panel.getByText(hasCompactText('中央軍：0'))).toBeTruthy();
    expect(panel.getByText(hasCompactText('糧草：60.0K'))).toBeTruthy();
    fireEvent.click(panel.getByRole('button', { name: '收起列國詳情' }));
    expect(panel.queryByText('中央軍：0')).toBeNull();
    mobileView.unmount();
  });
});

describe('CapitalPanel 行動端政務分頁', () => {
  it.each(['court', 'policy', 'royal', 'jifu'] as const)('%s 分頁以行動端正文與觸控控制容器渲染', (tab) => {
    const state = buildCapitalTestState(tab === 'royal' ? 'court' : tab);
    state.capitalPanelTab = tab;
    gameContextMock.current = { state, dispatch: vi.fn() };
    const mobileView = render(<CapitalPanel mobile />);

    expect(mobileView.container.querySelector('.mobile-capital-panel')).toBeTruthy();
    expect(within(mobileView.container).getByLabelText('行動端操作流程')).toBeTruthy();
    expect(mobileView.container.querySelectorAll('button').length).toBeGreaterThan(0);
    mobileView.unmount();
  });

  it('以全螢幕步驟提示與底部分頁呈現都城機構，並用既有 action 切換分頁', () => {
    const dispatch = vi.fn();
    gameContextMock.current = { state: buildCapitalTestState('court'), dispatch };
    const mobileView = render(<CapitalPanel mobile />);
    const panel = within(mobileView.container);

    expect(panel.getByLabelText('行動端操作流程').textContent).toContain('第 2 步：檢視 朝堂 的條件與影響');
    expect(panel.getByLabelText('都城分頁')).toBeTruthy();
    fireEvent.click(panel.getByRole('button', { name: '政策' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'SET_CAPITAL_TAB', tab: 'policy' });
    fireEvent.click(panel.getByRole('button', { name: '宗府' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'SET_CAPITAL_TAB', tab: 'royal' });
    fireEvent.click(panel.getByRole('button', { name: '返回地圖' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'CLOSE_CAPITAL_PANEL' });
  });

  it('朝堂、政策與宗府分別提供手機專用操作步驟', () => {
    const dispatch = vi.fn();
    const courtState = buildCapitalTestState('court');
    gameContextMock.current = { state: courtState, dispatch };
    const courtView = render(<CapitalPanel mobile />);
    expect(within(courtView.container).getByLabelText('朝堂手機操作步驟').textContent).toContain('選擇名冊');
    fireEvent.click(within(courtView.container).getByRole('button', { name: /禮賢館/ }));
    expect(courtView.container.textContent).toContain('目前：第 2 步');
    courtView.unmount();

    const policyState = buildCapitalTestState('policy');
    gameContextMock.current = { state: policyState, dispatch };
    const policyView = render(<CapitalPanel mobile />);
    expect(within(policyView.container).getByLabelText('政策手機操作步驟').textContent).toContain('指派施行');
    fireEvent.click(within(policyView.container).getByText(POLICY_TREES.find(policy => !policy.prerequisite)!.name));
    expect(policyView.container.textContent).toContain('目前：第 2 步');
    policyView.unmount();

    const royalState = buildCapitalTestState('court') as any;
    royalState.capitalPanelTab = 'royal';
    royalState.factions.han.royalFamily = { monthsSinceLastSearch: 1, consorts: [], pendingConsort: null, lastSearchResult: null, children: [] };
    gameContextMock.current = { state: royalState, dispatch };
    const royalView = render(<CapitalPanel mobile />);
    expect(within(royalView.container).getByLabelText('宗府手機操作步驟').textContent).toContain('尋訪人選');
    fireEvent.click(within(royalView.container).getByRole('button', { name: '尋訪' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'SEARCH_CONSORT', factionId: 'han' });
    expect(royalView.container.textContent).toContain('目前：第 2 步');
    royalView.unmount();
  });

  it('手機政策與宗府在最後確認前不發出 action，確認後才完成施行或迎娶', () => {
    const policy = POLICY_TREES.find(item => !item.prerequisite)!;
    const minister = TALENTS.find(talent => talent.faction === 'han' && talent.attrs.some(attr => policy.requiredAttr.includes(attr)))!;
    const policyState = buildCapitalTestState('policy') as any;
    policyState.courtTalents = { han: [{ talentId: minister.id, role: 'minister' }] };
    const policyDispatch = vi.fn();
    gameContextMock.current = { state: policyState, dispatch: policyDispatch };
    const policyView = render(<CapitalPanel mobile />);
    const policyScreen = within(policyView.container);
    fireEvent.click(policyScreen.getByText(policy.name));
    fireEvent.change(policyScreen.getByRole('combobox'), { target: { value: minister.id } });
    expect(policyView.container.textContent).toContain('目前：第 3 步');
    fireEvent.click(policyScreen.getByRole('button', { name: '指派朝臣並施行' }));
    expect(policyScreen.getByText(`確認施行「${policy.name}」`)).toBeTruthy();
    expect(policyDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'START_POLICY' }));
    fireEvent.click(policyScreen.getByRole('button', { name: '確認施行' }));
    expect(policyDispatch).toHaveBeenCalledWith({ type: 'START_POLICY', policyId: policy.id, ministerId: minister.id });
    policyView.unmount();

    const royalState = buildCapitalTestState('court') as any;
    royalState.capitalPanelTab = 'royal';
    royalState.factions.han.royalFamily = { monthsSinceLastSearch: 1, consorts: [], pendingConsort: { id: 'pending-1', name: '蘭氏', gender: 'female', age: 22 }, lastSearchResult: null, children: [] };
    const royalDispatch = vi.fn();
    gameContextMock.current = { state: royalState, dispatch: royalDispatch };
    const royalView = render(<CapitalPanel mobile />);
    const royalScreen = within(royalView.container);
    fireEvent.click(royalScreen.getByRole('button', { name: /迎娶為皇后/ }));
    expect(royalScreen.getByText('確認迎娶「蘭氏」')).toBeTruthy();
    expect(royalDispatch).not.toHaveBeenCalledWith({ type: 'MARRY_CONSORT', factionId: 'han' });
    fireEvent.click(royalScreen.getByRole('button', { name: '確認迎娶' }));
    expect(royalDispatch).toHaveBeenCalledWith({ type: 'MARRY_CONSORT', factionId: 'han' });
    fireEvent.click(royalScreen.getByRole('button', { name: '返回地圖' }));
    expect(royalDispatch).toHaveBeenCalledWith({ type: 'CLOSE_CAPITAL_PANEL' });
    royalView.unmount();
  });

  it('手機宗府預設收納妃嬪與子嗣名冊，並可展開與收合', () => {
    const royalState = buildCapitalTestState('court') as any;
    royalState.capitalPanelTab = 'royal';
    royalState.factions.han.royalFamily = {
      monthsSinceLastSearch: 1,
      pendingConsort: null,
      lastSearchResult: null,
      consorts: [{ id: 'consort-1', name: '蘭氏', gender: 'female', age: 22, role: 'empress' }],
      children: [{ id: 'child-1', name: '蕭明', gender: 'male', age: 8, attrs: ['儒'], isHeir: true }],
    };
    gameContextMock.current = { state: royalState, dispatch: vi.fn() };
    const royalView = render(<CapitalPanel mobile />);
    const royalScreen = within(royalView.container);

    expect(royalScreen.queryByText('皇后：蘭氏')).toBeNull();
    fireEvent.click(royalScreen.getByRole('button', { name: '展開宗室名冊' }));
    expect(royalScreen.getByText('皇后：蘭氏')).toBeTruthy();
    expect(royalScreen.getByText('公子：蕭明')).toBeTruthy();
    fireEvent.click(royalScreen.getByRole('button', { name: '收起宗室名冊' }));
    expect(royalScreen.queryByText('皇后：蘭氏')).toBeNull();
    royalView.unmount();
  });

  it('靈蘊人才在禮賢館顯示未知年歲與靈類別，且不提供驅逐操作', () => {
    const state = buildCapitalTestState('court') as any;
    state.recruitedTalents = {
      'spirit-guan-zhong': {
        id: 'spirit-guan-zhong', name: '管仲', faction: 'han', attrs: ['神', '法', '兵'],
        age: 0, strategy: 5, source: 'spirit', abilities: { farming: 120, governance: 120, military: 120, stability: 120, diplomacy: 120, engineering: 120 },
      },
    };
    state.courtTalents = { han: [{ talentId: 'spirit-guan-zhong', role: 'idle', yearAppointed: 1416 }] };
    gameContextMock.current = { state, dispatch: vi.fn() };
    const view = render(<CapitalPanel />);

    fireEvent.click(within(view.container).getByRole('button', { name: /禮賢館/ }));
    expect(within(view.container).getByText('靈・年歲未知')).toBeTruthy();
    expect(within(view.container).getByText('靈')).toBeTruthy();
    expect(within(view.container).queryByRole('button', { name: '驅逐' })).toBeNull();
    view.unmount();
  });
});
