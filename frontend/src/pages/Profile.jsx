import { LogOut, Mail, Shield, User as UserIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Loading } from '../components/Loading';
import { useAuth } from '../hooks/useAuth';

export default function Profile() {
  const { user, loading, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return <Loading label="Loading your profile..." />;
  }

  if (!isAuthenticated) {
    return (
      <div className="kb-card p-5 text-center kb-fade-in">
        <UserIcon size={40} className="text-muted mb-3" />
        <h4 className="fw-bold mb-2">You are not logged in</h4>
        <p className="text-muted small mb-4">Sign in to view your profile, predictions, and chat activity.</p>
        <div className="d-flex justify-content-center gap-2">
          <Link to="/login" className="btn btn-kb-green px-4">
            Login
          </Link>
          <Link to="/signup" className="btn btn-outline-secondary px-4 d-inline-flex align-items-center">
            Sign Up
          </Link>
        </div>
      </div>
    );
  }

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="kb-fade-in" style={{ maxWidth: 640 }}>
      <h3 className="kb-display-font fw-bold mb-3">My Profile</h3>

      <div className="kb-card p-4">
        <div className="d-flex flex-wrap align-items-center gap-3 pb-4 mb-4 border-bottom">
          <div
            className="rounded-circle d-flex align-items-center justify-content-center fw-bold fs-3 text-white flex-shrink-0"
            style={{ width: 64, height: 64, background: 'linear-gradient(135deg, #0b1220, #00a859)' }}
          >
            {(user.name || 'U').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h5 className="fw-bold mb-1 text-truncate">{user.name}</h5>
            <span
              className={`badge rounded-pill ${isAdmin ? 'text-bg-warning' : 'text-bg-success'}`}
            >
              {String(user.role || 'fan').toUpperCase()}
            </span>
          </div>
        </div>

        <div className="d-flex flex-column gap-3 mb-4">
          <div className="d-flex align-items-center gap-3 p-3 rounded-3 bg-light border">
            <UserIcon size={18} className="text-secondary flex-shrink-0" />
            <div>
              <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                FULL NAME
              </div>
              <div className="fw-semibold text-dark">{user.name}</div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-3 p-3 rounded-3 bg-light border">
            <Mail size={18} className="text-secondary flex-shrink-0" />
            <div className="min-w-0">
              <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                EMAIL ADDRESS
              </div>
              <div className="fw-semibold text-dark text-break">{user.email}</div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-3 p-3 rounded-3 bg-light border">
            <Shield size={18} className="text-secondary flex-shrink-0" />
            <div>
              <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                ACCOUNT ROLE
              </div>
              <div className="fw-semibold text-dark text-capitalize">{user.role}</div>
            </div>
          </div>
        </div>

        <div className="d-flex flex-wrap gap-2">
          {isAdmin && (
            <Link to="/admin" className="btn btn-kb-navy px-4 d-inline-flex align-items-center gap-2">
              <Shield size={16} /> Open Admin Dashboard
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="btn btn-danger px-4 d-inline-flex align-items-center gap-2"
            style={{ minHeight: 44 }}
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </div>
    </div>
  );
}
