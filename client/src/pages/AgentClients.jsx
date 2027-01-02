import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { LEAD_STATUSES, formatDate, formatDateTime } from '../utils/crm';

export default function AgentClients() {
  const [params] = useSearchParams();
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(params.get('status') || '');
  const [projectId, setProjectId] = useState('');
  const [sort, setSort] = useState('latest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // API call: GET /api/agent/projects -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
    api.get('/agent/projects').then((r) => setProjects(r.data)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = { sort };
      if (query.trim()) q.q = query.trim();
      if (status) q.status = status;
      if (projectId) q.projectId = projectId;
      // API call: GET /api/agent/clients -> server/routes/agentPortal.js; read or update the signed-in agent CRM records.
      const { data } = await api.get('/agent/clients', { params: q });
      setClients(data);
      setError('');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [query, status, projectId, sort]);

  useEffect(() => {
    const timer = setTimeout(load, 150);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Client Management</p>
          <h1>My Clients</h1>
          <p>Only inquiries individually assigned to you appear here.</p>
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="admin-table-card">
        <div className="admin-table-tools flex-wrap">
          <label className="table-search">
            <Search size={17} />
            <input
              aria-label="Search clients"
              placeholder="Search client name, phone, email, or project"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <select aria-label="Filter by project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">All assigned projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select aria-label="Sort clients" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="latest">Newest inquiry</option>
            <option value="updated">Recently updated</option>
            <option value="followup_asc">Next follow-up</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="status">Status</option>
          </select>
        </div>

        <div className="table-responsive">
          <table className="table admin-table mb-0">
            <thead>
              <tr>
                <th>Client</th>
                <th>Project / Plot</th>
                <th>Inquiry Date</th>
                <th>Status</th>
                <th>Last Contact</th>
                <th>Next Follow-up</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7"><div className="admin-empty">Loading clients…</div></td></tr>
              ) : clients.length === 0 ? (
                <tr><td colSpan="7"><div className="admin-empty">No assigned clients match these filters.</div></td></tr>
              ) : clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/agent/clients/${c.id}`}><strong>{c.name}</strong></Link>
                    <small>{c.phone || '—'} · {c.email || '—'}</small>
                    {c.chatbot_generated && <small className="text-success fw-semibold">AI assistant inquiry</small>}
                  </td>
                  <td>
                    <strong>{c.project_name || '—'}</strong>
                    <small>{c.plot_number ? `Plot ${c.plot_number}` : 'Whole project'}</small>
                  </td>
                  <td>{formatDate(c.created_at)}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>{c.last_contact_at ? formatDateTime(c.last_contact_at) : '—'}</td>
                  <td>{c.next_followup ? formatDateTime(c.next_followup) : '—'}</td>
                  <td>
                    <Link className="btn btn-sm btn-outline-primary" to={`/agent/clients/${c.id}`}>
                      Open
                    </Link>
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
