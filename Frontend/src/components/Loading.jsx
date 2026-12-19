export default function Loading({ message = 'Loading...' }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px',
        color: 'var(--text-secondary)',
        fontSize: '14px',
        gap: '10px',
      }}
    >
      <span className="spinner-dot" aria-hidden="true">⏳</span>
      <span>{message}</span>
    </div>
  )
}

