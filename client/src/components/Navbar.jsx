import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/RCPDL.png';

export default function Navbar() {
  const { user, logout, isManager } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <nav className="rc-navbar"><div className="container nav-shell"><Link className="navbar-brand" to="/" onClick={close}><img src={logo} alt="RC Property Development Ltd." /></Link><button className="nav-toggle" type="button" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen(!open)}><span /><span /><span /></button><div className={`nav-menu ${open ? 'is-open' : ''}`}><div className="nav-links"><Link to="/" onClick={close}>Home</Link><Link to="/plots" onClick={close}>Available Plots</Link><Link to="/projects" onClick={close}>Our Projects</Link><Link to="/#locations" onClick={close}>Locations</Link><a href="#about" onClick={close}>About Us</a><a href="#contact" onClick={close}>Contact</a>{isManager && <Link to="/projects/add" onClick={close}>Add Project</Link>}</div><div className="nav-account">{user ? <><span className="welcome">{user.username}</span><button className="btn btn-outline-gold btn-sm" onClick={() => { logout(); close(); navigate('/'); }}>Logout</button></> : <><Link to="/login" onClick={close}>Login</Link><Link to="/register" onClick={close} className="btn btn-gold btn-sm">Register</Link></>}</div></div></div></nav>;
}
