export function Loading({ label = 'Loading...' }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center py-5 text-center">
      <div
        className="spinner-border text-success mb-3"
        role="status"
        style={{ width: '2.4rem', height: '2.4rem' }}
      >
        <span className="visually-hidden">{label}</span>
      </div>
      <div className="text-muted fw-medium small">{label}</div>
    </div>
  );
}
