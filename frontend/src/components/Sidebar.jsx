import {
  Bot,
  History,
  Home,
  MessageSquare,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  User,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/matches/demo', label: 'Live Match Centre', icon: Radio },
  { to: '/history', label: 'History', icon: History },
  { to: '/predictions', label: 'Predictions', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask the Match', icon: Bot },
  { to: '/profile', label: 'Profile', icon: User },
];

export function Sidebar({ open, onClose }) {
  const { isAdmin } = useAuth();

  return (
    <>
      {open && <div className="kb-sidebar-backdrop d-lg-none" onClick={onClose} />}
      <aside className={`kb-sidebar d-flex flex-column ${open ? 'open' : ''}`}>
        <div
          className="text-uppercase text-white-50 fw-semibold px-2 mb-2"
          style={{ fontSize: '0.7rem', letterSpacing: '0.08em' }}
        >
          Match Centre
        </div>
        <nav className="d-flex flex-column gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) => `kb-nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}

          {isAdmin && (
            <>
              <div
                className="text-uppercase text-white-50 fw-semibold px-2 mt-3 mb-1"
                style={{ fontSize: '0.7rem', letterSpacing: '0.08em' }}
              >
                Administration
              </div>
              <NavLink
                to="/admin"
                onClick={onClose}
                className={({ isActive }) => `kb-nav-link ${isActive ? 'active' : ''}`}
              >
                <ShieldCheck size={18} />
                <span>Admin Dashboard</span>
              </NavLink>
            </>
          )}
        </nav>

        <div className="mt-auto pt-4 px-2">
          <div
            className="rounded-3 p-3 small"
            style={{
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
            }}
          >
            <div className="fw-semibold text-white mb-1">Live Demo Active</div>
            <div className="text-white-50" style={{ fontSize: '0.76rem' }}>
              India vs Australia streams real-time deliveries every 3 seconds.
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile bottom quick navigation */}
      <nav className="kb-bottom-nav d-lg-none" aria-label="Quick navigation">
        <NavLink
          to="/"
          end
          className={({ isActive }) => `kb-bottom-link ${isActive ? 'active' : ''}`}
        >
          <Home size={19} />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/matches/demo"
          className={({ isActive }) => `kb-bottom-link ${isActive ? 'active' : ''}`}
        >
          <Radio size={19} />
          <span>Live</span>
        </NavLink>
        <NavLink
          to="/predictions"
          className={({ isActive }) => `kb-bottom-link ${isActive ? 'active' : ''}`}
        >
          <Target size={19} />
          <span>Predict</span>
        </NavLink>
        <NavLink
          to="/chat"
          className={({ isActive }) => `kb-bottom-link ${isActive ? 'active' : ''}`}
        >
          <MessageSquare size={19} />
          <span>Chat</span>
        </NavLink>
        <NavLink
          to="/ask"
          className={({ isActive }) => `kb-bottom-link ${isActive ? 'active' : ''}`}
        >
          <Bot size={19} />
          <span>Ask AI</span>
        </NavLink>
      </nav>
    </>
  );
}
