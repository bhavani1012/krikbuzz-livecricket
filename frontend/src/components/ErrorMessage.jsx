import { AlertCircle, RefreshCw } from 'lucide-react';

export function ErrorMessage({ message, onRetry, variant = 'danger' }) {
  if (!message) return null;
  return (
    <div
      className={`alert alert-${variant} d-flex flex-wrap align-items-center justify-content-between gap-2 rounded-3 mb-3`}
      role="alert"
    >
      <div className="d-flex align-items-center gap-2">
        <AlertCircle size={18} className="flex-shrink-0" />
        <span className="small fw-medium">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          className={`btn btn-sm btn-outline-${variant} d-inline-flex align-items-center gap-1`}
          onClick={onRetry}
        >
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
}
