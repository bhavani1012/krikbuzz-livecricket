import { LogIn } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';
import { getApiErrorMessage } from '../utils/formatScore';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login({ email: email.trim().toLowerCase(), password });
      if (user?.role === 'admin' && redirectTo === '/') {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <h4 className="fw-bold text-center mb-1">Welcome Back</h4>
      <p className="text-muted small text-center mb-4">Sign in to predict, chat, and track your rank.</p>

      <ErrorMessage message={error} />

      <div className="mb-3">
        <label htmlFor="login-email" className="form-label small fw-semibold text-secondary">
          Email Address
        </label>
        <input
          id="login-email"
          type="email"
          className="form-control"
          style={{ minHeight: 44 }}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>

      <div className="mb-4">
        <label htmlFor="login-password" className="form-label small fw-semibold text-secondary">
          Password
        </label>
        <input
          id="login-password"
          type="password"
          className="form-control"
          style={{ minHeight: 44 }}
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="btn btn-kb-green w-100 d-inline-flex align-items-center justify-content-center gap-2"
      >
        <LogIn size={17} />
        {submitting ? 'Signing in...' : 'Sign In'}
      </button>

      <div className="text-center small text-muted mt-4">
        Don&apos;t have an account?{' '}
        <Link to="/signup" className="fw-semibold text-decoration-none" style={{ color: '#00a859' }}>
          Create one
        </Link>
      </div>
    </form>
  );
}
