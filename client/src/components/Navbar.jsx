import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import logo from "../assets/RCPDL.png";
import { useLanguage } from "../context/LanguageContext";

export default function Navbar() {
  const { user, logout, isManager } = useAuth();
  const { isBangla, toggleLanguage } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const scrollToLocations = () => {
    close();
    if (location.pathname === "/") {
      document.getElementById("locations")?.scrollIntoView({ behavior: "smooth" });
    }
  };
  const links = isManager ? (
    <>
      <Link to="/admin" onClick={close}>
        {isBangla ? "ড্যাশবোর্ড" : "Dashboard"}
      </Link>
      <Link to="/projects" onClick={close}>
        {isBangla ? "প্রকল্পসমূহ" : "Projects"}
      </Link>
      <Link to="/plots?status=all" onClick={close}>
        {isBangla ? "সব প্লট" : "All Plots"}
      </Link>
      <Link to="/admin/leads" onClick={close}>
        {isBangla ? "জিজ্ঞাসা" : "Inquiries"}
      </Link>
    </>
  ) : (
    <>
      <Link to="/" onClick={close}>
        {isBangla ? "হোম" : "Home"}
      </Link>
      <Link to="/plots" onClick={close}>
        {isBangla ? "উপলব্ধ প্লট" : "Available Plots"}
      </Link>
      <Link to="/projects" onClick={close}>
        {isBangla ? "প্রকল্পসমূহ" : "Our Projects"}
      </Link>
      <Link to="/#locations" onClick={scrollToLocations}>
        {isBangla ? "লোকেশন" : "Locations"}
      </Link>
      <a href="#contact" onClick={close}>
        {isBangla ? "যোগাযোগ" : "Contact"}
      </a>
    </>
  );
  return (
    <nav className="rc-navbar">
      <div className="container nav-shell">
        <Link
          className="navbar-brand"
          to={isManager ? "/admin" : "/"}
          onClick={close}
        >
          <img src={logo} alt="RC Property Development Ltd." />
        </Link>
        <button
          className="nav-toggle"
          type="button"
          aria-label="Toggle navigation"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span />
          <span />
          <span />
        </button>
        <div className={`nav-menu ${open ? "is-open" : ""}`}>
          <div className="nav-links" data-no-translate>
            {links}
          </div>
          <div className="nav-account" data-no-translate>
            <button
              className="language-switch"
              type="button"
              onClick={toggleLanguage}
              aria-label="Switch language"
            >
              {isBangla ? "English" : "বাংলা"}
            </button>
            {user ? (
              <>
                <span className="welcome">{user.username}</span>
                <button
                  className="btn btn-outline-gold btn-sm"
                  onClick={() => {
                    logout();
                    close();
                    navigate("/");
                  }}
                >
                  {isBangla ? "লগআউট" : "Logout"}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={close}>
                  {isBangla ? "লগইন" : "Login"}
                </Link>
                <Link
                  to="/register"
                  onClick={close}
                  className="btn btn-gold btn-sm"
                >
                  {isBangla ? "নিবন্ধন" : "Register"}
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
