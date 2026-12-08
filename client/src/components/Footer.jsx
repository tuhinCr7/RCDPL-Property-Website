import { Link } from 'react-router-dom';
import logo from '../assets/RCPDL.png';

// TODO: replace with your real company details
const COMPANY = {
  address: 'Your office address, City, Country',
  phone: '+880 1XXX-XXXXXX',
  email: 'info@rcpdl.com',
  hours: 'Sat – Thu: 9:00 AM – 6:00 PM',
};

export default function Footer() {
  return (
    <footer id="contact" className="rc-footer mt-5 pt-5 pb-3">
      <div className="container">
        <div className="row g-4">
          {/* Brand */}
          <div id="about" className="col-lg-4 col-md-6">
            <img
              src={logo}
              alt="RC Property Development Ltd."
              style={{ height: 40, width: 'auto' }}
              className="mb-3"
            />
            <p className="text-muted mb-0">
              Trusted plots and projects from RC Property Development Ltd.
              Find, compare and book your perfect plot with confidence.
            </p>
          </div>

          {/* Explore */}
          <div className="col-lg-2 col-6 col-md-3">
            <h6 className="rc-footer-title">Explore</h6>
            <ul className="list-unstyled mb-0">
              <li><Link to="/" className="rc-footer-link">Home</Link></li>
              <li><Link to="/projects" className="rc-footer-link">Projects</Link></li>
              <li><Link to="/plots" className="rc-footer-link">Available Plots</Link></li>
            </ul>
          </div>

          {/* Account */}
          <div className="col-lg-2 col-6 col-md-3">
            <h6 className="rc-footer-title">Account</h6>
            <ul className="list-unstyled mb-0">
              <li><Link to="/login" className="rc-footer-link">Login</Link></li>
              <li><Link to="/register" className="rc-footer-link">Register</Link></li>
            </ul>
          </div>

          {/* Contact */}
          <div className="col-lg-4 col-md-6">
            <h6 className="rc-footer-title">Contact Us</h6>
            <ul className="list-unstyled mb-0 text-muted">
              <li className="mb-2">📍 {COMPANY.address}</li>
              <li className="mb-2">
                📞 <a href={`tel:${COMPANY.phone.replace(/[^+\d]/g, '')}`} className="rc-footer-link">{COMPANY.phone}</a>
              </li>
              <li className="mb-2">
                ✉️ <a href={`mailto:${COMPANY.email}`} className="rc-footer-link">{COMPANY.email}</a>
              </li>
              <li>🕘 {COMPANY.hours}</li>
            </ul>
          </div>
        </div>

        <hr className="mt-4" />
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <small className="text-muted">
            © {new Date().getFullYear()} RC Property Development Ltd. All rights reserved.
          </small>
          {/* Add Privacy Policy / Terms links here once those pages exist (PG-14, PG-15) */}
        </div>
      </div>
    </footer>
  );
}
