import React, { useState, useEffect } from 'react';
import { projectAuditData, csFundamentalsData, zeroToHeroRoadmap, noAiRules } from '../data/honestResetData';
import { useProgress } from '../hooks/useProgress';

export default function HonestResetView({ state, mutateState, addToast }) {
  // Local storage persisted state for Honest Reset metrics
  const [honestState, setHonestState] = useState(() => {
    try {
      const stored = localStorage.getItem('placement_os_honest_reset_v1');
      if (stored) return JSON.parse(stored);
    } catch(e) {}
    return {
      aiFreeStreak: 0,
      bestStreak: 0,
      aiFreeMinutesToday: 0,
      lastStreakDate: '',
      dsaIndependent: 0,
      dsaIndependentEasy: 0,
      dsaIndependentMedium: 0,
      dsaIndependentHard: 0,
      patternsMasteredCount: 0,
      contestsAttended: 0,
      dsaMocks: 0,
      projectMocks: 0,
      hrMocks: 0,
      mockAvgScore: 0,
      dbmsMcq: 0,
      osMcq: 0,
      cnMcq: 0,
      sqlIndependent: 0,
      pythonBasicsConcepts: 0,
      smallProgramsNoAi: 0,
      funnel: {
        appsSent: 1,
        oasReceived: 0,
        oasCleared: 0,
        interviews: 0,
        offers: 0
      }
    };
  });

  // Save honestState to localstorage whenever updated
  useEffect(() => {
    localStorage.setItem('placement_os_honest_reset_v1', JSON.stringify(honestState));
  }, [honestState]);

  // Use progress hooks for project defense checklist items
  const { done: projectChecks, toggle: toggleProjectCheck } = useProgress('honest_project_checks');
  const { done: roadmapChecks, toggle: toggleRoadmapCheck } = useProgress('honest_roadmap_checks');

  // Helper to update honestState keys
  const updateHonestKey = (key, val) => {
    setHonestState(prev => {
      const numVal = Math.max(0, Number(val) || 0);
      const next = { ...prev, [key]: numVal };
      if (key === 'aiFreeStreak' && numVal > prev.bestStreak) {
        next.bestStreak = numVal;
      }
      return next;
    });
  };

  const handleResetStreak = () => {
    if (window.confirm('Reset your AI-Free Streak to 0 days? Honesty is key to true interview preparation!')) {
      setHonestState(prev => ({ ...prev, aiFreeStreak: 0 }));
      if (addToast) addToast('AI-Free streak reset. Back to work — build true independent skill!', 'var(--coral)');
    }
  };

  const handleIncrementStreak = () => {
    setHonestState(prev => {
      const nextStreak = prev.aiFreeStreak + 1;
      const nextBest = Math.max(prev.bestStreak, nextStreak);
      return { ...prev, aiFreeStreak: nextStreak, bestStreak: nextBest };
    });
    if (addToast) addToast('🔥 Awesome! +1 day added to your AI-Free Streak!');
  };

  // Calculate project readiness score for each project
  const getProjectReadiness = (projectId) => {
    const proj = projectAuditData.find(p => p.id === projectId);
    if (!proj) return 0;
    const totalQ = proj.questions.length + 2; // questions + explain + rebuild
    let checkedCount = 0;
    if (projectChecks.has(`${projectId}_explain`)) checkedCount++;
    if (projectChecks.has(`${projectId}_rebuild`)) checkedCount++;
    proj.questions.forEach(q => {
      if (projectChecks.has(`${projectId}_${q.id}`)) checkedCount++;
    });
    return Math.round((checkedCount / totalQ) * 100);
  };

  // Expanded project accordion state
  const [openProjectAccordion, setOpenProjectAccordion] = useState('tataSteel');

  return (
    <div style={{ animation: 'fade-in 0.4s ease-out' }}>
      {/* HEADER BANNER */}
      <div className="card" style={{ marginBottom: '24px', background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(245, 158, 11, 0.08) 100%)', borderLeft: '4px solid #EF4444' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span className="badge b-red" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                🔥 Reality Check & Honest Reset
              </span>
              <span className="badge b-amber" style={{ fontSize: '10px' }}>
                Zero-to-Hero Strategy
              </span>
            </div>
            <h1 style={{ fontFamily: 'var(--display)', fontSize: '22px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
              The Honest Reset: AI-Free Interview Readiness
            </h1>
            <div style={{ fontSize: '13px', color: 'var(--t2)', marginTop: '4px', maxWidth: '850px', lineHeight: 1.5 }}>
              Your resume reads like a 2-3 yr experienced engineer. To pass 15 LPA+ technical interviews, you must transition from AI-assisted code to 100% independent DSA, CS fundamentals, and deep code explanation ability.
            </div>
          </div>
        </div>

        {/* BRUTAL REALITY COMPARISON TABLE */}
        <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
          <div style={{ fontFamily: 'var(--mono)', fontSize: '11px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', marginBottom: '10px' }}>
            Interview Stage Reality Checklist
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
            <div style={{ background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)' }}>
              <div style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: '#10B981', fontWeight: 700 }}>1. Resume Shortlist</div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', marginTop: '2px' }}>✅ Strong (Goldman GS, Tata Steel)</div>
              <div style={{ fontSize: '11px', color: 'var(--t2)', marginTop: '2px' }}>Resume will get you through the front door</div>
            </div>
            <div style={{ background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)' }}>
              <div style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: '#EF4444', fontWeight: 700 }}>2. Online Assessment (OA)</div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', marginTop: '2px' }}>⚠️ Target: 100+ Solves</div>
              <div style={{ fontSize: '11px', color: 'var(--t2)', marginTop: '2px' }}>Timed DSA, SQL & Aptitude (No AI allowed)</div>
            </div>
            <div style={{ background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)' }}>
              <div style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: '#F59E0B', fontWeight: 700 }}>3. Technical Interview</div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', marginTop: '2px' }}>🎯 100% Code Defense</div>
              <div style={{ fontSize: '11px', color: 'var(--t2)', marginTop: '2px' }}>Live coding + line-by-line project deep dive</div>
            </div>
          </div>
        </div>
      </div>

      {/* METRICS & TRACKERS GRID */}
      <div style={{ marginBottom: '24px' }}>
        <h3 style={{ fontFamily: 'var(--mono)', fontSize: '11px', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '1.5px', marginBottom: '14px' }}>
          Honesty Metrics & AI-Free Trackers
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          {/* AI-FREE STREAK WIDGET */}
          <div className="card" style={{ borderLeft: '4px solid var(--electric)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--t2)', textTransform: 'uppercase' }}>
                AI-Free Streak
              </span>
              <span className="badge b-blue" style={{ fontSize: '9px' }}>Target: 30 Days</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '6px' }}>
              <span style={{ fontSize: '32px', fontWeight: 900, color: 'var(--electric)', fontFamily: 'var(--display)' }}>
                {honestState.aiFreeStreak}
              </span>
              <span style={{ fontSize: '13px', color: 'var(--t2)', fontWeight: 600 }}>days without AI coding</span>
            </div>

            <div style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'var(--mono)', marginBottom: '14px' }}>
              Best Streak: <strong>{honestState.bestStreak} days</strong>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleIncrementStreak}
                className="btn btn-primary"
                style={{ flex: 1, fontSize: '11px', padding: '6px' }}
              >
                +1 Day AI-Free ✓
              </button>
              <button
                onClick={handleResetStreak}
                className="btn btn-ghost"
                style={{ fontSize: '11px', padding: '6px 10px', color: '#EF4444' }}
              >
                Reset 🔄
              </button>
            </div>
          </div>

          {/* AI-FREE DAILY TIMER */}
          <div className="card" style={{ borderLeft: '4px solid var(--gold)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--t2)', textTransform: 'uppercase' }}>
                No-AI Coding Minutes Today
              </span>
              <span className="badge b-amber" style={{ fontSize: '9px' }}>Daily Goal: 120m</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '6px' }}>
              <span style={{ fontSize: '32px', fontWeight: 900, color: 'var(--gold)', fontFamily: 'var(--display)' }}>
                {honestState.aiFreeMinutesToday}
              </span>
              <span style={{ fontSize: '13px', color: 'var(--t2)', fontWeight: 600 }}>mins coded solo</span>
            </div>

            <div className="pbar" style={{ marginBottom: '12px' }}>
              <div className="pfill" style={{ width: `${Math.min(100, Math.round((honestState.aiFreeMinutesToday / 120) * 100))}%`, backgroundColor: 'var(--gold)' }}></div>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={() => updateHonestKey('aiFreeMinutesToday', honestState.aiFreeMinutesToday + 30)} className="btn btn-ghost btn-sm" style={{ flex: 1 }}>+30m</button>
              <button onClick={() => updateHonestKey('aiFreeMinutesToday', honestState.aiFreeMinutesToday + 60)} className="btn btn-ghost btn-sm" style={{ flex: 1 }}>+60m</button>
              <button onClick={() => updateHonestKey('aiFreeMinutesToday', 0)} className="btn btn-ghost btn-sm" style={{ color: 'var(--t3)' }}>Clear</button>
            </div>
          </div>

          {/* INDEPENDENT DSA SOLVES */}
          <div className="card" style={{ borderLeft: '4px solid #10B981' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--t2)', textTransform: 'uppercase' }}>
                Independent Solves (No AI)
              </span>
              <span className="badge b-green" style={{ fontSize: '9px' }}>Target: 120+</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '8px' }}>
              <span style={{ fontSize: '32px', fontWeight: 900, color: '#10B981', fontFamily: 'var(--display)' }}>
                {honestState.dsaIndependent}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--t2)' }}>problems solved cold</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginTop: '6px' }}>
              <div style={{ background: 'var(--bg)', padding: '4px 6px', borderRadius: '4px', textAlign: 'center' }}>
                <span style={{ fontSize: '9px', color: '#10B981', display: 'block', fontWeight: 700 }}>Easy</span>
                <input
                  type="number"
                  min="0"
                  value={honestState.dsaIndependentEasy}
                  onChange={(e) => {
                    const easy = Number(e.target.value) || 0;
                    setHonestState(prev => ({
                      ...prev,
                      dsaIndependentEasy: easy,
                      dsaIndependent: easy + prev.dsaIndependentMedium + prev.dsaIndependentHard
                    }));
                  }}
                  style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'center', color: 'var(--t1)', fontWeight: 700, fontSize: '13px' }}
                />
              </div>
              <div style={{ background: 'var(--bg)', padding: '4px 6px', borderRadius: '4px', textAlign: 'center' }}>
                <span style={{ fontSize: '9px', color: '#F59E0B', display: 'block', fontWeight: 700 }}>Medium</span>
                <input
                  type="number"
                  min="0"
                  value={honestState.dsaIndependentMedium}
                  onChange={(e) => {
                    const med = Number(e.target.value) || 0;
                    setHonestState(prev => ({
                      ...prev,
                      dsaIndependentMedium: med,
                      dsaIndependent: prev.dsaIndependentEasy + med + prev.dsaIndependentHard
                    }));
                  }}
                  style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'center', color: 'var(--t1)', fontWeight: 700, fontSize: '13px' }}
                />
              </div>
              <div style={{ background: 'var(--bg)', padding: '4px 6px', borderRadius: '4px', textAlign: 'center' }}>
                <span style={{ fontSize: '9px', color: '#EF4444', display: 'block', fontWeight: 700 }}>Hard</span>
                <input
                  type="number"
                  min="0"
                  value={honestState.dsaIndependentHard}
                  onChange={(e) => {
                    const hard = Number(e.target.value) || 0;
                    setHonestState(prev => ({
                      ...prev,
                      dsaIndependentHard: hard,
                      dsaIndependent: prev.dsaIndependentEasy + prev.dsaIndependentMedium + hard
                    }));
                  }}
                  style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'center', color: 'var(--t1)', fontWeight: 700, fontSize: '13px' }}
                />
              </div>
            </div>
          </div>

          {/* MOCK INTERVIEWS & CONTESTS */}
          <div className="card" style={{ borderLeft: '4px solid #A855F7' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--t2)', textTransform: 'uppercase' }}>
                Mocks & Timed Contests
              </span>
              <span className="badge b-purple" style={{ fontSize: '9px' }}>Phase 5</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '4px' }}>
              <div>
                <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>Mock Interviews</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                  <input
                    type="number"
                    min="0"
                    value={honestState.dsaMocks}
                    onChange={(e) => updateHonestKey('dsaMocks', e.target.value)}
                    style={{ width: '50px', background: 'var(--bg)', border: '1px solid var(--border3)', borderRadius: '4px', padding: '4px', textAlign: 'center', color: 'var(--t1)', fontWeight: 800 }}
                  />
                  <span style={{ fontSize: '11px', color: 'var(--t2)' }}>done</span>
                </div>
              </div>
              <div>
                <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>Timed Contests</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                  <input
                    type="number"
                    min="0"
                    value={honestState.contestsAttended}
                    onChange={(e) => updateHonestKey('contestsAttended', e.target.value)}
                    style={{ width: '50px', background: 'var(--bg)', border: '1px solid var(--border3)', borderRadius: '4px', padding: '4px', textAlign: 'center', color: 'var(--t1)', fontWeight: 800 }}
                  />
                  <span style={{ fontSize: '11px', color: 'var(--t2)' }}>attended</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PHASE 0: THE PROJECT CONFESSION AUDIT */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <span className="badge b-amber" style={{ fontSize: '9px', marginBottom: '4px' }}>
              Phase 0 Project Defense Audit
            </span>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: '18px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
              The "AI Confession" Project Defense Checklists
            </h2>
            <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '2px' }}>
              Read every line of your project code. Be ready to defend model choice, feature engineering, and trade-offs in live technical rounds.
            </div>
          </div>
        </div>

        {/* PROJECT READINESS SUMMARY TABLE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {projectAuditData.map(proj => {
            const readinessPct = getProjectReadiness(proj.id);
            const isOpen = openProjectAccordion === proj.id;

            return (
              <div
                key={proj.id}
                style={{
                  border: isOpen ? '1px solid var(--electric)' : '1px solid var(--border)',
                  borderRadius: 'var(--rs)',
                  background: 'var(--bg2)',
                  overflow: 'hidden',
                  transition: 'all 0.2s ease'
                }}
              >
                {/* ACCORDION HEADER */}
                <div
                  onClick={() => setOpenProjectAccordion(isOpen ? null : proj.id)}
                  style={{
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    background: isOpen ? 'rgba(59, 130, 246, 0.05)' : 'transparent'
                  }}
                >
                  <div style={{ flex: 1, marginRight: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
                        {proj.name}
                      </h3>
                      <span style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>
                        {proj.tech}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '2px' }}>
                      {proj.subtitle}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'var(--mono)', textTransform: 'uppercase', display: 'block' }}>
                        Defense Readiness
                      </span>
                      <span style={{ fontSize: '15px', fontWeight: 800, color: readinessPct === 100 ? '#10B981' : readinessPct > 50 ? 'var(--gold)' : '#EF4444', fontFamily: 'var(--display)' }}>
                        {readinessPct}%
                      </span>
                    </div>
                    <span style={{ fontSize: '14px', color: 'var(--t3)' }}>{isOpen ? '▲' : '▼'}</span>
                  </div>
                </div>

                {/* ACCORDION CONTENT */}
                {isOpen && (
                  <div style={{ padding: '16px 18px', borderTop: '1px solid var(--border)', background: 'var(--bg)' }}>
                    {/* INDEPENDENT CODE REBUILD & EXPLANATION CHECKBOXES */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px', marginBottom: '16px', background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={projectChecks.has(`${proj.id}_explain`)}
                          onChange={() => toggleProjectCheck(`${proj.id}_explain`)}
                          style={{ width: '16px', height: '16px', accentColor: '#10B981' }}
                        />
                        <div>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', display: 'block' }}>
                            Can I explain every line of code?
                          </span>
                          <span style={{ fontSize: '10px', color: 'var(--t3)' }}>Understands functions, logic, & parameters</span>
                        </div>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={projectChecks.has(`${proj.id}_rebuild`)}
                          onChange={() => toggleProjectCheck(`${proj.id}_rebuild`)}
                          style={{ width: '16px', height: '16px', accentColor: '#10B981' }}
                        />
                        <div>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', display: 'block' }}>
                            Can I rebuild it without AI assistance?
                          </span>
                          <span style={{ fontSize: '10px', color: 'var(--t3)' }}>Able to implement from blank file</span>
                        </div>
                      </label>
                    </div>

                    {/* DEEP DIVE QUESTIONS CHECKLIST */}
                    <div style={{ fontFamily: 'var(--mono)', fontSize: '11px', fontWeight: 700, color: 'var(--t2)', textTransform: 'uppercase', marginBottom: '10px' }}>
                      8 Essential Interview Defense Questions for {proj.name}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {proj.questions.map((q) => {
                        const checkKey = `${proj.id}_${q.id}`;
                        const isDone = projectChecks.has(checkKey);

                        return (
                          <label
                            key={q.id}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '10px',
                              padding: '10px 12px',
                              borderRadius: 'var(--rs)',
                              background: isDone ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg2)',
                              border: isDone ? '1px solid rgba(16, 185, 129, 0.2)' : '1px solid var(--border)',
                              cursor: 'pointer',
                              transition: 'all 0.15s'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isDone}
                              onChange={() => toggleProjectCheck(checkKey)}
                              style={{ width: '16px', height: '16px', marginTop: '2px', accentColor: '#10B981' }}
                            />
                            <div style={{ flex: 1 }}>
                              <span style={{ fontSize: '12px', fontWeight: 600, color: isDone ? 'var(--t3)' : 'var(--t1)', textDecoration: isDone ? 'line-through' : 'none' }}>
                                {q.question}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* PHASE 3: CS FUNDAMENTALS TRACKER */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <span className="badge b-purple" style={{ fontSize: '9px', marginBottom: '4px' }}>
              Phase 3 Core Subjects
            </span>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: '18px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
              CS Fundamentals & SQL Mastery (30% of Interview)
            </h2>
            <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '2px' }}>
              Target 50 MCQ questions per core subject (DBMS, OS, CN) + 20 independent SQL queries.
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          <div style={{ background: 'var(--bg2)', padding: '14px', borderRadius: 'var(--rs)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--t1)' }}>DBMS</span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--electric)' }}>Target: 50 MCQs</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--t3)', margin: '6px 0 10px' }}>
              Normalization, ACID, B+ Trees, Joins & Transactions
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: 'var(--t2)' }}>Solved:</span>
              <input
                type="number"
                min="0"
                max="50"
                value={honestState.dbmsMcq}
                onChange={(e) => updateHonestKey('dbmsMcq', e.target.value)}
                style={{ width: '60px', background: 'var(--bg)', border: '1px solid var(--border3)', borderRadius: '4px', padding: '4px', textAlign: 'center', color: 'var(--t1)', fontWeight: 800 }}
              />
              <span style={{ fontSize: '11px', color: 'var(--t3)' }}>/ 50</span>
            </div>
          </div>

          <div style={{ background: 'var(--bg2)', padding: '14px', borderRadius: 'var(--rs)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--t1)' }}>Operating Systems</span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--electric)' }}>Target: 50 MCQs</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--t3)', margin: '6px 0 10px' }}>
              Processes, Threads, Deadlocks, Paging & CPU Scheduling
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: 'var(--t2)' }}>Solved:</span>
              <input
                type="number"
                min="0"
                max="50"
                value={honestState.osMcq}
                onChange={(e) => updateHonestKey('osMcq', e.target.value)}
                style={{ width: '60px', background: 'var(--bg)', border: '1px solid var(--border3)', borderRadius: '4px', padding: '4px', textAlign: 'center', color: 'var(--t1)', fontWeight: 800 }}
              />
              <span style={{ fontSize: '11px', color: 'var(--t3)' }}>/ 50</span>
            </div>
          </div>

          <div style={{ background: 'var(--bg2)', padding: '14px', borderRadius: 'var(--rs)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--t1)' }}>Computer Networks</span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--electric)' }}>Target: 50 MCQs</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--t3)', margin: '6px 0 10px' }}>
              OSI Model, TCP vs UDP, IP, DNS, HTTP/HTTPS, Routing
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: 'var(--t2)' }}>Solved:</span>
              <input
                type="number"
                min="0"
                max="50"
                value={honestState.cnMcq}
                onChange={(e) => updateHonestKey('cnMcq', e.target.value)}
                style={{ width: '60px', background: 'var(--bg)', border: '1px solid var(--border3)', borderRadius: '4px', padding: '4px', textAlign: 'center', color: 'var(--t1)', fontWeight: 800 }}
              />
              <span style={{ fontSize: '11px', color: 'var(--t3)' }}>/ 50</span>
            </div>
          </div>

          <div style={{ background: 'var(--bg2)', padding: '14px', borderRadius: 'var(--rs)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--t1)' }}>OOP + SQL Solo Queries</span>
              <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--electric)' }}>Target: 20 Queries</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--t3)', margin: '6px 0 10px' }}>
              Complex joins, window functions & 4 pillars of OOP
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: 'var(--t2)' }}>Queries:</span>
              <input
                type="number"
                min="0"
                max="20"
                value={honestState.sqlIndependent}
                onChange={(e) => updateHonestKey('sqlIndependent', e.target.value)}
                style={{ width: '60px', background: 'var(--bg)', border: '1px solid var(--border3)', borderRadius: '4px', padding: '4px', textAlign: 'center', color: 'var(--t1)', fontWeight: 800 }}
              />
              <span style={{ fontSize: '11px', color: 'var(--t3)' }}>/ 20</span>
            </div>
          </div>
        </div>
      </div>

      {/* PHASE 2: THE NO-AI RULE GUIDELINES */}
      <div className="card" style={{ marginBottom: '24px', borderLeft: '4px solid #F59E0B' }}>
        <h2 style={{ fontFamily: 'var(--display)', fontSize: '18px', fontWeight: 800, color: 'var(--t1)', marginBottom: '12px' }}>
          Phase 2: The "No AI" Execution Rules
        </h2>
        <p style={{ fontSize: '12px', color: 'var(--t2)', lineHeight: 1.5, marginBottom: '16px' }}>
          AI gets you a polished resume, but skipping independent failure means skipping real learning. Follow these strict boundaries during DSA & practice hours:
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
          <div style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '14px', borderRadius: 'var(--rs)' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#10B981', display: 'block', marginBottom: '8px' }}>
              ✅ ALLOWED RESOURCES
            </span>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '11px', color: 'var(--t1)', lineHeight: 1.6 }}>
              {noAiRules.allowed.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </div>

          <div style={{ background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '14px', borderRadius: 'var(--rs)' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#EF4444', display: 'block', marginBottom: '8px' }}>
              ❌ NOT ALLOWED DURING PRACTICE
            </span>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '11px', color: 'var(--t1)', lineHeight: 1.6 }}>
              {noAiRules.notAllowed.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
