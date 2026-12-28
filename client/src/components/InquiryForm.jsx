import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

const BD_PHONE_RE = /^(?:\+?8801[3-9]\d{8}|01[3-9]\d{8}|\+?[0-9][0-9\-()\s]{5,18})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MESSAGE = 2000;

const COPY = {
  en: {
    nameLabel: 'Full Name',
    namePlaceholder: 'Enter your full name',
    phoneLabel: 'Phone Number',
    phonePlaceholder: 'e.g. 01712-345678',
    emailLabel: 'Email Address',
    emailPlaceholder: 'name@example.com',
    projectLabel: 'Interested Project',
    selectProject: 'Select a project',
    generalOption: 'General inquiry (no specific project)',
    plotLabel: 'Interested Plot',
    wholeProject: 'Whole project / not sure yet',
    messageLabel: 'Your Message',
    messagePlaceholder:
      'Share your preferred plot size, budget range, or a convenient time for our advisor to call you…',
    submit: 'Submit Inquiry',
    submitting: 'Submitting Inquiry…',
    contactHint: 'Please provide at least a valid phone number or email address.',
    privacyNote: 'Your details are kept confidential and used only by RCPDL advisors.',
    successTitle: 'Inquiry Submitted Successfully',
    successBody:
      'Thank you for reaching out to RC Property Development Ltd. Our property advisor will review your inquiry and contact you shortly.',
    sendAnother: 'Submit Another Inquiry',
    loadingPlots: 'Loading available plots…',
    errName: 'Please enter your full name.',
    errContact: 'Please enter a phone number or an email address.',
    errPhone: 'Please enter a valid Bangladesh phone number (e.g. 01700000000 or +8801700000000).',
    errEmail: 'Please enter a valid email address.',
    errMessage: `Message cannot exceed ${MAX_MESSAGE} characters.`,
    plotContext: 'Selected Plot',
    projectContext: 'Selected Project',
    sqFt: 'sq ft',
    plotPrefix: 'Plot',
    optional: 'optional',
  },
  bn: {
    nameLabel: 'পূর্ণ নাম',
    namePlaceholder: 'আপনার পূর্ণ নাম লিখুন',
    phoneLabel: 'ফোন নম্বর',
    phonePlaceholder: 'যেমন: 01712-345678',
    emailLabel: 'ইমেইল ঠিকানা',
    emailPlaceholder: 'name@example.com',
    projectLabel: 'আগ্রহী প্রকল্প',
    selectProject: 'প্রকল্প নির্বাচন করুন',
    generalOption: 'সাধারণ অনুসন্ধান (নির্দিষ্ট প্রকল্প নয়)',
    plotLabel: 'আগ্রহী প্লট',
    wholeProject: 'সম্পূর্ণ প্রকল্প / এখনো নিশ্চিত নই',
    messageLabel: 'আপনার বার্তা',
    messagePlaceholder:
      'আপনার পছন্দের প্লটের আকার, বাজেট অথবা যোগাযোগের সুবিধাজনক সময় লিখুন…',
    submit: 'অনুসন্ধান জমা দিন',
    submitting: 'জমা দেওয়া হচ্ছে…',
    contactHint: 'অনুগ্রহ করে অন্তত একটি সঠিক ফোন নম্বর অথবা ইমেইল ঠিকানা দিন।',
    privacyNote: 'আপনার তথ্য সম্পূর্ণ গোপন রাখা হবে এবং শুধুমাত্র RCPDL উপদেষ্টারা ব্যবহার করবেন।',
    successTitle: 'আপনার অনুসন্ধান সফলভাবে জমা হয়েছে',
    successBody:
      'RC Property Development Ltd.-এর সাথে যোগাযোগ করার জন্য ধন্যবাদ। আমাদের প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।',
    sendAnother: 'আরেকটি অনুসন্ধান পাঠান',
    loadingPlots: 'উপলব্ধ প্লট লোড হচ্ছে…',
    errName: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।',
    errContact: 'অনুগ্রহ করে একটি ফোন নম্বর অথবা ইমেইল ঠিকানা দিন।',
    errPhone: 'অনুগ্রহ করে একটি সঠিক বাংলাদেশী ফোন নম্বর লিখুন (যেমন: 01700000000 বা +8801700000000)।',
    errEmail: 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।',
    errMessage: `বার্তাটি সর্বোচ্চ ${MAX_MESSAGE} অক্ষরের হতে পারবে।`,
    plotContext: 'নির্বাচিত প্লট',
    projectContext: 'নির্বাচিত প্রকল্প',
    sqFt: 'বর্গফুট',
    plotPrefix: 'প্লট',
    optional: 'ঐচ্ছিক',
  },
};

