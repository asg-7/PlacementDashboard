import React, { useState } from 'react';
import { dsaMasterPlanData } from '../../data/dsaMasterPlan';
import { useProgress } from '../../hooks/useProgress';

export default function PythonMasterPlan({ addToast }) {
  const [selectedWeekNum, setSelectedWeekNum] = useState(1);
  const { done: completedDays, toggle: toggleDay, setAll: setDaysState } = useProgress('dsa_python_master_plan');

  const weeks = dsaMasterPlanData.weeks;
  const currentWeek = weeks.find(w => w.week === selectedWeekNum) || weeks[0];

  // Calculate overall stats
  const totalDays = weeks.reduce((sum, w) => sum + w.days.length, 0);
  const completedCount = weeks.reduce((sum, w) => {
    return sum + w.days.filter(d => completedDays.has(d.id)).length;
  }, 0);
  const overallPct = totalDays > 0 ? Math.round((completedCount / totalDays) * 100) : 0;

  const handleToggleDay = (dayId, topic) => {
    toggleDay(dayId);
    if (addToast) {
      const isDone = !completedDays.has(dayId);
      addToast(isDone ? `Completed: ${topic}` : `Unmarked: ${topic}`);
    }
  };

  const handleToggleWeekAll = (weekObj) => {
    const allDone = weekObj.days.every(d => completedDays.has(d.id));
    const dayIds = weekObj.days.map(d => d.id);
    if (allDone) {
      // Uncheck all in this week
      setDaysState(prev => {
        const next = new Set(prev);
        dayIds.forEach(id => next.delete(id));
        return next;
      });
      if (addToast) addToast(`Reset all days for Week ${weekObj.week}`);
    } else {
      // Check all in this week
      setDaysState(prev => {
        const next = new Set(prev);
        dayIds.forEach(id => next.add(id));
        return next;
      });
      if (addToast) addToast(`Marked all days completed for Week ${weekObj.week} 🎉`);
    }
  };

  const getTypeStyle = (type) => {
    switch (type) {
      case 'concept':
        return { bg: 'rgba(59, 130, 246, 0.12)', color: '#60A5FA', border: 'rgba(59, 130, 246, 0.3)', label: '📘 Concept' };
      case 'practice':
        return { bg: 'rgba(16, 185, 129, 0.12)', color: '#34D399', border: 'rgba(16, 185, 129, 0.3)', label: '💻 Practice' };
      case 'mock':
        return { bg: 'rgba(168, 85, 247, 0.12)', color: '#C084FC', border: 'rgba(168, 85, 247, 0.3)', label: '⏱️ Mock / Contest' };
      case 'weekend':
        return { bg: 'rgba(245, 158, 11, 0.12)', color: '#FBBF24', border: 'rgba(245, 158, 11, 0.3)', label: '🔥 Weekend Sprint' };
      case 'rest':
        return { bg: 'rgba(107, 114, 128, 0.12)', color: '#9CA3AF', border: 'rgba(107, 114, 128, 0.3)', label: '☕ Rest & Review' };
      default:
        return { bg: 'var(--bg2)', color: 'var(--t2)', border: 'var(--border)', label: type };
    }
  };

  return (
    <div style={{ animation: 'fade-in 0.4s ease-out' }}>
      {/* HEADER CARD */}
      <div className="card" style={{ marginBottom: '20px', background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.05) 0%, rgba(59, 130, 246, 0.05) 100%)', borderLeft: '4px solid var(--gold)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span className="badge b-amber" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                🐍 Python Edition
              </span>
              <span className="badge b-blue" style={{ fontSize: '10px' }}>
                Zero to Interview Ready
              </span>
            </div>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: '22px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
              {dsaMasterPlanData.title}
            </h2>
            <div style={{ fontSize: '13px', color: 'var(--t2)', marginTop: '4px' }}>
              {dsaMasterPlanData.subtitle}
            </div>
          </div>

          <div style={{ background: 'var(--bg2)', padding: '12px 18px', borderRadius: 'var(--rs)', border: '1px solid var(--border)', textAlign: 'right', minWidth: '200px' }}>
            <div style={{ fontFamily: 'var(--mono)', fontSize: '10px', color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>
              Overall Plan Progress
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px' }}>
              <span style={{ fontSize: '24px', fontWeight: 900, color: overallPct === 100 ? 'var(--volt)' : 'var(--electric)', fontFamily: 'var(--display)' }}>
                {overallPct}%
              </span>
              <div style={{ width: '100px' }}>
                <div className="pbar-lg">
                  <div className="pfill" style={{ width: `${overallPct}%`, backgroundColor: overallPct === 100 ? 'var(--volt)' : 'var(--electric)' }}></div>
                </div>
              </div>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--t2)', fontFamily: 'var(--mono)', marginTop: '4px' }}>
              {completedCount} of {totalDays} days completed
            </div>
          </div>
        </div>

        {/* METADATA STRIP */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', paddingTop: '14px', borderTop: '1px solid var(--border)' }}>
          <div style={{ background: 'var(--bg)', padding: '10px 14px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)' }}>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', display: 'block' }}>Starting Point</span>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t1)' }}>🌱 {dsaMasterPlanData.startingPoint}</span>
          </div>
          <div style={{ background: 'var(--bg)', padding: '10px 14px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)' }}>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', display: 'block' }}>Daily Commitment</span>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--gold)' }}>⏱️ {dsaMasterPlanData.dailyLoad}</span>
          </div>
          <div style={{ background: 'var(--bg)', padding: '10px 14px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)', gridColumn: 'span 2' }}>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', display: 'block' }}>Strategy Note</span>
            <span style={{ fontSize: '11px', color: 'var(--t2)', lineHeight: 1.4 }}>💡 {dsaMasterPlanData.realityCheck}</span>
          </div>
        </div>
      </div>

      {/* CORE RESOURCES CARDS */}
      <div style={{ marginBottom: '24px' }}>
        <h3 style={{ fontFamily: 'var(--mono)', fontSize: '11px', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '1.5px', marginBottom: '12px' }}>
          Core Resources & Curriculums
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
          {dsaMasterPlanData.coreResources.map((res, idx) => (
            <div key={idx} className="card-sm" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', position: 'relative', overflow: 'hidden' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '20px' }}>{res.icon}</span>
                  <span className="badge b-purple" style={{ fontSize: '9px' }}>{res.badge}</span>
                </div>
                <div style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase' }}>{res.category}</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--t1)', marginTop: '2px', marginBottom: '4px' }}>{res.name}</div>
                <div style={{ fontSize: '11px', color: 'var(--t2)', lineHeight: 1.4 }}>{res.desc}</div>
              </div>
              <div style={{ marginTop: '12px', paddingTop: '8px', borderTop: '1px solid var(--border3)', display: 'flex', gap: '8px' }}>
                <a href={res.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ fontSize: '11px', padding: '4px 10px', flex: 1, textCenter: 'center', justifyContent: 'center' }}>
                  Open Link ↗
                </a>
                {res.playlistUrl && (
                  <a href={res.playlistUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ fontSize: '11px', padding: '4px 10px' }}>
                    Playlist ↗
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* WEEK SELECTION TABS */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontFamily: 'var(--mono)', fontSize: '11px', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '1.5px', margin: 0 }}>
            8-Week Master Schedule
          </h3>
          <span style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>
            Select a week to view day-by-day tasks
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
          {weeks.map(w => {
            const wCompleted = w.days.filter(d => completedDays.has(d.id)).length;
            const wTotal = w.days.length;
            const isFullyDone = wCompleted === wTotal;
            const isSelected = w.week === selectedWeekNum;

            return (
              <button
                key={w.week}
                onClick={() => setSelectedWeekNum(w.week)}
                style={{
                  background: isSelected ? 'var(--electric-dim)' : 'var(--bg2)',
                  border: isSelected ? '1.5px solid var(--electric)' : isFullyDone ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid var(--border)',
                  borderRadius: 'var(--rs)',
                  padding: '10px 8px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  position: 'relative'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: isSelected ? 'var(--electric)' : 'var(--t1)', fontFamily: 'var(--mono)' }}>
                    WEEKS {w.week}
                  </span>
                  {isFullyDone ? (
                    <span style={{ fontSize: '10px', color: '#22C55E', fontWeight: 800 }}>✓</span>
                  ) : (
                    <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>{wCompleted}/{wTotal}</span>
                  )}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--t2)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {w.title.replace(/^Week \d+ — /, '')}
                </div>
                <div className="pbar" style={{ marginTop: '6px', height: '3px' }}>
                  <div className="pfill" style={{ width: `${Math.round((wCompleted / wTotal) * 100)}%`, backgroundColor: isFullyDone ? '#22C55E' : 'var(--electric)' }}></div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SELECTED WEEK CARD & DAYS LIST */}
      <div className="card" style={{ marginBottom: '20px', borderLeft: '4px solid var(--electric)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span className="badge b-blue" style={{ fontSize: '10px', fontWeight: 700 }}>
                Week {currentWeek.week} Focus
              </span>
              <span className="badge b-green" style={{ fontSize: '10px' }}>
                🎯 {currentWeek.target}
              </span>
            </div>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: '18px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
              {currentWeek.title}
            </h2>
            <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '2px' }}>
              {currentWeek.subtitle}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {currentWeek.milestone && (
              <div style={{ background: 'var(--volt-dim)', border: '1px solid rgba(173, 255, 47, 0.3)', padding: '6px 12px', borderRadius: 'var(--rs)', textAlign: 'right' }}>
                <span style={{ fontSize: '9px', color: 'var(--volt)', fontFamily: 'var(--mono)', textTransform: 'uppercase', display: 'block' }}>Milestone</span>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--t1)' }}>🏆 {currentWeek.milestone}</span>
              </div>
            )}
            <button
              onClick={() => handleToggleWeekAll(currentWeek)}
              className="btn btn-ghost"
              style={{ fontSize: '11px', padding: '6px 12px' }}
            >
              {currentWeek.days.every(d => completedDays.has(d.id)) ? 'Uncheck All' : 'Mark Week Complete ✓'}
            </button>
          </div>
        </div>

        {/* DAY BY DAY CARDS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {currentWeek.days.map((dayItem) => {
            const isDone = completedDays.has(dayItem.id);
            const styleInfo = getTypeStyle(dayItem.type);

            return (
              <div
                key={dayItem.id}
                onClick={() => handleToggleDay(dayItem.id, dayItem.topic)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '14px',
                  padding: '12px 14px',
                  borderRadius: 'var(--rs)',
                  background: isDone ? 'rgba(34, 197, 94, 0.04)' : 'var(--bg2)',
                  border: isDone ? '1px solid rgba(34, 197, 94, 0.25)' : '1px solid var(--border)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {/* Custom Checkbox */}
                <div style={{ marginTop: '2px' }}>
                  <input
                    type="checkbox"
                    checked={isDone}
                    onChange={() => {}} // handled by parent div onClick
                    style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#22C55E' }}
                  />
                </div>

                {/* Day Details */}
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: isDone ? '#22C55E' : 'var(--t1)', fontFamily: 'var(--mono)' }}>
                      {dayItem.dayLabel}
                    </span>

                    <span
                      style={{
                        fontSize: '9px',
                        fontFamily: 'var(--mono)',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '10px',
                        background: styleInfo.bg,
                        color: styleInfo.color,
                        border: `1px solid ${styleInfo.border}`
                      }}
                    >
                      {styleInfo.label}
                    </span>

                    <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>
                      ⏱️ {dayItem.hours}
                    </span>
                  </div>

                  <div style={{
                    fontSize: '13px',
                    fontWeight: 600,
                    color: isDone ? 'var(--t3)' : 'var(--t1)',
                    textDecoration: isDone ? 'line-through' : 'none',
                    lineHeight: 1.4
                  }}>
                    {dayItem.topic}
                  </div>

                  <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', color: 'var(--t2)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      🎥 <strong>Resource:</strong> {dayItem.video}
                    </span>

                    {dayItem.videoLink && dayItem.videoLink !== '#' && (
                      <a
                        href={dayItem.videoLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="task-resource-link"
                        style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', background: 'var(--bg)', border: '1px solid var(--border3)' }}
                      >
                        Open Resource ↗
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
