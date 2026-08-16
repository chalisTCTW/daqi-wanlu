import { useState } from 'react';
import { useGame } from '../../contexts/GameContext';

const LOG_COLORS: Record<string, string> = {
  war: '#ff6b4a',
  diplo: '#6aa4ca',
};

export function GameLog() {
  const { state } = useGame();
  const [collapsed, setCollapsed] = useState(false);

  // 只顯示宣戰、佔領、示好、求和等重要事件（war 和 diplo 類型）
  const recentLogs = state.logs
    .filter(log => log.type === 'war' || log.type === 'diplo')
    .slice(-8)
    .reverse();

  return (
    <div style={{
      position: 'absolute',
      bottom: 20,
      left: 20,
      width: collapsed ? 40 : 320,
      maxHeight: collapsed ? 40 : 200,
      background: 'rgba(10,10,20,0.85)',
      border: '1px solid #c4a35a33',
      borderRadius: 8,
      padding: collapsed ? 8 : 10,
      zIndex: 50,
      backdropFilter: 'blur(8px)',
      overflowY: collapsed ? 'hidden' : 'auto',
      fontFamily: "'EduLishu', 'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
      transition: 'width 0.3s ease, max-height 0.3s ease, padding 0.3s ease',
    }}>
      <div
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
        onClick={() => setCollapsed(!collapsed)}
      >
        <span style={{ color: '#c4a35a', fontSize: 11, fontWeight: 'bold', letterSpacing: '0.1em' }}>
          {collapsed ? '展' : '天下大事 ▼'}
        </span>
      </div>
      {!collapsed && (
        <>
          {recentLogs.length === 0 && (
            <div style={{ color: '#5a5040', fontSize: 11, marginTop: 6 }}>天下太平</div>
          )}
          {recentLogs.map(log => (
            <div key={log.id} style={{
              color: LOG_COLORS[log.type] || '#c4b89a',
              fontSize: 11,
              marginBottom: 4,
              padding: '2px 0',
              borderBottom: '1px solid #ffffff08',
            }}>
              {log.text}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
