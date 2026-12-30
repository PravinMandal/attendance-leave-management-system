import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { FullPageLoader } from './components/Loading.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import EmployeeDashboard from './pages/employee/Dashboard.jsx';
import MyAttendance from './pages/employee/MyAttendance.jsx';
import MyLeaves from './pages/employee/MyLeaves.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import Employees from './pages/admin/Employees.jsx';
import LeaveRequests from './pages/admin/LeaveRequests.jsx';
import AttendanceLog from './pages/admin/AttendanceLog.jsx';
import Reports from './pages/admin/Reports.jsx';

function homePath(user) {
  return user?.role === 'admin' ? '/admin' : '/dashboard';
}

function Protected({ roles, children }) {
  const { user, initializing } = useAuth();
  if (initializing) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homePath(user)} replace />;
  return children;
}

function HomeRedirect() {
  const { user, initializing } = useAuth();
  if (initializing) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homePath(user)} replace />;
}

function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="page-loader">
      <div style={{ textAlign: 'center', maxWidth: 380, padding: 20 }}>
        <div className="brand-mark" style={{ margin: '0 auto 16px' }}>
          <span style={{ fontWeight: 800 }}>404</span>
        </div>
        <h2 style={{ fontSize: 24, marginBottom: 6 }}>Page not found</h2>
        <p className="muted small" style={{ marginBottom: 18 }}>
          The page you are looking for does not exist or has been moved.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
          <ArrowLeft size={16} /> Back to home
        </button>
      </div>
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <Protected roles={['employee']}>
            <Layout />
          </Protected>
        }
      >
        <Route path="/dashboard" element={<EmployeeDashboard />} />
        <Route path="/attendance" element={<MyAttendance />} />
        <Route path="/leaves" element={<MyLeaves />} />
      </Route>

      <Route
        element={
          <Protected roles={['admin']}>
            <Layout />
          </Protected>
        }
      >
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/employees" element={<Employees />} />
        <Route path="/admin/leaves" element={<LeaveRequests />} />
        <Route path="/admin/attendance" element={<AttendanceLog />} />
        <Route path="/admin/reports" element={<Reports />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  );
}
