import { Check, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';
import { getApiErrorMessage } from '../utils/formatScore';

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const passwordRules = [
    { label: 'At least 6 characters', valid: password.length >= 6 },
    { label: 'At least one letter (A–Z, a–z)', valid: /[A-Za-z]/.test(password) },
    { label: 'At least one number (0–9)', valid: /\d/.test(password) },
    { label: 'At least one special character (e.g. @, #, !)', valid: /[^A-Za-z0-9\s]/.test(password) },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const normalizedEmail = email.trim().toLowerCase();
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    const failingRule = passwordRules.find((r) => !r.valid);
    if (failingRule) {
      setError(`Password requirement not met: ${failingRule.label}.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await signup({ name: name.trim(), email: normalizedEmail, password });
      navigate('/matches/demo', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <h4 className="fw-bold text-center mb-1">Create Fan Account</h4>
      <p className="text-muted small text-center mb-4">Join Krikbuzz Live in seconds.</p>

      <ErrorMessage message={error} />

      <div className="mb-3">
        <label htmlFor="signup-name" className="form-label small fw-semibold text-secondary">
          Full Name
        </label>
        <input
          id="signup-name"
          type="text"
          className="form-control"
          style={{ minHeight: 44 }}
          placeholder="Your name"
          minLength={2}
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoComplete="name"
        />
      </div>

      <div className="mb-3">
        <label htmlFor="signup-email" className="form-label small fw-semibold text-secondary">
          Email Address
        </label>
        <input
          id="signup-email"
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

      <div className="mb-3">
        <label htmlFor="signup-password" className="form-label small fw-semibold text-secondary">
          Password
        </label>
        <input
          id="signup-password"
          type="password"
          className="form-control"
          style={{ minHeight: 44 }}
          placeholder="Min 6 chars, letter, number & symbol"
          minLength={6}
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="new-password"
        />
        <ul className="list-unstyled mt-2 mb-0 small">
          {passwordRules.map((rule) => (
            <li
              key={rule.label}
              className={`d-flex align-items-center gap-1 ${
                rule.valid ? 'text-success' : 'text-muted'
              }`}
              style={{ fontSize: '0.78rem' }}
            >
              {rule.valid ? <Check size={13} /> : <X size={13} />}
              <span>{rule.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mb-4">
        <label htmlFor="signup-confirm" className="form-label small fw-semibold text-secondary">
          Confirm Password
        </label>
        <input
          id="signup-confirm"
          type="password"
          className="form-control"
          style={{ minHeight: 44 }}
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          autoComplete="new-password"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="btn btn-kb-green w-100 d-inline-flex align-items-center justify-content-center gap-2"
      >
        <UserPlus size={17} />
        {submitting ? 'Creating Account...' : 'Create Account'}
      </button>

      <div className="text-center small text-muted mt-4">
        Already have an account?{' '}
        <Link to="/login" className="fw-semibold text-decoration-none" style={{ color: '#00a859' }}>
          Sign In
        </Link>
      </div>
    </form>
  );
}
