import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Clock3, Eye, EyeOff, Lock, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiErrorMessage } from '../api/client.js';
import { Spinner } from '../components/Loading.jsx';

const DEMO_ACCOUNTS = [
  { label: 'Admin demo', name: 'Meera Kapoor', email: 'admin@attendly.com', password: 'Admin@123', icon: ShieldCheck },
  { label: 'Employee demo', name: 'Aarav Sharma', email: 'aarav@attendly.com', password: 'Employee@123', icon: UserRound },
];

export default function Login() {
  const { user, initializing, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!initializing && user) {
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    }
  }, [user, initializing, navigate]);

  const fillDemo = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const loggedInUser = await login(email.trim(), password);
      navigate(loggedInUser.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err, 'Unable to sign in. Please check your credentials and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-brand">
        <div className="login-brand-top">
          <span className="brand-mark">
            <Clock3 size={21} strokeWidth={2.5} />
          </span>
          <div>
            <div className="brand-name">Attendly</div>
            <div className="brand-caption">Time &amp; Leave</div>
          </div>
        </div>

        <div className="login-brand-body">
          <div>
            <h1 className="login-brand-title">
              Every hour counted.
              <br />
              Every leave <em>tracked.</em>
            </h1>
            <p className="login-brand-copy">
              One calm workspace for daily check-ins, working hours, leave approvals and monthly attendance
              reports — built for teams that value clarity.
            </p>
          </div>

          <div className="login-preview">
            <div className="login-preview-top">
              <span>Today&apos;s punch card</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#c7f36b' }}>
                <span className="live-dot" /> Live
              </span>
            </div>
            <div className="login-preview-time tabular">
              {clock.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div className="login-preview-sub">
              {clock.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })} · You&apos;re checked in
            </div>
            <div className="login-preview-stats">
              <div>
                <div className="login-preview-stat-label">Check-in</div>
                <div className="login-preview-stat-value">09:02 AM</div>
              </div>
              <div>
                <div className="login-preview-stat-label">Hours logged</div>
                <div className="login-preview-stat-value">8h 30m</div>
              </div>
              <div>
                <div className="login-preview-stat-label">Attendance</div>
                <div className="login-preview-stat-value">96.4%</div>
              </div>
            </div>
          </div>
        </div>

        <div className="login-brand-foot">Attendance &amp; Leave Management System · React · Node.js · Express · MySQL</div>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="login-mobile-brand">
            <span className="brand-mark">
              <Clock3 size={21} strokeWidth={2.5} />
            </span>
            <div>
              <div className="brand-name" style={{ color: 'var(--ink)' }}>
                Attendly
              </div>
              <div className="brand-caption" style={{ color: 'var(--muted)' }}>
                Time &amp; Leave
              </div>
            </div>
          </div>

          <h2 className="login-form-title">Welcome back</h2>
          <p className="login-form-sub">Sign in to your workspace to check in, apply for leave and track attendance.</p>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="email">Work email</label>
              <div className="input-icon-wrap">
                <Mail size={17} className="input-icon" />
                <input
                  id="email"
                  type="email"
                  className="input"
                  placeholder="you@company.com"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="input-icon-wrap">
                <Lock size={17} className="input-icon" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={submitting}
                  style={{ paddingRight: 44 }}
                />
                <button
                  type="button"
                  className="icon-btn input-suffix"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="form-error" role="alert">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            ) : null}

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting}>
              {submitting ? (
                <>
                  <Spinner light /> Signing in...
                </>
              ) : (
                <>
                  Sign in <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>

          <div className="login-demo">
            <div className="login-demo-title">Try the demo accounts</div>
            <div className="demo-accounts">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  className="demo-account"
                  onClick={() => fillDemo(account)}
                  disabled={submitting}
                >
                  <strong>
                    <account.icon size={14} /> {account.label}
                  </strong>
                  <span>{account.email}</span>
                  <span>{account.password}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="login-footer-note">Click a demo account to autofill, then press Sign in.</p>
        </div>
      </section>
    </div>
  );
}
