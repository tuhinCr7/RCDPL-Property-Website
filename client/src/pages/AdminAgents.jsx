import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/crm';

const PAGE_SIZE = 10;

export default function AdminAgents() {
  const [agents, setAgents] = useState([]);
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (query.trim()) params.q = query.trim();
      if (activeFilter) params.active = activeFilter;
      // API call: GET /api/admin/agents -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
      const { data } = await api.get('/admin/agents', { params });
      setAgents(data);
      setError('');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [query, activeFilter]);

  useEffect(() => {
    const timer = setTimeout(load, 150);
    return () => clearTimeout(timer);
  }, [load]);

  const toggleActive = async (agent) => {
    const nextActive = !agent.is_active;
    const prompt = nextActive
      ? `Reactivate ${agent.username}? They will regain access to the Agent Dashboard.`
      : `Deactivate ${agent.username}? They will immediately lose access to the Agent Dashboard.`;
    if (!window.confirm(prompt)) return;
    try {
      // API call: PATCH /api/admin/agents/{agent.id} -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
      await api.patch(`/admin/agents/${agent.id}`, { is_active: nextActive });
      setNotice(`${agent.username} is now ${nextActive ? 'active' : 'inactive'}.`);
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const pages = Math.max(1, Math.ceil(agents.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const rows = agents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Agent Management</p>
          <h1>Registered Agents</h1>
          <p>Create, monitor, edit, and control access for RCPDL sales agents.</p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <Link className="btn btn-outline-primary" to="/admin/assignments">
            Project Assignments
          </Link>
          <Link className="btn btn-primary" to="/admin/agents/new">
            <Plus size={17} /> Create Agent
          </Link>
        </div>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <section className="admin-table-card">
        <div className="admin-table-tools">
          <label className="table-search">
            <Search size={17} />
            <input
              aria-label="Search agents"
              placeholder="Search agent name, email, or phone"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Filter agents by status"
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        <div className="table-responsive">
          <table className="table admin-table mb-0">
            <thead>
              <tr>
                <th>Agent</th>
                <th>Contact</th>
                <th>Assigned projects</th>
                <th>Clients</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7"><div className="admin-empty">Loading agents…</div></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <div className="admin-empty">
                      No agents found. <Link to="/admin/agents/new">Create your first agent.</Link>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((agent) => (
                  <tr key={agent.id}>
                    <td>
                      <strong>{agent.username}</strong>
                      <small>ID #{agent.id}</small>
                    </td>
                    <td>
                      <strong>{agent.email}</strong>
                      <small>{agent.phone || 'No phone'}</small>
                    </td>
                    <td>
                      {agent.assigned_project_names?.length ? (
                        <div>
                          <strong>{agent.assigned_projects_count} project{agent.assigned_projects_count === 1 ? '' : 's'}</strong>
                          <small>{agent.assigned_project_names.slice(0, 2).join(', ')}{agent.assigned_project_names.length > 2 ? '…' : ''}</small>
                        </div>
                      ) : (
                        <small className="text-muted">None assigned</small>
                      )}
                    </td>
                    <td>
                      <strong>{agent.total_clients}</strong>
                      <small>{agent.booked_clients} booked · {agent.pending_followups} follow-ups</small>
                    </td>
                    <td>
                      <StatusBadge status={agent.is_active ? 'active' : 'inactive'} />
                    </td>
                    <td>{formatDate(agent.created_at)}</td>
                    <td>
                      <div className="row-actions">
                        <Link aria-label={`View ${agent.username}`} title="View details" to={`/admin/agents/${agent.id}`}>
                          <Eye size={16} />
                        </Link>
                        <Link aria-label={`Edit ${agent.username}`} title="Edit agent" to={`/admin/agents/${agent.id}/edit`}>
                          <Pencil size={16} />
                        </Link>
                        <button
                          type="button"
                          aria-label={agent.is_active ? `Deactivate ${agent.username}` : `Activate ${agent.username}`}
                          title={agent.is_active ? 'Deactivate' : 'Activate'}
                          onClick={() => toggleActive(agent)}
                        >
                          {agent.is_active ? <UserX size={16} /> : <UserCheck size={16} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-pagination">
          <span>
            Showing {rows.length ? (safePage - 1) * PAGE_SIZE + 1 : 0}–
            {Math.min(safePage * PAGE_SIZE, agents.length)} of {agents.length}
          </span>
          <div>
            <button disabled={safePage === 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page">
              <ChevronLeft size={17} />
            </button>
            <span>Page {safePage} of {pages}</span>
            <button disabled={safePage === pages} onClick={() => setPage(safePage + 1)} aria-label="Next page">
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
