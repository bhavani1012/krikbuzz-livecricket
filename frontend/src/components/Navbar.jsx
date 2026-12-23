import { LogOut, Menu, Shield, User, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function Navbar({ sidebarOpen, onToggleSidebar }) {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="kb-navbar d-flex align-items-center justify-content-between px-3 px-lg-4 text-white">
      <div className="d-flex align-items-center gap-2 gap-sm-3">
        <button
          type="button"
          className="btn btn-sm text-white border-0 d-lg-none p-2"
          aria-label="Toggle navigation menu"
          onClick={onToggleSidebar}
        >
          {sidebarOpen ? <X size={22} /> : <Menu size={22} />}
        </button>

        <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none text-white">
          <img src="/logo.png" alt="Krikbuzz Live" className="kb-brand-logo" />
          <div className="lh-1">
            <div className="kb-display-font fw-bold fs-5">
              Krikbuzz <span style={{ color: '#10b981' }}>Live</span>
            </div>
            <div className="text-white-50 d-none d-sm-block" style={{ fontSize: '0.68rem' }}>
              Real-Time Match Centre
            </div>
          </div>
        </Link>
      </div>

      <div className="d-flex align-items-center gap-2">
        {isAuthenticated ? (
          <>
            {isAdmin && (
              <Link
                to="/admin"
                className="btn btn-sm btn-outline-warning d-none d-md-inline-flex align-items-center gap-1"
              >
                <Shield size={15} />
                Admin
              </Link>
            )}
            <Link
              to="/profile"
              className="btn btn-sm btn-outline-light d-inline-flex align-items-center gap-2 px-2 px-sm-3"
              style={{ borderColor: 'rgba(255,255,255,0.22)' }}
            >
              <User size={15} />
              <span className="d-none d-sm-inline text-truncate" style={{ maxWidth: 120 }}>
                {user.name}
              </span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-sm btn-danger d-none d-sm-inline-flex align-items-center gap-1"
              title="Logout"
            >
              <LogOut size={15} />
              <span className="d-none d-md-inline">Logout</span>
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-sm btn-outline-light px-3">
              Login
            </Link>
            <Link to="/signup" className="btn btn-sm btn-kb-green px-3" style={{ minHeight: 34 }}>
              Sign Up
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
