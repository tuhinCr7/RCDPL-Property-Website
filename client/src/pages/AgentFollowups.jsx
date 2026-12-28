import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Pencil, X } from 'lucide-react';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { ACTIVITY_TYPE_MAP, formatDateTime, toDatetimeLocal } from '../utils/crm';

const BUCKETS = [
  ['today', "Today's Follow-ups"],
  ['upcoming', 'Upcoming'],
  ['overdue', 'Overdue'],
  ['completed', 'Completed'],
  ['all', 'All'],
];

export default function AgentFollowups() {
  const [params, setParams] = useSearchParams();
  const bucket = params.get('bucket') || 'today';
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ next_followup: '', description: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // API call: GET /api/agent/followups -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      const { data } = await api.get('/agent/followups', { params: { bucket } });
      setItems(data);
      setError('');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [bucket]);

  useEffect(() => {
    load();
  }, [load]);

  const markComplete = async (item) => {
    try {
      // API call: PATCH /api/agent/followups/{item.id} -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      await api.patch(`/agent/followups/${item.id}`, { followup_status: 'completed' });
      setNotice('Follow-up marked as completed.');
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const startEdit = (item) => {
    setEditing(item);
    setEditForm({
      next_followup: toDatetimeLocal(item.next_followup),
      description: item.description || '',
    });
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    try {
      // API call: PATCH /api/agent/followups/{editing.id} -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      await api.patch(`/agent/followups/${editing.id}`, {
        next_followup: new Date(editForm.next_followup).toISOString(),
        description: editForm.description,
      });
      setEditing(null);
      setNotice('Follow-up updated.');
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Schedule</p>
          <h1>Follow-ups</h1>
          <p>Stay on top of today's, upcoming, overdue, and completed client follow-ups.</p>
        </div>
        <Link className="btn btn-primary" to="/agent/clients">Schedule from Client</Link>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="d-flex flex-wrap gap-2 mb-4">
        {BUCKETS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn btn-sm ${bucket === key ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setParams({ bucket: key })}
          >
            {label}
          </button>
        ))}
      </div>

      {editing && (
        <form className="admin-panel mb-4 border border-success" onSubmit={saveEdit}>
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Edit Follow-up: {editing.client_name}</h5>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setEditing(null)}>
              <X size={14} />
            </button>
          </div>
          <div className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Date & Time *</label>
              <input
                type="datetime-local"
                className="form-control"
                required
                value={editForm.next_followup}
                onChange={(e) => setEditForm({ ...editForm, next_followup: e.target.value })}
              />
            </div>
            <div className="col-md-8">
              <label className="form-label small fw-semibold">Description *</label>
              <input
                className="form-control"
                required
                maxLength={2000}
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              />
            </div>
          </div>
          <button className="btn btn-primary btn-sm mt-3">Save Changes</button>
        </form>
      )}

      <section className="admin-table-card">
        <div className="table-responsive">
          <table className="table admin-table mb-0">
            <thead>
              <tr><th>Client</th><th>Project</th><th>Type</th><th>Scheduled For</th><th>Status</th><th>Details</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7"><div className="admin-empty">Loading follow-ups…</div></td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan="7"><div className="admin-empty">No follow-ups in this view.</div></td></tr>
              ) : items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link to={`/agent/clients/${item.inquiry_id}`}><strong>{item.client_name}</strong></Link>
                    <small>{item.client_phone || item.client_email || '—'}</small>
                  </td>
                  <td>{item.project_name || '—'}{item.plot_number ? ` · Plot ${item.plot_number}` : ''}</td>
                  <td>{ACTIVITY_TYPE_MAP[item.activity_type] || item.activity_type}</td>
                  <td className="text-nowrap">{formatDateTime(item.next_followup)}</td>
                  <td><StatusBadge status={item.followup_status} /></td>
                  <td><small>{item.description}</small></td>
                  <td>
                    <div className="d-flex gap-1">
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => startEdit(item)} title="Edit follow-up">
                        <Pencil size={14} />
                      </button>
                      {item.followup_status === 'pending' && (
                        <button type="button" className="btn btn-sm btn-outline-success" onClick={() => markComplete(item)} title="Mark completed">
                          <CheckCircle2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
