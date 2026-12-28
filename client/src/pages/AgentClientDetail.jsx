import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail, Phone, Save } from 'lucide-react';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import {
  ACTIVITY_TYPES,
  ACTIVITY_TYPE_MAP,
  LEAD_STATUSES,
  formatDateTime,
  leadStatusLabel,
} from '../utils/crm';

export default function AgentClientDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [status, setStatus] = useState('new');
  const [statusNote, setStatusNote] = useState('');
  const [notes, setNotes] = useState('');
  const [activity, setActivity] = useState({
    activity_type: 'phone_call',
    description: '',
    next_followup: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      // API call: GET /api/agent/clients/{id} -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      const res = await api.get(`/agent/clients/${id}`);
      setData(res.data);
      setStatus(res.data.client.status);
      setNotes(res.data.client.notes || '');
      setError('');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      // API call: PATCH /api/agent/clients/{id}/status -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      await api.patch(`/agent/clients/${id}/status`, { status, note: statusNote });
      setStatusNote('');
      setNotice('Client status updated and recorded in history.');
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const saveNotes = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      // API call: PATCH /api/agent/clients/{id}/notes -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      await api.patch(`/agent/clients/${id}/notes`, { notes });
      setNotice('Client notes saved.');
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const addActivity = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      // API call: POST /api/agent/clients/{id}/activities -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      await api.post(`/agent/clients/${id}/activities`, {
        activity_type: activity.activity_type,
        description: activity.description,
        next_followup: activity.next_followup ? new Date(activity.next_followup).toISOString() : null,
      });
      setActivity({ activity_type: 'phone_call', description: '', next_followup: '' });
      setNotice('Activity recorded.');
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const completeFollowup = async (activityId) => {
    try {
      // API call: PATCH /api/agent/followups/{activityId} -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      await api.patch(`/agent/followups/${activityId}`, { followup_status: 'completed' });
      setNotice('Follow-up marked as completed.');
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  if (loading) return <div className="admin-panel">Loading client profile…</div>;
  if (error && !data) return <div className="alert alert-danger">{error}</div>;
  if (!data) return null;

  const { client, status_history: history, activities } = data;
  const followups = activities.filter((a) => a.next_followup);

  return (
    <>
      <header className="admin-page-header">
        <div>
          <Link to="/agent/clients" className="text-link d-inline-flex align-items-center gap-1 mb-2">
            <ArrowLeft size={15} /> Back to My Clients
          </Link>
          <p className="eyebrow">Client Profile</p>
          <div className="d-flex align-items-center gap-3 flex-wrap">
            <h1 className="mb-0">{client.name}</h1>
            <StatusBadge status={client.status} />
          </div>
          <p className="mt-2">
            {client.project_name || 'No project'}
            {client.plot_number ? ` · Plot ${client.plot_number}` : ''}
            {client.size_sqft ? ` (${client.size_sqft} sqft)` : ''}
          </p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          {client.phone && (
            <a className="btn btn-outline-primary d-inline-flex align-items-center gap-2" href={`tel:${client.phone}`}>
              <Phone size={15} /> {client.phone}
            </a>
          )}
          {client.email && (
            <a className="btn btn-outline-secondary d-inline-flex align-items-center gap-2" href={`mailto:${client.email}`}>
              <Mail size={15} /> Email
            </a>
          )}
        </div>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-4 mb-4">
        <div className="col-lg-5">
          <div className="d-grid gap-4">
            <section className="admin-panel">
              <h5 className="mb-3">Client Details</h5>
              <dl className="row small mb-0">
                <dt className="col-5 text-muted">Phone</dt><dd className="col-7">{client.phone || '—'}</dd>
                <dt className="col-5 text-muted">Email</dt><dd className="col-7">{client.email || '—'}</dd>
                <dt className="col-5 text-muted">Project</dt><dd className="col-7">{client.project_name || '—'}</dd>
                <dt className="col-5 text-muted">Plot</dt><dd className="col-7">{client.plot_number ? `Plot ${client.plot_number}` : 'Whole project'}</dd>
                <dt className="col-5 text-muted">Inquiry Date</dt><dd className="col-7">{formatDateTime(client.created_at)}</dd>
                <dt className="col-5 text-muted">Assigned At</dt><dd className="col-7">{formatDateTime(client.assigned_at)}</dd>
                <dt className="col-5 text-muted">Message</dt><dd className="col-7" style={{ whiteSpace: 'pre-wrap' }}>{client.message || '—'}</dd>
              </dl>
            </section>

            <form className="admin-panel" onSubmit={updateStatus}>
              <h5 className="mb-3">Update Client Status</h5>
              <label className="form-label small fw-semibold">Status</label>
              <select className="form-select mb-3" value={status} onChange={(e) => setStatus(e.target.value)}>
                {LEAD_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <label className="form-label small fw-semibold">Status Update Note (optional)</label>
              <input
                className="form-control mb-3"
                maxLength={500}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Reason or summary for this update"
              />
              <button className="btn btn-primary" disabled={saving}>Update Status</button>
            </form>

            <form className="admin-panel" onSubmit={saveNotes}>
              <h5 className="mb-3">Agent Notes</h5>
              <textarea
                className="form-control mb-3"
                rows={4}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add private follow-up notes for this client…"
              />
              <button className="btn btn-outline-primary d-inline-flex align-items-center gap-2" disabled={saving}>
                <Save size={15} /> Save Notes
              </button>
            </form>
          </div>
        </div>

        <div className="col-lg-7">
          <div className="d-grid gap-4">
            <form className="admin-panel" onSubmit={addActivity}>
              <h5 className="mb-3">Log Activity / Schedule Follow-up</h5>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Activity Type</label>
                  <select
                    className="form-select"
                    value={activity.activity_type}
                    onChange={(e) => setActivity({ ...activity, activity_type: e.target.value })}
                  >
                    {ACTIVITY_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Next Follow-up (optional)</label>
                  <input
                    type="datetime-local"
                    className="form-control"
                    value={activity.next_followup}
                    onChange={(e) => setActivity({ ...activity, next_followup: e.target.value })}
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Description *</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    required
                    maxLength={2000}
                    value={activity.description}
                    onChange={(e) => setActivity({ ...activity, description: e.target.value })}
                    placeholder="Summarize the phone call, meeting, email, site visit, or note…"
                  />
                </div>
              </div>
              <button className="btn btn-primary mt-3" disabled={saving}>Record Activity</button>
            </form>

            <section className="admin-table-card">
              <div className="p-3 border-bottom"><h5 className="mb-0">Follow-up Schedule</h5></div>
              <div className="p-3">
                {followups.length === 0 ? (
                  <p className="text-muted small mb-0">No follow-ups scheduled for this client yet.</p>
                ) : followups.map((f) => (
                  <div key={f.id} className="d-flex justify-content-between align-items-start gap-2 border-bottom pb-2 mb-2">
                    <div className="small">
                      <strong>{formatDateTime(f.next_followup)}</strong> <StatusBadge status={f.followup_status} />
                      <div className="text-muted">{ACTIVITY_TYPE_MAP[f.activity_type] || f.activity_type}: {f.description}</div>
                    </div>
                    {f.followup_status === 'pending' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1 text-nowrap"
                        onClick={() => completeFollowup(f.id)}
                      >
                        <CheckCircle2 size={14} /> Complete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-table-card">
              <div className="p-3 border-bottom"><h5 className="mb-0">Contact & Activity History</h5></div>
              <div className="p-3">
                {activities.length === 0 ? (
                  <p className="text-muted small mb-0">No activities recorded yet.</p>
                ) : activities.map((a) => (
                  <div key={a.id} className="border-bottom pb-2 mb-2 small">
                    <div className="d-flex justify-content-between gap-2">
                      <strong>{ACTIVITY_TYPE_MAP[a.activity_type] || a.activity_type} · {a.agent_name || 'Agent'}</strong>
                      <span className="text-muted text-nowrap">{formatDateTime(a.created_at)}</span>
                    </div>
                    <div>{a.description}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-table-card">
              <div className="p-3 border-bottom"><h5 className="mb-0">Status History</h5></div>
              <div className="p-3">
                {history.length === 0 ? (
                  <p className="text-muted small mb-0">No status transitions recorded yet.</p>
                ) : history.map((h) => (
                  <div key={h.id} className="border-bottom pb-2 mb-2 small">
                    <div className="d-flex justify-content-between gap-2">
                      <strong>
                        {h.previous_status ? leadStatusLabel(h.previous_status) : 'Created'} → {leadStatusLabel(h.new_status)}
                      </strong>
                      <span className="text-muted text-nowrap">{formatDateTime(h.created_at)}</span>
                    </div>
                    <div className="text-muted">Updated by {h.updated_by_name || 'System'}</div>
                    {h.note && <div>{h.note}</div>}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
