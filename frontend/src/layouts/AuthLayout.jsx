import { ArrowLeft } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <div className="kb-auth-bg d-flex flex-column justify-content-center align-items-center p-3 p-sm-4">
      <div className="w-100" style={{ maxWidth: 440 }}>
        <div className="d-flex align-items-center justify-content-between mb-3">
          <Link
            to="/"
            className="text-white-50 text-decoration-none d-inline-flex align-items-center gap-2 small"
          >
            <ArrowLeft size={16} /> Back to Match Centre
          </Link>
        </div>

        <div className="kb-card p-4 p-sm-5 border-0 shadow-lg">
          <div className="text-center mb-4">
            <img
              src="/logo.png"
              alt="Krikbuzz Live"
              style={{ width: 52, height: 52, borderRadius: 14 }}
              className="mb-2"
            />
            <div className="kb-display-font fw-bold fs-4 text-dark">
              Krikbuzz <span style={{ color: '#00a859' }}>Live</span>
            </div>
            <div className="text-muted small">Real-Time Cricket Match Centre</div>
          </div>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
