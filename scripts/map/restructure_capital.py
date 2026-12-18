p = 'client/src/components/game/CapitalPanel.tsx'
s = open(p, encoding='utf-8').read()


def rep(a, b):
    global s
    assert s.count(a) == 1, (a[:70], s.count(a))
    s = s.replace(a, b)


rep("""    position: mobile ? 'fixed' : 'absolute',
    top: mobile ? 0 : 60,
    left: mobile ? 0 : '50%',
    transform: mobile ? 'none' : 'translateX(-50%)',
    width: mobile ? '100%' : 620,
    height: mobile ? '100%' : undefined,
    maxHeight: mobile ? '100%' : '75vh',""", """    position: mobile ? 'fixed' : 'absolute',
    top: mobile ? 0 : 108,
    left: mobile ? 0 : undefined,
    right: mobile ? undefined : 96,
    bottom: mobile ? undefined : 108,
    width: mobile ? '100%' : 720,
    height: mobile ? '100%' : undefined,
    maxHeight: mobile ? '100%' : undefined,""")
a = s.index("      ) : (\n        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>")
b = s.index("      {/* Court Tab */}")
s = s[:a] + """      ) : (
        <div className="capital-crumb" aria-label="目前位置">
          <span>{CAPITAL_TAB_GROUP[state.capitalPanelTab]}</span>
          <strong>{mobileTabLabel[state.capitalPanelTab]}</strong>
        </div>
      )}
""" + s[b:]
rep("export const CAPITAL_PANEL_GROUP_LABELS = ['朝堂', '政策律令', '內閣'] as const;", """export const CAPITAL_PANEL_GROUP_LABELS = ['朝堂', '政策律令', '內閣'] as const;
const CAPITAL_TAB_GROUP: Record<string, string> = {
  court: CAPITAL_PANEL_GROUP_LABELS[0], policy: CAPITAL_PANEL_GROUP_LABELS[1],
  army: CAPITAL_PANEL_GROUP_LABELS[2], academy: CAPITAL_PANEL_GROUP_LABELS[2], bureau: CAPITAL_PANEL_GROUP_LABELS[2], jifu: CAPITAL_PANEL_GROUP_LABELS[2], royal: CAPITAL_PANEL_GROUP_LABELS[2],
};""")
rep("court: '朝堂', army: '軍府', academy: '學府', bureau: '計府', jifu: '稷府', policy: '政策', royal: '宗府',", "court: '朝堂', army: '軍府', academy: '學府', bureau: '計府', jifu: '稷府', policy: '政策律令', royal: '宗府',")
open(p, 'w', encoding='utf-8').write(s)

p = 'client/src/components/game/TopBar.tsx'
s = open(p, encoding='utf-8').read()
a = s.index("const CAPITAL_TABS:")
b = s.index("const UI_SCALE_STEPS")
s = s[:a] + """type CapitalTabId = 'court' | 'army' | 'academy' | 'bureau' | 'jifu' | 'policy' | 'royal';
const CAPITAL_TAB_GROUPS: { label: string; tabs: { id: CapitalTabId; label: string }[] }[] = [
  { label: '朝堂', tabs: [{ id: 'court', label: '朝堂' }] },
  { label: '政策律令', tabs: [{ id: 'policy', label: '政策' }] },
  { label: '內閣', tabs: [{ id: 'army', label: '軍府' }, { id: 'academy', label: '學府' }, { id: 'jifu', label: '稷府' }, { id: 'bureau', label: '計府' }, { id: 'royal', label: '宗府' }] },
];
const TUTORIAL_TAB: Record<string, CapitalTabId> = { development: 'bureau', minister: 'court', army: 'army', policy: 'policy', diplomacy: 'jifu' };
""" + s[b:]
a = s.index("        {CAPITAL_TABS.map((tab) => {")
b = s.index("        <span className=\"hud-rail-rule\" aria-hidden=\"true\" />")
s = s[:a] + """        {CAPITAL_TAB_GROUPS.map((group, gi) => (
          <div key={group.label} className="hud-rail-group" role="group" aria-label={group.label}>
            {gi === 2 && <span className="hud-rail-label" aria-hidden="true">內閣</span>}
            {group.tabs.map((tab) => {
              const active = Boolean(state.showCapitalPanel) && state.capitalPanelTab === tab.id;
              const tutorialStep = state.activeTutorial ? (state.tutorialProgress?.[state.activeTutorial] || 0) : -1;
              const isTutorialTarget = tutorialStep === 0 && !state.showCapitalPanel && TUTORIAL_TAB[state.activeTutorial || ''] === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={[active ? 'is-active' : '', isTutorialTarget ? 'tutorial-highlight' : ''].filter(Boolean).join(' ') || undefined}
                  data-tutorial-target={isTutorialTarget ? tab.id : undefined}
                  aria-pressed={active}
                  onClick={() => dispatch(active ? { type: 'CLOSE_CAPITAL_PANEL' } : { type: 'OPEN_CAPITAL_PANEL', tab: tab.id })}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        ))}
""" + s[b:]
open(p, 'w', encoding='utf-8').write(s)
