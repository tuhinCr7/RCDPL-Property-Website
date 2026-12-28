import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api';

export const DEFAULT_SITE_SETTINGS = {
  hero: {
    coverImage: '',
    eyebrowEn: 'RC PROPERTY DEVELOPMENT LTD.',
    eyebrowBn: 'RC PROPERTY DEVELOPMENT LTD.',
    titleEn: 'Building Better Communities. Creating Lasting Value.',
    titleBn: 'উন্নত জনপদ গড়ে তোলা। দীর্ঘস্থায়ী মূল্য সৃষ্টি।',
    subtitleEn:
      'Discover thoughtfully planned residential developments and premium land opportunities designed for a better tomorrow.',
    subtitleBn:
      'আগামী প্রজন্মের জন্য সুপরিকল্পিত আবাসিক প্রকল্প এবং প্রিমিয়াম জমির সুযোগ আবিষ্কার করুন।',
    primaryCtaEn: 'Explore Our Projects',
    primaryCtaBn: 'আমাদের প্রকল্প দেখুন',
    primaryCtaLink: '/projects',
    secondaryCtaEn: 'Find Available Plots',
    secondaryCtaBn: 'উপলব্ধ প্লট খুঁজুন',
    secondaryCtaLink: '/plots',
  },
  search: {
    eyebrowEn: 'Property Discovery',
    eyebrowBn: 'প্রপার্টি অনুসন্ধান',
    locationLabelEn: 'Project or Location',
    locationLabelBn: 'প্রকল্প বা লোকেশন',
    locationPlaceholderEn: 'e.g. Keranigonj, Rupgonj, or project name',
    locationPlaceholderBn: 'যেমন: কেরানীগঞ্জ, রূপগঞ্জ বা প্রকল্পের নাম',
    sizeLabelEn: 'Minimum Size',
    sizeLabelBn: 'ন্যূনতম আকার',
    budgetLabelEn: 'Maximum Budget',
    budgetLabelBn: 'সর্বোচ্চ বাজেট',
    buttonEn: 'Search Plots',
    buttonBn: 'প্লট খুঁজুন',
  },
  about: {
    image: '',
    eyebrowEn: 'About RCPDL',
    eyebrowBn: 'RCPDL সম্পর্কে',
    titleEn: 'Building a Better Future Through Thoughtful Development.',
    titleBn: 'সচেতন পরিকল্পনার মাধ্যমে আরও সুন্দর ভবিষ্যৎ নির্মাণ।',
    bodyEn:
      'At RC Property Development Ltd., a concern of Real Capita Group, we focus on creating thoughtfully planned property opportunities with attention to quality, location, and long-term value.',
    bodyBn:
      'RC Property Development Ltd. (রিয়েল ক্যাপিটা গ্রুপের একটি উদ্যোগ)-এ আমরা গুণগত মান, সুবিধাজনক লোকেশন এবং দীর্ঘমেয়াদি মূল্যের সমন্বয়ে সুপরিকল্পিত আবাসিক ও বাণিজ্যিক জমির সুযোগ তৈরিতে কাজ করি।',
    taglineEn: 'A concern of Real Capita Group',
    taglineBn: 'রিয়েল ক্যাপিটা গ্রুপের একটি প্রতিষ্ঠান',
    ctaEn: 'Discover RCPDL',
    ctaBn: 'RCPDL আবিষ্কার করুন',
    ctaLink: '/projects',
  },
  projectsSection: {
    eyebrowEn: 'Selected Portfolio',
    eyebrowBn: 'নির্বাচিত পোর্টফোলিও',
    titleEn: 'Explore Our Developments',
    titleBn: 'আমাদের প্রকল্পসমূহ দেখুন',
    subtitleEn: 'Discover the places and opportunities we are developing.',
    subtitleBn: 'আমাদের চলমান ও সুপরিকল্পিত প্রকল্পগুলো ঘুরে দেখুন।',
    viewAllEn: 'View All Projects',
    viewAllBn: 'সব প্রকল্প দেখুন',
  },
  plotsSection: {
    eyebrowEn: 'Available Inventory',
    eyebrowBn: 'উপলব্ধ ইনভেন্টরি',
    titleEn: 'Find Your Ideal Plot',
    titleBn: 'আপনার পছন্দের প্লট খুঁজে নিন',
    subtitleEn:
      'Explore available plots and discover the right opportunity for your future.',
    subtitleBn:
      'বর্তমানে উপলব্ধ প্লটগুলো দেখুন এবং আপনার ভবিষ্যতের জন্য সঠিক সিদ্ধান্ত নিন।',
    ctaEn: 'Explore All Available Plots',
    ctaBn: 'সব উপলব্ধ প্লট দেখুন',
  },
  whySection: {
    eyebrowEn: 'Why Choose RCPDL',
    eyebrowBn: 'কেন RCPDL বেছে নেবেন',
    titleEn: 'Guided by Clarity, Quality & Care',
    titleBn: 'স্বচ্ছতা, পরিকল্পনা ও আস্থার সমন্বয়',
    items: [
      {
        number: '01',
        titleEn: 'Thoughtful Planning',
        titleBn: 'সুচিন্তিত পরিকল্পনা',
        descEn: 'Organized layouts and responsible land development built for lasting community living.',
        descBn: 'দীর্ঘমেয়াদি বসবাস ও বিনিয়োগের উপযোগী সুসংগঠিত লেআউট ও উন্নয়ন।',
      },
      {
        number: '02',
        titleEn: 'Strategic Locations',
        titleBn: 'কৌশলগত লোকেশন',
        descEn: 'Carefully chosen developments positioned in accessible, high-potential growth corridors.',
        descBn: 'সম্ভাবনাময় ও সহজগম্য এলাকায় নির্বাচিত আবাসিক প্রকল্প।',
      },
      {
        number: '03',
        titleEn: 'Quality Development',
        titleBn: 'মানসম্মত উন্নয়ন',
        descEn: 'A focused commitment to structured planning, environmental appeal, and dependable standards.',
        descBn: 'পরিবেশবান্ধব ও দায়িত্বশীল ভূমি উন্নয়নের প্রতিশ্রুতি।',
      },
      {
        number: '04',
        titleEn: 'Customer-Focused Service',
        titleBn: 'গ্রাহককেন্দ্রিক সেবা',
        descEn: 'Clear, responsive advisory support from your first inquiry onward.',
        descBn: 'অনুসন্ধান থেকে হস্তান্তর পর্যন্ত আন্তরিক ও স্বচ্ছ সহায়তা।',
      },
    ],
  },
  gallerySection: {
    eyebrowEn: 'Visual Experience',
    eyebrowBn: 'ভিজ্যুয়াল গ্যালারি',
    titleEn: 'Inside Our Developments',
    titleBn: 'আমাদের প্রকল্পের ঝলক',
    subtitleEn: 'Authentic photography from RCPDL projects and available plots.',
    subtitleBn: 'আমাদের প্রকল্প ও প্লটের প্রকৃত ছবি দেখুন।',
    ctaEn: 'Explore Our Gallery',
    ctaBn: 'প্রকল্প ও গ্যালারি দেখুন',
    featuredImage: '',
    featuredTitle: '',
    featuredLocation: '',
  },
  ctaBanner: {
    eyebrowEn: 'Private Consultation',
    eyebrowBn: 'চলুন কথা বলি',
    titleEn: "Let's Build Something Great Together.",
    titleBn: 'চলুন একসাথে দারুণ কিছু গড়ে তুলি।',
    subtitleEn:
      'Interested in our projects or available plots? Our team is ready to help you find the right opportunity.',
    subtitleBn:
      'আমাদের প্রকল্প বা উপলব্ধ প্লট সম্পর্কে আগ্রহী? সঠিক সুযোগ খুঁজে পেতে আমাদের উপদেষ্টা দল প্রস্তুত।',
    primaryCtaEn: 'Explore Our Projects',
    primaryCtaBn: 'আমাদের প্রকল্প দেখুন',
    primaryCtaLink: '/projects',
    secondaryCtaEn: 'Submit an Inquiry',
    secondaryCtaBn: 'অনুসন্ধান জমা দিন',
    secondaryCtaLink: '/contact',
  },
  footer: {
    descriptionEn:
      'A notable enterprise under Real Capita Group, focused on location strength, thoughtful planning, and enduring property value.',
    descriptionBn:
      'রিয়েল ক্যাপিটা গ্রুপের একটি উল্লেখযোগ্য উদ্যোগ হিসেবে RC Property Development Ltd. সেরা লোকেশন, সুপরিকল্পিত নকশা এবং দীর্ঘমেয়াদি মূল্যের ওপর গুরুত্ব দেয়।',
    copyrightEn: 'RC Property Development Ltd. · Real Capita Group. All rights reserved.',
    copyrightBn: 'RC Property Development Ltd. · রিয়েল ক্যাপিটা গ্রুপ। সর্বস্বত্ব সংরক্ষিত।',
    offices: [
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
    ],
  },
};

