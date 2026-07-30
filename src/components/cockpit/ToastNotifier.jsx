import React from 'react';

export default function ToastNotifier({ toast }) {
  if (!toast) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 9999,
        background: '#05080F',
        border: `1.5px solid ${toast.color || 'var(--electric)'}`,
        borderRadius: 'var(--rs)',
        padding: '12px 18px',
        color: 'var(--t1)',
        fontFamily: 'var(--mono)',
        fontSize: '12px',
        fontWeight: 700,
        boxShadow: `0 0 20px ${toast.color || 'rgba(0, 229, 255, 0.3)'}`,
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        animation: 'slide-up 0.25s ease-out'
      }}
    >
      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: toast.color || 'var(--electric)', boxShadow: `0 0 8px ${toast.color || 'var(--electric)'}` }}></span>
      <span>{toast.message}</span>
    </div>
  );
}
