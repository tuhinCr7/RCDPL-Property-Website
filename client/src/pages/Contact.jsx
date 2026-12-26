import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../api';
import { useLanguage } from '../context/LanguageContext';
import InquirySection from '../components/InquirySection';

export default function Contact() {
  const { isBangla } = useLanguage();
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
      <InquirySection
        id="contact-inquiry"
        projectsList={projects}
        eyebrowEn="Contact RCPDL"
        eyebrowBn="RCPDL-এর সাথে যোগাযোগ"
      />
    </div>
  );
}
