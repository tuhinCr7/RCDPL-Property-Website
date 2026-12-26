import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import logo from '../assets/RCPDL.png';
import { useLanguage } from '../context/LanguageContext';

const OFFICES = [
  {
    nameEn: 'Corporate Office',
    nameBn: 'কর্পোরেট অফিস',
    address: 'House# 05, Flat# C-4 & C-5, Road# 21, Gulshan-1, Dhaka-1212, Bangladesh',
    phone: '+88-02-226600699',
    email: 'realcapita89@gmail.com',
  },
  {
    nameEn: 'Sales Office',
    nameBn: 'সেলস অফিস',
    address: 'Level-19, Nafi Tower, 53, Gulshan-Avenue, Gulshan-1, Dhaka-1212, Bangladesh',
    phone: '+88-02-8833232',
    email: 'realcapita54@gmail.com',
  },
];

export default function Footer() {
  const { isBangla } = useLanguage();
  const year = new Date().getFullYear();

  return (
    <footer id="contact" className="rc-footer-lux" data-no-translate>
      <div className="container">
        <div className="rc-footer-grid">
          <div className="rc-footer-brand">
            <img
              src={logo}
              alt="RC Property Development Ltd."
              className="rc-footer-logo"
            />
            <p>
              {isBangla
                ? 'রিয়েল ক্যাপিটা গ্রুপের একটি উল্লেখযোগ্য উদ্যোগ হিসেবে RC Property Development Ltd. সেরা লোকেশন, সুপরিকল্পিত নকশা এবং দীর্ঘমেয়াদি মূল্যের ওপর গুরুত্ব দেয়।'
                : 'A notable enterprise under Real Capita Group, focused on location strength, thoughtful planning, and enduring property value.'}
            </p>
          </div>

          <div>
            <h6>{isBangla ? 'নেভিগেশন' : 'Explore'}</h6>
            <ul>
              <li><Link to="/">{isBangla ? 'হোম' : 'Home'}</Link></li>
              <li><Link to="/#about">{isBangla ? 'আমাদের সম্পর্কে' : 'About Us'}</Link></li>
              <li><Link to="/projects">{isBangla ? 'প্রকল্পসমূহ' : 'Projects'}</Link></li>
              <li><Link to="/plots">{isBangla ? 'উপলব্ধ প্লট' : 'Available Plots'}</Link></li>
              <li><Link to="/#gallery">{isBangla ? 'গ্যালারি' : 'Gallery'}</Link></li>
              <li><Link to="/contact">{isBangla ? 'যোগাযোগ ও অনুসন্ধান' : 'Contact & Inquiry'}</Link></li>
            </ul>
          </div>

          <div>
            <h6>{isBangla ? 'অ্যাকাউন্ট' : 'Account'}</h6>
            <ul>
              <li><Link to="/login">{isBangla ? 'লগইন' : 'Login'}</Link></li>
              <li><Link to="/register">{isBangla ? 'নিবন্ধন' : 'Register'}</Link></li>
            </ul>
          </div>

          <div className="rc-footer-contact-col">
            <h6>{isBangla ? 'যোগাযোগের তথ্য' : 'Contact Information'}</h6>
            <div className="rc-footer-office-list">
              {OFFICES.map((office) => (
                <div className="rc-footer-office" key={office.email}>
                  <strong>{isBangla ? office.nameBn : office.nameEn}</strong>
                  <span>
                    <MapPin size={14} aria-hidden="true" />
                    <span>{office.address}</span>
                  </span>
                  <a href={`tel:${office.phone.replace(/[^+\d]/g, '')}`}>
                    <Phone size={14} aria-hidden="true" />
                    <span>{office.phone}</span>
                  </a>
                  <a href={`mailto:${office.email}`}>
                    <Mail size={14} aria-hidden="true" />
                    <span>{office.email}</span>
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rc-footer-bottom">
          <small>
            © {year} RC Property Development Ltd. · Real Capita Group.{' '}
            {isBangla ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}
          </small>
        </div>
      </div>
    </footer>
  );
}
