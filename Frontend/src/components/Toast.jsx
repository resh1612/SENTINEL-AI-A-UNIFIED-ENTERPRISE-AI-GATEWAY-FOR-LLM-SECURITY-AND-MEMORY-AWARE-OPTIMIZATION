export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null

  const palette = {
    success: { bg: 'rgba(16, 185, 129, 0.14)', border: 'rgba(16, 185, 129, 0.45)', color: '#6ee7b7', label: 'OK' },
    error: { bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.45)', color: '#fca5a5', label: 'ERR' },
    warning: { bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.45)', color: '#fcd34d', label: 'WARN' },
    info: { bg: 'rgba(59, 130, 246, 0.14)', border: 'rgba(59, 130, 246, 0.45)', color: '#93c5fd', label: 'INFO' },
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: '16px',
        right: '16px',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        maxWidth: '380px',
      }}
      aria-live="polite"
    >
      {toasts.map((t) => {
        const style = palette[t.type] || palette.info
        return (
          <div
            key={t.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '10px 14px',
              borderRadius: '8px',
              background: '#131317',
              backgroundImage: `linear-gradient(0deg, ${style.bg}, ${style.bg})`,
              border: `1px solid ${style.border}`,
              color: style.color,
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
              fontSize: '13px',
              lineHeight: '1.4',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 600 }}>{style.label}</span>
              <span>{t.message}</span>
            </span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                fontSize: '14px',
                padding: '0 2px',
              }}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )
      })}
    </div>
  )
}