export function mergeSiteSettings(remote = {}) {
  const merged = {};
  for (const [section, defaults] of Object.entries(DEFAULT_SITE_SETTINGS)) {
    const incoming = remote?.[section];
    if (!incoming || typeof incoming !== 'object') {
      merged[section] = defaults;
      continue;
    }
    merged[section] = { ...defaults, ...incoming };
    if (section === 'whySection' && Array.isArray(incoming.items) && incoming.items.length) {
      merged[section].items = incoming.items.map((item, idx) => ({
        ...(defaults.items[idx] || { number: String(idx + 1).padStart(2, '0') }),
        ...item,
      }));
    }
    if (section === 'footer' && Array.isArray(incoming.offices) && incoming.offices.length) {
      merged[section].offices = incoming.offices;
    }
  }
  return merged;
}

const SiteSettingsContext = createContext({
  settings: DEFAULT_SITE_SETTINGS,
  refreshSettings: async () => {},
});

export function SiteSettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SITE_SETTINGS);

  const refreshSettings = useCallback(async () => {
    try {
      // API call: GET /api/site-settings/homepage -> server/routes/siteSettings.js; read or save homepage content and upload/delete its images.
      const { data } = await api.get('/site-settings/homepage');
      setSettings(mergeSiteSettings(data?.settings || {}));
    } catch {
      // Keep defaults gracefully if API is unavailable.
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  return (
    <SiteSettingsContext.Provider value={{ settings, refreshSettings }}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

export const useSiteSettings = () => useContext(SiteSettingsContext);
