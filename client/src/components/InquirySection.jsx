import { useState } from 'react';
import { Building2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { assetUrl } from '../api';
import { useLanguage } from '../context/LanguageContext';
import InquiryForm from './InquiryForm';

// Verified contact details matching client/src/components/Footer.jsx
const VERIFIED_OFFICES = [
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

export default function InquirySection({
  id = 'enquiry',
  project = null,
  plots = [],
  selectedPlotId = '',
  projectsList = null,
  eyebrowEn = 'Private Consultation',
  eyebrowBn = 'ব্যক্তিগত পরামর্শ',
}) {
  const { isBangla } = useLanguage();
  const [chosenProject, setChosenProject] = useState(null);
  const displayProject = project || chosenProject;

  const heading = isBangla
    ? 'চলুন আপনার স্বপ্নের সম্পত্তি খুঁজে নিই'
    : "Let's Find Your Perfect Property";
  const subtitle = isBangla
    ? project
      ? `${project.name} সম্পর্কে আরও জানতে আপনার তথ্য দিন। আমাদের অভিজ্ঞ প্রতিনিধি ব্যক্তিগতভাবে আপনার সাথে যোগাযোগ করবেন।`
      : 'প্লট নির্বাচন, মূল্য এবং পরিদর্শন সম্পর্কে বিস্তারিত জানতে আমাদের উপদেষ্টা দলের সাথে কথা বলুন।'
    : project
      ? `Interested in ${project.name}? Share your requirements and our property advisor will reach out with tailored availability and documentation details.`
      : 'Connect with our property advisory team for curated plot availability, site visits, and transparent documentation guidance.';
  const trustLine = isBangla
    ? 'RC Property Development Ltd. · সরাসরি ও স্বচ্ছ পরামর্শ'
    : 'Trusted advisory by RC Property Development Ltd. · Direct, transparent guidance';

  return (
    <section id={id} className="rc-inquiry-section" aria-labelledby={`${id}-heading`}>
      <div className="rc-inquiry-shell">
        <div className="rc-inquiry-left" data-no-translate>
          <span className="rc-inquiry-eyebrow">
            {isBangla ? eyebrowBn : eyebrowEn}
          </span>
          <h2 id={`${id}-heading`}>{heading}</h2>
          <p className="rc-inquiry-lead">{subtitle}</p>

          <div className="rc-inquiry-trust">
            <ShieldCheck size={17} aria-hidden="true" />
            <span>{trustLine}</span>
          </div>

          {displayProject?.cover_image && (
            <div className="rc-inquiry-visual">
              <img
                src={assetUrl(displayProject.cover_image)}
                alt={displayProject.name}
              />
              <div className="rc-inquiry-visual-caption">
                <Building2 size={14} aria-hidden="true" />
                <span>{displayProject.name}</span>
                {displayProject.location && (
                  <small>· {displayProject.location}</small>
                )}
              </div>
            </div>
          )}

          <div className="rc-inquiry-offices">
            {VERIFIED_OFFICES.map((office) => (
              <div className="rc-inquiry-office" key={office.email}>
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

        <div className="rc-inquiry-right">
          <div className="rc-inquiry-card">
            <InquiryForm
              project={project}
              plots={plots}
              selectedPlotId={selectedPlotId}
              projectsList={projectsList}
              onProjectChange={setChosenProject}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
