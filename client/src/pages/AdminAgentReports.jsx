import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { LEAD_STATUSES } from '../utils/crm';

export default function AdminAgentReports() {
  const [report, setReport] = useState({ agents: [], totals: {} });
  const [agentsList, setAgentsList] = useState([]);
  const [projects, setProjects] = useState([]);
  const [filters, setFilters] = useState({
    agentId: '',
    projectId: '',
    status: '',
    from: '',
    to: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      // API call: GET /api/admin/agents -> server/routes/agents.js; load agents for report filters.
      api.get('/admin/agents'),
      // API call: GET /api/projects -> server/routes/projects.js; load projects for report filters.
      api.get('/projects'),
    ])
      .then(([aRes, pRes]) => {
        setAgentsList(aRes.data);
        setProjects(pRes.data);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v;
      });
      // API call: GET /api/admin/reports/agents -> server/routes/agents.js; manage project assignments or agent reports.
      const { data } = await api.get('/admin/reports/agents', { params });
      setReport(data);
      setError('');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const t = report.totals || {};

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Monitoring & Analytics</p>
          <h1>Agent Performance Reports</h1>
          <p>Real-time PostgreSQL metrics across assigned clients, bookings, and follow-up execution.</p>
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <form className="admin-panel mb-4" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <div className="row g-3 align-items-end">
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Agent</label>
            <select className="form-select form-select-sm" value={filters.agentId} onChange={set('agentId')}>
              <option value="">All agents</option>
              {agentsList.map((a) => (
                <option key={a.id} value={a.id}>{a.username}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Project</label>
            <select className="form-select form-select-sm" value={filters.projectId} onChange={set('projectId')}>
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Status</label>
            <select className="form-select form-select-sm" value={filters.status} onChange={set('status')}>
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">From</label>
            <input type="date" className="form-control form-control-sm" value={filters.from} onChange={set('from')} />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">To</label>
            <input type="date" className="form-control form-control-sm" value={filters.to} onChange={set('to')} />
          </div>
        </div>
        <div className="mt-3 d-flex gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => setFilters({ agentId: '', projectId: '', status: '', from: '', to: '' })}
          >
            Clear Filters
          </button>
        </div>
      </form>

      <div className="row g-3 mb-4">
        {[
          ['Total Assigned Clients', t.total_clients || 0],
          ['Interested', t.interested_count || 0],
          ['Site Visits Scheduled', t.site_visits_count || 0],
          ['Successful Bookings', t.booked_count || 0],
          ['Pending Follow-ups', t.pending_followups || 0],
          ['Completed Follow-ups', t.completed_followups || 0],
        ].map(([label, val]) => (
          <div className="col-6 col-md-4 col-lg-2" key={label}>
            <article className="admin-stat h-100">
              <span>{label}</span>
              <strong>{val}</strong>
            </article>
          </div>
        ))}
      </div>

      <section className="admin-table-card">
        <div className="table-responsive">
          <table className="table admin-table mb-0">
            <thead>
              <tr>
                <th>Agent</th>
                <th>Status</th>
                <th>Total</th>
                <th>New / Assigned</th>
                <th>Contacted</th>
                <th>Interested</th>
                <th>Site Visits</th>
                <th>Negotiation</th>
                <th>Booked</th>
                <th>Closed</th>
                <th>Pending FU</th>
                <th>Completed FU</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="12"><div className="admin-empty">Loading report…</div></td></tr>
              ) : report.agents.length === 0 ? (
                <tr><td colSpan="12"><div className="admin-empty">No agents match these filters.</div></td></tr>
              ) : report.agents.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link to={`/admin/agents/${a.id}`}><strong>{a.username}</strong></Link>
                    <small>{a.assigned_projects} active project{a.assigned_projects === 1 ? '' : 's'}</small>
                  </td>
                  <td><StatusBadge status={a.is_active ? 'active' : 'inactive'} /></td>
                  <td><strong>{a.total_clients}</strong></td>
                  <td>{a.new_count + a.assigned_count}</td>
                  <td>{a.contacted_count}</td>
                  <td>{a.interested_count}</td>
                  <td>{a.site_visits_count}</td>
                  <td>{a.negotiation_count}</td>
                  <td><strong className="text-success">{a.booked_count}</strong></td>
                  <td>{a.closed_count}</td>
                  <td>
                    {a.pending_followups}
                    {a.overdue_followups > 0 && (
                      <small className="text-danger">{a.overdue_followups} overdue</small>
                    )}
                  </td>
                  <td>{a.completed_followups}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
