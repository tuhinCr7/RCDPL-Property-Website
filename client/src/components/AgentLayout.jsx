import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  CalendarClock,
  ChevronLeft,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/RCPDL.png';

const links = [
  ['Dashboard', '/agent', LayoutDashboard, true],
  ['My Projects', '/agent/projects', Building2, false],
  ['My Clients', '/agent/clients', Users, false],
  ['Follow-ups', '/agent/followups', CalendarClock, false],
  ['Activity History', '/agent/activities', Activity, false],
  ['My Profile', '/agent/profile', UserCircle, false],
];

export default function AgentLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const close = () => setOpen(false);

  return (
    <div className="admin-app">
      <aside className={`admin-sidebar ${open ? 'open' : ''}`}>
        <div className="admin-brand">
          <img src={logo} alt="RCPDL" />
          <button onClick={close} aria-label="Close menu"><X size={18} /></button>
        </div>
        <p className="admin-nav-label">Agent Workspace</p>
        <nav>
          {links.map(([label, to, Icon, end]) => (
            <NavLink end={end} key={label} to={to} onClick={close}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <button className="admin-logout" onClick={() => { logout(); navigate('/'); }}>
            <LogOut size={17} /> Logout
          </button>
        </div>
      </aside>
      {open && <button className="admin-backdrop" aria-label="Close navigation" onClick={close} />}
      <div className="admin-main">
        <header className="admin-topbar">
          <button className="admin-menu-button" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <Menu size={21} />
          </button>
          <div className="breadcrumb">RCPDL <ChevronLeft size={14} /> Agent Portal</div>
          <div className="admin-top-actions">
            <div className="admin-profile">
              <span>{user?.username?.slice(0, 1).toUpperCase()}</span>
              <div><strong>{user?.username}</strong><small>Sales Agent</small></div>
            </div>
          </div>
        </header>
        <main className="admin-content"><Outlet /></main>
      </div>
    </div>
  );
}
