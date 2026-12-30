export function Spinner({ light = false }) {
  return <span className={`spinner ${light ? 'spinner-light' : ''}`} aria-hidden="true" />;
}

export function LoadingBlock({ label = 'Loading...' }) {
  return (
    <div className="loading-block">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function FullPageLoader() {
  return (
    <div className="page-loader">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <Spinner />
        <span className="muted small">Loading Attendly...</span>
      </div>
    </div>
  );
}
