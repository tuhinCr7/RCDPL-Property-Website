import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout, isManager } = useAuth();
  const navigate = useNavigate();

  return (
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
            </>
          ) : (
            <>
              <Link className="nav-link" to="/login">Login</Link>
              <Link className="nav-link" to="/register">Register</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}