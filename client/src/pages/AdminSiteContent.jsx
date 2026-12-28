import { useEffect, useState } from 'react';
import { ExternalLink, ImagePlus, Plus, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import api, { assetUrl, errMsg } from '../api';
import {
  DEFAULT_SITE_SETTINGS,
  mergeSiteSettings,
  useSiteSettings,
} from '../context/SiteSettingsContext';
import { prepareImageUpload } from '../utils/imageUpload';

const TABS = [
  ['hero', 'Hero Banner'],
  ['search', 'Search Bar'],
  ['about', 'About Section'],
  ['projectsSection', 'Projects Section'],
  ['plotsSection', 'Available Plots'],
  ['whySection', 'Why Choose Us'],
  ['gallerySection', 'Gallery'],
  ['ctaBanner', 'Bottom CTA'],
  ['footer', 'Footer & Offices'],
];

function BilingualInput({ label, enValue, bnValue, onEnChange, onBnChange, multiline = false, rows = 3 }) {
  return (
    <div className="col-12">
      <div className="row g-3">
        <div className="col-md-6">
          <label className="form-label small fw-semibold">{label} (English)</label>
          {multiline ? (
            <textarea
              className="form-control"
              rows={rows}
              value={enValue || ''}
              onChange={(e) => onEnChange(e.target.value)}
            />
          ) : (
            <input
              className="form-control"
              value={enValue || ''}
              onChange={(e) => onEnChange(e.target.value)}
            />
          )}
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold">{label} (বাংলা)</label>
          {multiline ? (
            <textarea
              className="form-control"
              rows={rows}
              value={bnValue || ''}
              onChange={(e) => onBnChange(e.target.value)}
            />
          ) : (
            <input
              className="form-control"
              value={bnValue || ''}
              onChange={(e) => onBnChange(e.target.value)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ImageField({ label, hint, value, onChange, onError }) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const prepared = await prepareImageUpload(file);
      const fd = new FormData();
      fd.append('image', prepared);
      // API call: POST /api/site-settings/upload-image -> server/routes/siteSettings.js; read or save homepage content and upload/delete its images.
      const { data } = await api.post('/site-settings/upload-image', fd);
      onChange(data.url);
    } catch (err) {
      onError(errMsg(err) || err.message || 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="col-12">
      <label className="form-label small fw-semibold">{label}</label>
      <div className="border p-3 bg-light">
        {value ? (
          <div className="mb-3 position-relative">
            <img
              src={assetUrl(value)}
              alt={label}
              style={{ maxHeight: 210, width: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
        ) : (
          <div className="text-muted small mb-3 d-flex align-items-center gap-2">
            <ImagePlus size={18} /> Using automatic default project photo. Upload a custom image to override.
          </div>
        )}
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <label className="btn btn-sm btn-primary mb-0 d-inline-flex align-items-center gap-2">
            <Upload size={14} /> {uploading ? 'Uploading…' : 'Upload Photo'}
            <input type="file" accept="image/*" hidden disabled={uploading} onChange={handleFile} />
          </label>
          <input
            className="form-control form-control-sm"
            style={{ maxWidth: 360 }}
            value={value || ''}
            placeholder="Or paste /uploads/... or https://... URL"
            onChange={(e) => onChange(e.target.value)}
          />
          {value && (
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => onChange('')}>
              <Trash2 size={14} /> Reset to Default
            </button>
          )}
        </div>
        {hint && <small className="text-muted d-block mt-2">{hint}</small>}
      </div>
    </div>
  );
}

export default function AdminSiteContent() {
  const { refreshSettings } = useSiteSettings();
  const [activeTab, setActiveTab] = useState('hero');
  const [draft, setDraft] = useState(DEFAULT_SITE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    api
      .get('/site-settings/homepage')
      .then(({ data }) => {
        setDraft(mergeSiteSettings(data?.settings || {}));
        setUpdatedAt(data?.updated_at || null);
      })
      .catch((err) => setError(errMsg(err)))
      .finally(() => setLoading(false));
  }, []);

  const updateField = (section, field, value) => {
    setDraft((prev) => ({
      ...prev,
      [section]: { ...prev[section], [field]: value },
    }));
    if (notice) setNotice('');
  };

  const updateWhyItem = (idx, field, value) => {
    setDraft((prev) => {
      const items = [...prev.whySection.items];
      items[idx] = { ...items[idx], [field]: value };
      return { ...prev, whySection: { ...prev.whySection, items } };
    });
  };

  const updateOffice = (idx, field, value) => {
    setDraft((prev) => {
      const offices = [...prev.footer.offices];
      offices[idx] = { ...offices[idx], [field]: value };
      return { ...prev, footer: { ...prev.footer, offices } };
    });
  };

  const addOffice = () => {
    setDraft((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        offices: [
          ...prev.footer.offices,
          { nameEn: 'New Office', nameBn: 'নতুন অফিস', address: '', phone: '', email: '' },
        ],
      },
    }));
  };

  const removeOffice = (idx) => {
    if (draft.footer.offices.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        offices: prev.footer.offices.filter((_, i) => i !== idx),
      },
    }));
  };

  const resetSection = () => {
    if (!window.confirm('Reset this section back to the default RCPDL content? Remember to click Save Changes.')) {
      return;
    }
    setDraft((prev) => ({
      ...prev,
      [activeTab]: structuredClone(DEFAULT_SITE_SETTINGS[activeTab]),
    }));
    setNotice('Section reset in editor. Click "Save Changes" to apply.');
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      // API call: PUT /api/site-settings/homepage -> server/routes/siteSettings.js; read or save homepage content and upload/delete its images.
      const { data } = await api.put('/site-settings/homepage', { settings: draft });
      setDraft(mergeSiteSettings(data.settings));
      setUpdatedAt(data.updated_at);
      await refreshSettings();
      setNotice('Homepage & footer content saved and published.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Content Management</p>
          <h1>Homepage & Footer Editor</h1>
          <p>
            Customize every headline, photo, button label, trust pillar, and footer detail manually.
            {updatedAt ? ` Last updated ${new Date(updatedAt).toLocaleString()}.` : ''}
          </p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <a href="/" target="_blank" rel="noreferrer" className="btn btn-outline-primary d-inline-flex align-items-center gap-2">
            <ExternalLink size={15} /> Preview Site
          </a>
          <button type="submit" className="btn btn-primary d-inline-flex align-items-center gap-2" disabled={saving || loading}>
            <Save size={16} /> {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <div className="admin-panel">Loading site content…</div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-3">
            <div className="admin-panel p-2">
              <div className="d-grid gap-1">
                {TABS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`text-start btn btn-sm ${activeTab === key ? 'btn-primary' : 'btn-light border-0'}`}
                    style={{ padding: '0.65rem 0.85rem' }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-lg-9">
            <div className="admin-panel">
              <div className="d-flex justify-content-between align-items-center gap-2 mb-4 pb-2 border-bottom flex-wrap">
                <h3 className="mb-0">{TABS.find(([k]) => k === activeTab)?.[1]}</h3>
                <button type="button" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1" onClick={resetSection}>
                  <RotateCcw size={14} /> Reset Section
                </button>
              </div>

              <div className="row g-3">
                {activeTab === 'hero' && (
                  <>
                    <ImageField
                      label="Hero Cover Photo"
                      hint="Recommended landscape image (1920×1080 or larger, max 5 MB). Automatically compressed on upload."
                      value={draft.hero.coverImage}
                      onChange={(v) => updateField('hero', 'coverImage', v)}
                      onError={setError}
                    />
                    <BilingualInput
                      label="Eyebrow Text"
                      enValue={draft.hero.eyebrowEn}
                      bnValue={draft.hero.eyebrowBn}
                      onEnChange={(v) => updateField('hero', 'eyebrowEn', v)}
                      onBnChange={(v) => updateField('hero', 'eyebrowBn', v)}
                    />
                    <BilingualInput
                      label="Main Headline"
                      enValue={draft.hero.titleEn}
                      bnValue={draft.hero.titleBn}
                      onEnChange={(v) => updateField('hero', 'titleEn', v)}
                      onBnChange={(v) => updateField('hero', 'titleBn', v)}
                      multiline
                      rows={2}
                    />
                    <BilingualInput
                      label="Supporting Description"
                      enValue={draft.hero.subtitleEn}
                      bnValue={draft.hero.subtitleBn}
                      onEnChange={(v) => updateField('hero', 'subtitleEn', v)}
                      onBnChange={(v) => updateField('hero', 'subtitleBn', v)}
                      multiline
                      rows={3}
                    />
                    <BilingualInput
                      label="Primary Button Text"
                      enValue={draft.hero.primaryCtaEn}
                      bnValue={draft.hero.primaryCtaBn}
                      onEnChange={(v) => updateField('hero', 'primaryCtaEn', v)}
                      onBnChange={(v) => updateField('hero', 'primaryCtaBn', v)}
                    />
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Primary Button Link</label>
                      <input className="form-control" value={draft.hero.primaryCtaLink} onChange={(e) => updateField('hero', 'primaryCtaLink', e.target.value)} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Secondary Button Link</label>
                      <input className="form-control" value={draft.hero.secondaryCtaLink} onChange={(e) => updateField('hero', 'secondaryCtaLink', e.target.value)} />
                    </div>
                    <BilingualInput
                      label="Secondary Button Text"
                      enValue={draft.hero.secondaryCtaEn}
                      bnValue={draft.hero.secondaryCtaBn}
                      onEnChange={(v) => updateField('hero', 'secondaryCtaEn', v)}
                      onBnChange={(v) => updateField('hero', 'secondaryCtaBn', v)}
                    />
                  </>
                )}

                {activeTab === 'search' && (
                  <>
                    <BilingualInput label="Eyebrow" enValue={draft.search.eyebrowEn} bnValue={draft.search.eyebrowBn} onEnChange={(v) => updateField('search', 'eyebrowEn', v)} onBnChange={(v) => updateField('search', 'eyebrowBn', v)} />
                    <BilingualInput label="Location Field Label" enValue={draft.search.locationLabelEn} bnValue={draft.search.locationLabelBn} onEnChange={(v) => updateField('search', 'locationLabelEn', v)} onBnChange={(v) => updateField('search', 'locationLabelBn', v)} />
                    <BilingualInput label="Location Placeholder" enValue={draft.search.locationPlaceholderEn} bnValue={draft.search.locationPlaceholderBn} onEnChange={(v) => updateField('search', 'locationPlaceholderEn', v)} onBnChange={(v) => updateField('search', 'locationPlaceholderBn', v)} />
                    <BilingualInput label="Minimum Size Label" enValue={draft.search.sizeLabelEn} bnValue={draft.search.sizeLabelBn} onEnChange={(v) => updateField('search', 'sizeLabelEn', v)} onBnChange={(v) => updateField('search', 'sizeLabelBn', v)} />
                    <BilingualInput label="Maximum Budget Label" enValue={draft.search.budgetLabelEn} bnValue={draft.search.budgetLabelBn} onEnChange={(v) => updateField('search', 'budgetLabelEn', v)} onBnChange={(v) => updateField('search', 'budgetLabelBn', v)} />
                    <BilingualInput label="Search Button Label" enValue={draft.search.buttonEn} bnValue={draft.search.buttonBn} onEnChange={(v) => updateField('search', 'buttonEn', v)} onBnChange={(v) => updateField('search', 'buttonBn', v)} />
                  </>
                )}

                {activeTab === 'about' && (
                  <>
                    <ImageField
                      label="About Section Photo"
                      value={draft.about.image}
                      onChange={(v) => updateField('about', 'image', v)}
                      onError={setError}
                    />
                    <BilingualInput label="Eyebrow" enValue={draft.about.eyebrowEn} bnValue={draft.about.eyebrowBn} onEnChange={(v) => updateField('about', 'eyebrowEn', v)} onBnChange={(v) => updateField('about', 'eyebrowBn', v)} />
                    <BilingualInput label="Heading" enValue={draft.about.titleEn} bnValue={draft.about.titleBn} onEnChange={(v) => updateField('about', 'titleEn', v)} onBnChange={(v) => updateField('about', 'titleBn', v)} multiline rows={2} />
                    <BilingualInput label="Description" enValue={draft.about.bodyEn} bnValue={draft.about.bodyBn} onEnChange={(v) => updateField('about', 'bodyEn', v)} onBnChange={(v) => updateField('about', 'bodyBn', v)} multiline rows={4} />
                    <BilingualInput label="Trust Tagline" enValue={draft.about.taglineEn} bnValue={draft.about.taglineBn} onEnChange={(v) => updateField('about', 'taglineEn', v)} onBnChange={(v) => updateField('about', 'taglineBn', v)} />
                    <BilingualInput label="CTA Button Label" enValue={draft.about.ctaEn} bnValue={draft.about.ctaBn} onEnChange={(v) => updateField('about', 'ctaEn', v)} onBnChange={(v) => updateField('about', 'ctaBn', v)} />
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">CTA Link</label>
                      <input className="form-control" value={draft.about.ctaLink} onChange={(e) => updateField('about', 'ctaLink', e.target.value)} />
                    </div>
                  </>
                )}

                {activeTab === 'projectsSection' && (
                  <>
                    <BilingualInput label="Eyebrow" enValue={draft.projectsSection.eyebrowEn} bnValue={draft.projectsSection.eyebrowBn} onEnChange={(v) => updateField('projectsSection', 'eyebrowEn', v)} onBnChange={(v) => updateField('projectsSection', 'eyebrowBn', v)} />
                    <BilingualInput label="Section Heading" enValue={draft.projectsSection.titleEn} bnValue={draft.projectsSection.titleBn} onEnChange={(v) => updateField('projectsSection', 'titleEn', v)} onBnChange={(v) => updateField('projectsSection', 'titleBn', v)} />
                    <BilingualInput label="Subtitle" enValue={draft.projectsSection.subtitleEn} bnValue={draft.projectsSection.subtitleBn} onEnChange={(v) => updateField('projectsSection', 'subtitleEn', v)} onBnChange={(v) => updateField('projectsSection', 'subtitleBn', v)} multiline rows={2} />
                    <BilingualInput label="View All Link Label" enValue={draft.projectsSection.viewAllEn} bnValue={draft.projectsSection.viewAllBn} onEnChange={(v) => updateField('projectsSection', 'viewAllEn', v)} onBnChange={(v) => updateField('projectsSection', 'viewAllBn', v)} />
                  </>
                )}

                {activeTab === 'plotsSection' && (
                  <>
                    <BilingualInput label="Eyebrow" enValue={draft.plotsSection.eyebrowEn} bnValue={draft.plotsSection.eyebrowBn} onEnChange={(v) => updateField('plotsSection', 'eyebrowEn', v)} onBnChange={(v) => updateField('plotsSection', 'eyebrowBn', v)} />
                    <BilingualInput label="Section Heading" enValue={draft.plotsSection.titleEn} bnValue={draft.plotsSection.titleBn} onEnChange={(v) => updateField('plotsSection', 'titleEn', v)} onBnChange={(v) => updateField('plotsSection', 'titleBn', v)} />
                    <BilingualInput label="Subtitle" enValue={draft.plotsSection.subtitleEn} bnValue={draft.plotsSection.subtitleBn} onEnChange={(v) => updateField('plotsSection', 'subtitleEn', v)} onBnChange={(v) => updateField('plotsSection', 'subtitleBn', v)} multiline rows={2} />
                    <BilingualInput label="Button Label" enValue={draft.plotsSection.ctaEn} bnValue={draft.plotsSection.ctaBn} onEnChange={(v) => updateField('plotsSection', 'ctaEn', v)} onBnChange={(v) => updateField('plotsSection', 'ctaBn', v)} />
                  </>
                )}

                {activeTab === 'whySection' && (
                  <>
                    <BilingualInput label="Eyebrow" enValue={draft.whySection.eyebrowEn} bnValue={draft.whySection.eyebrowBn} onEnChange={(v) => updateField('whySection', 'eyebrowEn', v)} onBnChange={(v) => updateField('whySection', 'eyebrowBn', v)} />
                    <BilingualInput label="Heading" enValue={draft.whySection.titleEn} bnValue={draft.whySection.titleBn} onEnChange={(v) => updateField('whySection', 'titleEn', v)} onBnChange={(v) => updateField('whySection', 'titleBn', v)} />
                    {draft.whySection.items.map((item, idx) => (
                      <div className="col-12" key={idx}>
                        <div className="border p-3 bg-light">
                          <h6 className="small fw-bold text-uppercase mb-3">Pillar {item.number}</h6>
                          <div className="row g-3">
                            <BilingualInput label="Title" enValue={item.titleEn} bnValue={item.titleBn} onEnChange={(v) => updateWhyItem(idx, 'titleEn', v)} onBnChange={(v) => updateWhyItem(idx, 'titleBn', v)} />
                            <BilingualInput label="Description" enValue={item.descEn} bnValue={item.descBn} onEnChange={(v) => updateWhyItem(idx, 'descEn', v)} onBnChange={(v) => updateWhyItem(idx, 'descBn', v)} multiline rows={2} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {activeTab === 'gallerySection' && (
                  <>
                    <ImageField
                      label="Custom Featured Gallery Photo (optional)"
                      hint="If set, this photo appears first as the large featured tile in the homepage gallery."
                      value={draft.gallerySection.featuredImage}
                      onChange={(v) => updateField('gallerySection', 'featuredImage', v)}
                      onError={setError}
                    />
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Featured Photo Caption</label>
                      <input className="form-control" value={draft.gallerySection.featuredTitle} onChange={(e) => updateField('gallerySection', 'featuredTitle', e.target.value)} placeholder="e.g. Riverfront View" />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Featured Photo Location</label>
                      <input className="form-control" value={draft.gallerySection.featuredLocation} onChange={(e) => updateField('gallerySection', 'featuredLocation', e.target.value)} placeholder="e.g. Dhaka, Bangladesh" />
                    </div>
                    <BilingualInput label="Eyebrow" enValue={draft.gallerySection.eyebrowEn} bnValue={draft.gallerySection.eyebrowBn} onEnChange={(v) => updateField('gallerySection', 'eyebrowEn', v)} onBnChange={(v) => updateField('gallerySection', 'eyebrowBn', v)} />
                    <BilingualInput label="Heading" enValue={draft.gallerySection.titleEn} bnValue={draft.gallerySection.titleBn} onEnChange={(v) => updateField('gallerySection', 'titleEn', v)} onBnChange={(v) => updateField('gallerySection', 'titleBn', v)} />
                    <BilingualInput label="Subtitle" enValue={draft.gallerySection.subtitleEn} bnValue={draft.gallerySection.subtitleBn} onEnChange={(v) => updateField('gallerySection', 'subtitleEn', v)} onBnChange={(v) => updateField('gallerySection', 'subtitleBn', v)} />
                    <BilingualInput label="Link Label" enValue={draft.gallerySection.ctaEn} bnValue={draft.gallerySection.ctaBn} onEnChange={(v) => updateField('gallerySection', 'ctaEn', v)} onBnChange={(v) => updateField('gallerySection', 'ctaBn', v)} />
                  </>
                )}

                {activeTab === 'ctaBanner' && (
                  <>
                    <BilingualInput label="Eyebrow" enValue={draft.ctaBanner.eyebrowEn} bnValue={draft.ctaBanner.eyebrowBn} onEnChange={(v) => updateField('ctaBanner', 'eyebrowEn', v)} onBnChange={(v) => updateField('ctaBanner', 'eyebrowBn', v)} />
                    <BilingualInput label="Headline" enValue={draft.ctaBanner.titleEn} bnValue={draft.ctaBanner.titleBn} onEnChange={(v) => updateField('ctaBanner', 'titleEn', v)} onBnChange={(v) => updateField('ctaBanner', 'titleBn', v)} />
                    <BilingualInput label="Description" enValue={draft.ctaBanner.subtitleEn} bnValue={draft.ctaBanner.subtitleBn} onEnChange={(v) => updateField('ctaBanner', 'subtitleEn', v)} onBnChange={(v) => updateField('ctaBanner', 'subtitleBn', v)} multiline rows={2} />
                    <BilingualInput label="Primary Button Text" enValue={draft.ctaBanner.primaryCtaEn} bnValue={draft.ctaBanner.primaryCtaBn} onEnChange={(v) => updateField('ctaBanner', 'primaryCtaEn', v)} onBnChange={(v) => updateField('ctaBanner', 'primaryCtaBn', v)} />
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Primary Button Link</label>
                      <input className="form-control" value={draft.ctaBanner.primaryCtaLink} onChange={(e) => updateField('ctaBanner', 'primaryCtaLink', e.target.value)} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Secondary Button Link</label>
                      <input className="form-control" value={draft.ctaBanner.secondaryCtaLink} onChange={(e) => updateField('ctaBanner', 'secondaryCtaLink', e.target.value)} />
                    </div>
                    <BilingualInput label="Secondary Button Text" enValue={draft.ctaBanner.secondaryCtaEn} bnValue={draft.ctaBanner.secondaryCtaBn} onEnChange={(v) => updateField('ctaBanner', 'secondaryCtaEn', v)} onBnChange={(v) => updateField('ctaBanner', 'secondaryCtaBn', v)} />
                  </>
                )}

                {activeTab === 'footer' && (
                  <>
                    <BilingualInput label="Footer Company Description" enValue={draft.footer.descriptionEn} bnValue={draft.footer.descriptionBn} onEnChange={(v) => updateField('footer', 'descriptionEn', v)} onBnChange={(v) => updateField('footer', 'descriptionBn', v)} multiline rows={3} />
                    <BilingualInput label="Copyright Text" enValue={draft.footer.copyrightEn} bnValue={draft.footer.copyrightBn} onEnChange={(v) => updateField('footer', 'copyrightEn', v)} onBnChange={(v) => updateField('footer', 'copyrightBn', v)} />
                    <div className="col-12 mt-2">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <h6 className="mb-0">Office Locations & Contact Details</h6>
                        <button type="button" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1" onClick={addOffice}>
                          <Plus size={14} /> Add Office
                        </button>
                      </div>
                      <div className="d-grid gap-3">
                        {draft.footer.offices.map((office, idx) => (
                          <div className="border p-3 bg-light" key={idx}>
                            <div className="d-flex justify-content-between align-items-center mb-2">
                              <strong className="small">Office #{idx + 1}</strong>
                              {draft.footer.offices.length > 1 && (
                                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => removeOffice(idx)}>
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                            <div className="row g-2">
                              <div className="col-md-6">
                                <label className="form-label small">Name (English)</label>
                                <input className="form-control form-control-sm" value={office.nameEn || ''} onChange={(e) => updateOffice(idx, 'nameEn', e.target.value)} />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small">Name (বাংলা)</label>
                                <input className="form-control form-control-sm" value={office.nameBn || ''} onChange={(e) => updateOffice(idx, 'nameBn', e.target.value)} />
                              </div>
                              <div className="col-12">
                                <label className="form-label small">Address</label>
                                <input className="form-control form-control-sm" value={office.address || ''} onChange={(e) => updateOffice(idx, 'address', e.target.value)} />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small">Phone</label>
                                <input className="form-control form-control-sm" value={office.phone || ''} onChange={(e) => updateOffice(idx, 'phone', e.target.value)} />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small">Email</label>
                                <input className="form-control form-control-sm" type="email" value={office.email || ''} onChange={(e) => updateOffice(idx, 'email', e.target.value)} />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-4 pt-3 border-top d-flex justify-content-end">
                <button type="submit" className="btn btn-primary d-inline-flex align-items-center gap-2" disabled={saving}>
                  <Save size={16} /> {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
