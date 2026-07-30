import React, { useState } from 'react';
import { projectAuditData } from '../../data/honestResetData';

export default function ProjectAutopsy({ state, onNavigate, addToast }) {
  const [selectedProjectId, setSelectedProjectId] = useState('tataSteel');
  const [quizActive, setQuizActive] = useState(false);
  const [quizScore, setQuizScore] = useState(null);
  const [answers, setAnswers] = useState({});

  const activeProject = projectAuditData.find(p => p.id === selectedProjectId) || projectAuditData[0];

  const handleStartQuiz = () => {
    setQuizActive(true);
    setQuizScore(null);
    setAnswers({});
  };

  const handleSubmitQuiz = () => {
    const total = activeProject.questions.length;
    const answeredCount = Object.keys(answers).length;
    const pct = Math.round((answeredCount / total) * 100);
    setQuizScore(pct);
    setQuizActive(false);

    if (addToast) {
      if (pct >= 80) addToast(`Quiz Passed (${pct}%)! Project defense verified ✓`);
      else addToast(`Quiz Incomplete (${pct}%). Study Session Required!`, 'var(--coral)');
    }
  };

  return (
    <div className="card" style={{ marginBottom: '24px', borderLeft: '4px solid var(--electric)' }}>
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
        <div>
          <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--electric)', textTransform: 'uppercase', letterSpacing: '1.5px' }}>
            AUTHENTICITY LOCK & ANTI-AI SLOP INSPECTOR
          </span>
          <h2 style={{ fontFamily: 'var(--display)', fontSize: '18px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
            Project Autopsy & Code Defense Quiz
          </h2>
        </div>
        <span className="badge b-blue" style={{ fontSize: '10px' }}>
          GitHub Code Inspector
        </span>
      </div>

      {/* PROJECT SELECTOR BUTTONS */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {projectAuditData.map(p => (
          <button
            key={p.id}
            onClick={() => {
              setSelectedProjectId(p.id);
              setQuizActive(false);
              setQuizScore(null);
            }}
            className={`btn ${selectedProjectId === p.id ? 'btn-primary' : 'btn-ghost'}`}
            style={{ fontSize: '11px', padding: '6px 12px' }}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* ACTIVE PROJECT CARD DETAILS */}
      <div style={{ background: 'var(--bg2)', padding: '14px', borderRadius: 'var(--rs)', border: '1px solid var(--border)', marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>{activeProject.name}</h3>
          <span style={{ fontSize: '11px', color: 'var(--electric)', fontFamily: 'var(--mono)' }}>{activeProject.tech}</span>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--t2)' }}>{activeProject.subtitle}</div>

        {quizScore !== null && (
          <div style={{ marginTop: '12px', padding: '10px', borderRadius: 'var(--rs)', background: quizScore >= 80 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)', border: quizScore >= 80 ? '1px solid #10B981' : '1px solid #EF4444' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: quizScore >= 80 ? '#10B981' : '#EF4444' }}>
              {quizScore >= 80 ? `✅ DEFENSE VERIFIED SCORE: ${quizScore}%` : `⚠️ STUDY SESSION REQUIRED (${quizScore}% Answered)`}
            </span>
            <div style={{ fontSize: '11px', color: 'var(--t2)', marginTop: '2px' }}>
              {quizScore >= 80 ? 'You can defend this code independently in interviews.' : 'Open your GitHub repository and re-read the function definitions before applying further.'}
            </div>
          </div>
        )}
      </div>

      {/* QUIZ MODE OR START BUTTON */}
      {!quizActive ? (
        <button onClick={handleStartQuiz} className="btn btn-primary" style={{ fontSize: '12px', padding: '8px 16px' }}>
          🧠 Start Code Defense Quiz for {activeProject.name} →
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--gold)', fontFamily: 'var(--mono)' }}>
            Answer these 5 random questions about your code implementation:
          </div>

          {activeProject.questions.slice(0, 5).map((q, idx) => (
            <div key={q.id} style={{ background: 'var(--bg)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border3)' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', marginBottom: '6px' }}>
                {idx + 1}. {q.question}
              </div>
              <textarea
                placeholder="Type your explanation here..."
                rows={2}
                value={answers[q.id] || ''}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                style={{ width: '100%', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '4px', padding: '8px', color: 'var(--t1)', fontSize: '11px', fontFamily: 'var(--mono)', outline: 'none' }}
              />
            </div>
          ))}

          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button onClick={handleSubmitQuiz} className="btn btn-primary" style={{ fontSize: '12px', padding: '8px 16px' }}>
              Submit Autopsy & Verify Defense ✓
            </button>
            <button onClick={() => setQuizActive(false)} className="btn btn-ghost" style={{ fontSize: '12px', padding: '8px 16px' }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
