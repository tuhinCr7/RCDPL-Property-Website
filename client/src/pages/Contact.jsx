import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../api';
import { useLanguage } from '../context/LanguageContext';
import InquirySection from '../components/InquirySection';
import { useAuth } from '../context/AuthContext';

export default function Contact() {
  const { isBangla } = useLanguage();
  const { isManager, isAgent } = useAuth();
  const canInquire = !isManager && !isAgent;
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    api
      .get('/projects')
      .then((res) => setProjects(Array.isArray(res.data) ? res.data : []))
      .catch(() => setProjects([]));
  }, []);

  return (
    <div className="rc-contact-page" data-no-translate>
      <div className="mb-3">
        <Link to="/" className="project-back">
          <ArrowLeft size={16} /> {isBangla ? 'হোমে ফিরে যান' : 'Back to Home'}
        </Link>
      </div>
      {canInquire ? <InquirySection
        id="contact-inquiry"
        projectsList={projects}
        eyebrowEn="Contact RCPDL"
        eyebrowBn="RCPDL-এর সাথে যোগাযোগ"
      /> : <p className="text-muted">{isBangla ? 'এই পৃষ্ঠাটি গ্রাহক অনুসন্ধানের জন্য।' : 'This page is for customer inquiries.'}</p>}
    </div>
  );
}
