import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';

export default function InquiryForm({ project, plots = [], selectedPlotId = '' }) {
  const { user } = useAuth();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    plot_id: '',
    message: '',
    website: '', // honeypot, must stay empty
  });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  // Pre-fill from the logged-in account
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      name: f.name || user.username || '',
      email: f.email || user.email || '',
      phone: f.phone || user.phone || '',
    }));
  }, [user]);

  // When a plot's "Enquire" button is clicked
  useEffect(() => {
    if (selectedPlotId) setForm((f) => ({ ...f, plot_id: String(selectedPlotId) }));
  }, [selectedPlotId]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    setDone('');
    try {
      const { data } = await api.post('/leads', {
        ...form,
        project_id: project.id,
        plot_id: form.plot_id || null,
      });
      setDone(data.message || 'Thank you! We will contact you soon.');
      setForm((f) => ({ ...f, plot_id: '', message: '' }));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSending(false);
    }
  };

  const openPlots = plots.filter((p) => p.status !== 'sold');

  return (
    <form onSubmit={submit}>
      {done && <div className="alert alert-success">{done}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3">
        <div className="col-md-6">
          <label className="form-label">Your name *</label>
          <input
            className="form-control"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            maxLength={100}
            required
          />
        </div>
        <div className="col-md-6">
          <label className="form-label">Phone</label>
          <input
            className="form-control"
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            placeholder="e.g. 01700000000"
            maxLength={20}
          />
        </div>
        <div className="col-md-6">
          <label className="form-label">Email</label>
          <input
            type="email"
            className="form-control"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            maxLength={120}
          />
        </div>
        <div className="col-md-6">
          <label className="form-label">Interested in a specific plot? (optional)</label>
          <select
            className="form-select"
            value={form.plot_id}
            onChange={(e) => set('plot_id', e.target.value)}
          >
            <option value="">Whole project / not sure yet</option>
            {openPlots.map((p) => (
              <option key={p.id} value={p.id}>
                Plot {p.plot_number} — {p.size_sqft} sq ft
              </option>
            ))}
          </select>
        </div>
        <div className="col-12">
          <label className="form-label">Message</label>
          <textarea
            className="form-control"
            rows={3}
            value={form.message}
            onChange={(e) => set('message', e.target.value)}
            maxLength={2000}
            placeholder="Tell us what you are looking for…"
          />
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

        <div className="col-12">
          <button className="btn btn-primary" disabled={sending}>
            {sending ? 'Sending…' : 'Send Inquiry'}
          </button>
          <span className="text-muted small ms-3">Phone or email is required.</span>
        </div>
      </div>
    </form>
  );
}