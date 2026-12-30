import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Clock3,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import { shortToday } from '../utils/format.js';

const NAV = {
  employee: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/attendance', label: 'My Attendance', icon: CalendarCheck },
    { to: '/leaves', label: 'My Leaves', icon: CalendarOff },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/employees', label: 'Employees', icon: Users },
    { to: '/admin/leaves', label: 'Leave Requests', icon: Inbox },
    { to: '/admin/attendance', label: 'Attendance Log', icon: CalendarRange },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  ],
};

const TITLES = {
  '/dashboard': ['Dashboard', 'Your workday at a glance'],
  '/attendance': ['My Attendance', 'Daily check-ins, hours and monthly summary'],
  '/leaves': ['My Leaves', 'Apply for leave and track approvals'],
  '/admin': ['Overview', 'Company-wide attendance and pending actions'],
  '/admin/employees': ['Employees', 'Team directory and account management'],
  '/admin/leaves': ['Leave Requests', 'Review, approve or reject leave applications'],
  '/admin/attendance': ['Attendance Log', 'Date-wise attendance records for every employee'],
  '/admin/reports': ['Reports', 'Monthly attendance reports and percentages'],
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
  const [title, subtitle] = TITLES[location.pathname] || ['Attendly', 'Attendance & Leave Management'];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      {drawerOpen ? <div className="sidebar-overlay" onClick={() => setDrawerOpen(false)} aria-hidden="true" /> : null}

      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-mark">
            <Clock3 size={21} strokeWidth={2.5} />
          </span>
          <div>
            <div className="brand-name">Attendly</div>
            <div className="brand-caption">Time &amp; Leave</div>
          </div>
          <button
            type="button"
            className="icon-btn sidebar-close"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <div className="nav-section">
          <div className="nav-label">{isAdmin ? 'Administration' : 'Workspace'}</div>
          <nav className="nav-list">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <item.icon size={18} strokeWidth={2.1} className="nav-icon" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="sidebar-spacer" />

        <div className="sidebar-tip">
          <div className="sidebar-tip-title">{isAdmin ? 'Stay on top of approvals' : 'Stay in rhythm'}</div>
          <div className="sidebar-tip-text">
            {isAdmin
              ? 'Pending leave requests surface on your overview. Approve or reject them in one click.'
              : 'Check in when you start, check out when you wrap up. We handle the hours and percentages.'}
          </div>
        </div>

        <div className="sidebar-footer">
          <Avatar name={user?.full_name || ''} size={36} variant="dark" />
          <div className="sidebar-user">
            <div className="sidebar-user-name">{user?.full_name}</div>
            <div className="sidebar-user-role">
              {isAdmin ? 'Administrator' : `${user?.designation || 'Employee'} · ${user?.employee_code || ''}`}
            </div>
          </div>
          <button type="button" className="icon-btn logout-btn" onClick={handleLogout} title="Sign out" aria-label="Sign out">
            <LogOut size={17} />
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
            <div>
              <div className="topbar-title">{title}</div>
              <div className="topbar-sub">{subtitle}</div>
            </div>
          </div>
          <div className="topbar-right">
            <span className="date-chip">
              <CalendarDays size={15} />
              {shortToday()}
            </span>
            <Avatar name={user?.full_name || ''} size={36} />
          </div>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