export default function InquiryForm({
  project = null,
  plots = [],
  selectedPlotId = '',
  projectsList = null,
  lockProject = false,
  onProjectChange,
}) {
  const { user } = useAuth();
  const { isBangla } = useLanguage();
  const t = isBangla ? COPY.bn : COPY.en;
  const submittingRef = useRef(false);

  const isContextualProject = Boolean(project?.id) || lockProject;

  const [availableProjects, setAvailableProjects] = useState(
    () => (Array.isArray(projectsList) ? projectsList : []),
  );
  const [fetchedPlots, setFetchedPlots] = useState([]);
  const [loadingPlots, setLoadingPlots] = useState(false);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    project_id: project?.id ? String(project.id) : '',
    plot_id: selectedPlotId ? String(selectedPlotId) : '',
    message: '',
    website: '', // honeypot, must stay empty
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const [error, setError] = useState('');

  // Load valid projects when rendered in general mode without projectsList
  useEffect(() => {
    if (isContextualProject) return;
    if (Array.isArray(projectsList)) {
      setAvailableProjects(projectsList);
      return;
    }
    let active = true;
    api
      .get('/projects')
      .then((res) => {
        if (active) setAvailableProjects(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isContextualProject, projectsList]);

  // Pre-fill contact fields from authenticated user account
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      name: f.name || user.username || '',
      email: f.email || user.email || '',
      phone: f.phone || user.phone || '',
    }));
  }, [user]);

  // Keep project/plot synced in contextual mode
  useEffect(() => {
    if (!project?.id) return;
    setForm((f) => ({
      ...f,
      project_id: String(project.id),
      plot_id:
        f.project_id && f.project_id !== String(project.id) ? '' : f.plot_id,
    }));
  }, [project?.id]);

  // Sync when a plot's "Enquire" button is clicked
  useEffect(() => {
    if (!selectedPlotId) return;
    setForm((f) => ({ ...f, plot_id: String(selectedPlotId) }));
    setSubmitted(false);
  }, [selectedPlotId]);

  const effectiveProject = useMemo(() => {
    if (project?.id) return project;
    return availableProjects.find((p) => String(p.id) === String(form.project_id)) || null;
  }, [project, availableProjects, form.project_id]);

  // In general mode, fetch plots for the chosen project so plot/project can never mismatch
  useEffect(() => {
    if (isContextualProject) return;
    if (!effectiveProject?.slug) {
      setFetchedPlots([]);
      return;
    }
    let active = true;
    setLoadingPlots(true);
    api
      .get(`/projects/${effectiveProject.slug}`)
      .then((res) => {
        if (!active) return;
        setFetchedPlots(Array.isArray(res.data?.plots) ? res.data.plots : []);
      })
      .catch(() => {
        if (active) setFetchedPlots([]);
      })
      .finally(() => {
        if (active) setLoadingPlots(false);
      });
    return () => { active = false; };
  }, [isContextualProject, effectiveProject?.slug]);

  const openPlots = useMemo(() => {
    const source = isContextualProject ? plots : fetchedPlots;
    return source.filter((p) => p.status !== 'sold');
  }, [isContextualProject, plots, fetchedPlots]);

  const selectedPlot = useMemo(
    () => openPlots.find((p) => String(p.id) === String(form.plot_id)) || null,
    [openPlots, form.plot_id],
  );

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors((prev) => (prev[key] || prev.contact ? { ...prev, [key]: '', contact: '' } : prev));
    if (error) setError('');
  };

  const handleProjectChange = (nextProjectId) => {
    setForm((f) => ({ ...f, project_id: nextProjectId, plot_id: '' }));
    setFieldErrors((prev) => ({ ...prev, project_id: '', plot_id: '' }));
    if (error) setError('');
    if (onProjectChange) {
      const matched = availableProjects.find((p) => String(p.id) === String(nextProjectId)) || null;
      onProjectChange(matched);
    }
  };

  const validate = () => {
    const errs = {};
    const name = form.name.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    const message = form.message.trim();

    if (!name) errs.name = t.errName;
    if (!phone && !email) errs.contact = t.errContact;
    if (phone && !BD_PHONE_RE.test(phone)) errs.phone = t.errPhone;
    if (email && (email.length > 120 || !EMAIL_RE.test(email))) errs.email = t.errEmail;
    if (message.length > MAX_MESSAGE) errs.message = t.errMessage;

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || sending) return;
    if (!validate()) return;

    submittingRef.current = true;
    setSending(true);
    setError('');
    try {
      const projectId = project?.id
        ? Number(project.id)
        : form.project_id
          ? Number(form.project_id)
          : null;
      const plotId = selectedPlot ? Number(selectedPlot.id) : null;

      // API call: POST /api/leads -> server/routes/leads/public.js; validate and save a public inquiry.
      const { data } = await api.post('/leads', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        project_id: projectId,
        plot_id: plotId,
        message: form.message.trim(),
        website: form.website,
      });

      setSubmitMessage(data?.message || '');
      setSubmitted(true);
      setFieldErrors({});
      setForm((f) => ({
        ...f,
        plot_id: '',
        message: '',
        ...(isContextualProject ? {} : { project_id: '' }),
      }));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSending(false);
      submittingRef.current = false;
    }
  };

  const resetForAnother = () => {
    setSubmitted(false);
    setSubmitMessage('');
    setError('');
  };

  if (submitted) {
    return (
      <div className="rc-inq-success" role="status" aria-live="polite" data-no-translate>
        <div className="rc-inq-success-icon" aria-hidden="true">
          <CheckCircle2 size={34} />
        </div>
        <h3>{t.successTitle}</h3>
        <p>{t.successBody}</p>
        {!isBangla && submitMessage && submitMessage !== t.successBody && (
          <p className="rc-inq-success-meta">{submitMessage}</p>
        )}
        <button
          type="button"
          className="rc-inq-btn-outline"
          onClick={resetForAnother}
        >
          {t.sendAnother}
        </button>
      </div>
    );
  }

  return (
    <form className="rc-inq-form" onSubmit={submit} noValidate data-no-translate>
      {(isContextualProject || selectedPlot) && (
        <div className="rc-inq-context">
          {effectiveProject && (
            <span className="rc-inq-chip">
              <small>{t.projectContext}</small>
              <strong>{effectiveProject.name}</strong>
            </span>
          )}
          {selectedPlot && (
            <span className="rc-inq-chip rc-inq-chip-gold">
              <small>{t.plotContext}</small>
              <strong>
                {t.plotPrefix} {selectedPlot.plot_number}
                {selectedPlot.size_sqft ? ` · ${Number(selectedPlot.size_sqft).toLocaleString()} ${t.sqFt}` : ''}
              </strong>
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="rc-inq-alert" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {fieldErrors.contact && (
        <div className="rc-inq-alert rc-inq-alert-warn" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{fieldErrors.contact}</span>
        </div>
      )}

      <div className="rc-inq-grid">
        <div className="rc-inq-field rc-inq-col-span-2">
          <label htmlFor="inq-name">
            {t.nameLabel} <span className="rc-req" aria-hidden="true">*</span>
          </label>
          <input
            id="inq-name"
            name="name"
            type="text"
            className={`rc-inq-input ${fieldErrors.name ? 'is-invalid' : ''}`}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder={t.namePlaceholder}
            maxLength={100}
            autoComplete="name"
            aria-invalid={Boolean(fieldErrors.name)}
            required
          />
          {fieldErrors.name && <span className="rc-inq-error">{fieldErrors.name}</span>}
        </div>

        <div className="rc-inq-field">
          <label htmlFor="inq-phone">{t.phoneLabel}</label>
          <input
            id="inq-phone"
            name="phone"
            type="tel"
            className={`rc-inq-input ${fieldErrors.phone ? 'is-invalid' : ''}`}
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            placeholder={t.phonePlaceholder}
            maxLength={20}
            autoComplete="tel"
            aria-invalid={Boolean(fieldErrors.phone)}
          />
          {fieldErrors.phone && <span className="rc-inq-error">{fieldErrors.phone}</span>}
        </div>

        <div className="rc-inq-field">
          <label htmlFor="inq-email">{t.emailLabel}</label>
          <input
            id="inq-email"
            name="email"
            type="email"
            className={`rc-inq-input ${fieldErrors.email ? 'is-invalid' : ''}`}
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            placeholder={t.emailPlaceholder}
            maxLength={120}
            autoComplete="email"
            aria-invalid={Boolean(fieldErrors.email)}
          />
          {fieldErrors.email && <span className="rc-inq-error">{fieldErrors.email}</span>}
        </div>

        {!isContextualProject && (
          <div className={`rc-inq-field ${openPlots.length || loadingPlots ? '' : 'rc-inq-col-span-2'}`}>
            <label htmlFor="inq-project">
              {t.projectLabel} <span className="rc-opt">({t.optional})</span>
            </label>
            <select
              id="inq-project"
              name="project_id"
              className="rc-inq-input"
              value={form.project_id}
              onChange={(e) => handleProjectChange(e.target.value)}
            >
              <option value="">{t.generalOption}</option>
              {availableProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}{p.location ? ` — ${p.location}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {(loadingPlots || openPlots.length > 0) && (
          <div className={`rc-inq-field ${isContextualProject ? 'rc-inq-col-span-2' : ''}`}>
            <label htmlFor="inq-plot">
              {t.plotLabel} <span className="rc-opt">({t.optional})</span>
            </label>
            <select
              id="inq-plot"
              name="plot_id"
              className="rc-inq-input"
              value={form.plot_id}
              disabled={loadingPlots}
              onChange={(e) => set('plot_id', e.target.value)}
            >
              <option value="">{loadingPlots ? t.loadingPlots : t.wholeProject}</option>
              {openPlots.map((p) => (
                <option key={p.id} value={p.id}>
                  {t.plotPrefix} {p.plot_number}
                  {p.size_sqft ? ` — ${Number(p.size_sqft).toLocaleString()} ${t.sqFt}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="rc-inq-field rc-inq-col-span-2">
          <div className="rc-inq-label-row">
            <label htmlFor="inq-message">
              {t.messageLabel} <span className="rc-opt">({t.optional})</span>
            </label>
            <span className="rc-inq-counter" aria-live="polite">
              {form.message.length}/{MAX_MESSAGE}
            </span>
          </div>
          <textarea
            id="inq-message"
            name="message"
            className={`rc-inq-input rc-inq-textarea ${fieldErrors.message ? 'is-invalid' : ''}`}
            rows={4}
            value={form.message}
            onChange={(e) => set('message', e.target.value)}
            maxLength={MAX_MESSAGE}
            placeholder={t.messagePlaceholder}
            aria-invalid={Boolean(fieldErrors.message)}
          />
          {fieldErrors.message && <span className="rc-inq-error">{fieldErrors.message}</span>}
        </div>
      </div>

      {/* Honeypot: hidden from people, bots fill it */}
      <div style={{ position: 'absolute', left: '-9999px' }} aria-hidden="true">
        <input
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => set('website', e.target.value)}
        />
      </div>

      <p className="rc-inq-hint">{t.contactHint}</p>

      <button type="submit" className="rc-inq-submit" disabled={sending}>
        {sending ? (
          <>
            <Loader2 size={18} className="rc-spin" aria-hidden="true" />
            {t.submitting}
          </>
        ) : (
          <>
            <Send size={17} aria-hidden="true" />
            {t.submit}
          </>
        )}
      </button>

      <p className="rc-inq-privacy">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>{t.privacyNote}</span>
      </p>
    </form>
  );
}
