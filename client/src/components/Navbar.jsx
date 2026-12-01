import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/RCPDL.png';

export default function Navbar() {
  const { user, logout, isManager } = useAuth();
  const navigate = useNavigate();

  return (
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
            </>
          ) : (
            <>
              <Link className="nav-link" to="/login">Login</Link>
              <Link className="btn btn-primary btn-sm" to="/register">Register</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}