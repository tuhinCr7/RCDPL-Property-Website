import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  FolderKanban,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/RCPDL.png';

const workspaceLinks = [['Dashboard', '/admin', LayoutDashboard]];
const managementLinks = [
  ['Plot Management', '/admin/plots', Building2],
  ['Project Management', '/admin/projects', Building2],
  ['Inquiries', '/admin/leads', MessageSquare],
  ['Homepage & Footer', '/admin/site-content', LayoutTemplate],
];
const agentLinks = [
  ['Agent List', '/admin/agents', Users],
  ['Create Agent', '/admin/agents/new', UserPlus],
  ['Project Assignments', '/admin/assignments', FolderKanban],
  ['Agent Performance', '/admin/performance', BarChart3],
];

export default function AdminLayout() {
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
        <p className="admin-nav-label">Workspace</p>
        <nav>
          {workspaceLinks.map(([label, to, Icon]) => (
            <NavLink end key={label} to={to} onClick={close}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <p className="admin-nav-label">Management</p>
        <nav>
          {managementLinks.map(([label, to, Icon]) => (
            <NavLink key={label} to={to} onClick={close}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <p className="admin-nav-label">Agent Management</p>
        <nav>
          {agentLinks.map(([label, to, Icon]) => (
            <NavLink end={to === '/admin/agents'} key={label} to={to} onClick={close}>
              <Icon size={18} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <NavLink to="/projects/add" onClick={close} className="admin-add-link">
            <Plus size={17} /> Add Project
          </NavLink>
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
          <div className="breadcrumb">RCPDL <ChevronLeft size={14} /> Administration</div>
          <div className="admin-top-actions">
            <button aria-label="Notifications" className="icon-button"><Bell size={18} /></button>
            <div className="admin-profile">
              <span>{user?.username?.slice(0, 1).toUpperCase()}</span>
              <div><strong>{user?.username}</strong><small>{user?.role?.replace('_', ' ')}</small></div>
            </div>
          </div>
        </header>
        <main className="admin-content"><Outlet /></main>
      </div>
    </div>
  );
}
