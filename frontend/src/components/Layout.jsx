import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { todayLong } from '../utils/format.js';

const NAV = {
  employee: [
    { to: '/dashboard', label: 'Dashboard', end: true },
    { to: '/attendance', label: 'My Attendance' },
    { to: '/leaves', label: 'My Leaves' },
  ],
  admin: [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/employees', label: 'Employees' },
    { to: '/admin/leaves', label: 'Leave Requests' },
    { to: '/admin/attendance', label: 'Attendance Log' },
    { to: '/admin/reports', label: 'Reports' },
  ],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  const isAdmin = user?.role === 'admin';
  const navItems = NAV[isAdmin ? 'admin' : 'employee'];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      {drawerOpen ? <div className="sidebar-overlay" onClick={() => setDrawerOpen(false)} aria-hidden="true" /> : null}

      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-mark">A</span>
          <span className="brand-name">Attendly</span>
          <button
            type="button"
            className="icon-btn sidebar-close"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-user-name">{user?.full_name}</div>
            <div className="sidebar-user-role">
              {isAdmin ? 'Administrator' : user?.designation || 'Employee'}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm btn-block" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <span className="topbar-date">{todayLong()}</span>
          </div>
          <div className="topbar-right">{user?.employee_code}</div>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
