import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
<<<<<<< HEAD
import logo from '../assets/RCPDL.png';
=======
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34

export default function Navbar() {
  const { user, logout, isManager } = useAuth();
  const navigate = useNavigate();

  return (
<<<<<<< HEAD
    <nav className="navbar navbar-expand rc-navbar">
      <div className="container">
        <Link className="navbar-brand" to="/">
          <img src={logo} alt="RC Property Development Ltd." />
        </Link>

        <div className="navbar-nav me-auto ms-3">
          <Link className="nav-link" to="/projects">Projects</Link>
          <Link className="nav-link" to="/plots">Available Plots</Link>
          {isManager && (
            <Link className="nav-link" to="/projects/add">+ Add Project</Link>
          )}
        </div>

        <div className="navbar-nav align-items-center gap-2">
          {user ? (
            <>
              <span className="navbar-text me-2">
                Hi, {user.username} ({user.role})
              </span>
              <button
                className="btn btn-outline-primary btn-sm"
                onClick={() => { logout(); navigate('/'); }}
              >
                Logout
              </button>
=======
    <nav className="navbar navbar-expand navbar-dark bg-dark">
      <div className="container">
        <Link className="navbar-brand" to="/">RCPDL</Link>
        <div className="navbar-nav me-auto">
          <Link className="nav-link" to="/projects">Projects</Link>
          <Link className="nav-link" to="/plots">Available Plots</Link>
          {isManager && <Link className="nav-link" to="/projects/add">+ Add Project</Link>}
        </div>
        <div className="navbar-nav align-items-center">
          {user ? (
            <>
              <span className="navbar-text me-3">Hi, {user.username} ({user.role})</span>
              <button className="btn btn-outline-light btn-sm"
                onClick={() => { logout(); navigate('/'); }}>Logout</button>
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34
            </>
          ) : (
            <>
              <Link className="nav-link" to="/login">Login</Link>
<<<<<<< HEAD
              <Link className="btn btn-primary btn-sm" to="/register">Register</Link>
=======
              <Link className="nav-link" to="/register">Register</Link>
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34
            </>
          )}
        </div>
      </div>
    </nav>
  );
}