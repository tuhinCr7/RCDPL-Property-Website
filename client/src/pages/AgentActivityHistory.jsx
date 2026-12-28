import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { ACTIVITY_TYPES, ACTIVITY_TYPE_MAP, formatDateTime } from '../utils/crm';

export default function AgentActivityHistory() {
  const [items, setItems] = useState([]);
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // API call: GET /api/agent/activities -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      const { data } = await api.get('/agent/activities', { params: type ? { type } : {} });
      setItems(data);
      setError('');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Log</p>
          <h1>Activity History</h1>
          <p>All phone calls, meetings, emails, site visits, and notes you have recorded.</p>
        </div>
        <select
          className="form-select form-select-sm"
          style={{ maxWidth: 200 }}
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">All activity types</option>
          {ACTIVITY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="admin-table-card">
        <div className="table-responsive">
          <table className="table admin-table mb-0">
            <thead>
              <tr><th>Date</th><th>Type</th><th>Client</th><th>Project</th><th>Description</th><th>Follow-up</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6"><div className="admin-empty">Loading activities…</div></td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan="6"><div className="admin-empty">No activities recorded yet.</div></td></tr>
              ) : items.map((a) => (
                <tr key={a.id}>
                  <td className="text-nowrap">{formatDateTime(a.created_at)}</td>
                  <td><strong>{ACTIVITY_TYPE_MAP[a.activity_type] || a.activity_type}</strong></td>
                  <td><Link to={`/agent/clients/${a.inquiry_id}`}><strong>{a.client_name}</strong></Link></td>
                  <td>{a.project_name || '—'}{a.plot_number ? ` · Plot ${a.plot_number}` : ''}</td>
                  <td><small>{a.description}</small></td>
                  <td>
                    {a.next_followup ? (
                      <>
                        <div className="small text-nowrap">{formatDateTime(a.next_followup)}</div>
                        <StatusBadge status={a.followup_status} />
                      </>
                    ) : '—'}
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
