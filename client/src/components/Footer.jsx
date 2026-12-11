import { Link } from 'react-router-dom';
import logo from '../assets/RCPDL.png';

const OFFICES = [
  { name: 'Corporate Office', address: 'House# 05, Flat# C-4 & C-5, Road# 21, Gulshan-1, Dhaka-1212, Bangladesh', phone: '+88-02-226600699', email: 'realcapita89@gmail.com' },
  { name: 'Sales Office', address: 'Level-19, Nafi Tower, 53, Gulshan-Avenue, Gulshan-1, Dhaka-1212, Bangladesh', phone: '+88-02-8833232', email: 'realcapita54@gmail.com' },
];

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
            <p className="text-muted mb-0">Land RPCDL is a notable enterprise project under Real Capita Group, focused on location strength, planning quality, and long-term development value.</p>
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
            <h6 className="rc-footer-title">Contact Information</h6>
            <div className="text-muted rc-footer-offices">
              {OFFICES.map((office) => <div key={office.name}><strong>{office.name}</strong><p>📍 {office.address}</p><p>📞 <a href={`tel:${office.phone.replace(/[^+\d]/g, '')}`} className="rc-footer-link">{office.phone}</a></p><p>✉️ <a href={`mailto:${office.email}`} className="rc-footer-link">{office.email}</a></p></div>)}
            </div>
          </div>
        </div>

        <hr className="mt-4" />
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <small className="text-muted">
            © {new Date().getFullYear()} Real Capita Group. All rights reserved.
          </small>
          {/* Add Privacy Policy / Terms links here once those pages exist (PG-14, PG-15) */}
        </div>
      </div>
    </footer>
  );
}
