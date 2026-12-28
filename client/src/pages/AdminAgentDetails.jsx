import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, UserCheck, UserX } from 'lucide-react';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { ACTIVITY_TYPE_MAP, formatDate, formatDateTime, leadStatusLabel } from '../utils/crm';

export default function AdminAgentDetails() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      // API call: GET /api/admin/agents/{id} -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
      const res = await api.get(`/admin/agents/${id}`);
      setData(res.data);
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

  const toggleActive = async () => {
    const agent = data.agent;
    const nextActive = !agent.is_active;
    if (!window.confirm(`${nextActive ? 'Activate' : 'Deactivate'} ${agent.username}?`)) return;
    try {
      // API call: PATCH /api/admin/agents/{agent.id} -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
      await api.patch(`/admin/agents/${agent.id}`, { is_active: nextActive });
      setNotice(`Agent status updated to ${nextActive ? 'active' : 'inactive'}.`);
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  if (loading) return <div className="admin-panel">Loading agent profile…</div>;
  if (error && !data) return <div className="alert alert-danger">{error}</div>;
  if (!data) return null;

  const { agent, projects, clients, activities, followups, status_history: history } = data;
  const activeProjects = projects.filter((p) => p.status === 'active');
  const pendingFollowups = followups.filter((f) => f.followup_status === 'pending');

  return (
    <>
      <header className="admin-page-header">
        <div>
          <Link to="/admin/agents" className="text-link d-inline-flex align-items-center gap-1 mb-2">
            <ArrowLeft size={15} /> Back to Agent List
          </Link>
          <p className="eyebrow">Agent Profile</p>
          <div className="d-flex align-items-center gap-3 flex-wrap">
            <h1 className="mb-0">{agent.username}</h1>
            <StatusBadge status={agent.is_active ? 'active' : 'inactive'} />
          </div>
          <p className="mt-2">
            {agent.email} · {agent.phone || 'No phone provided'} · Joined {formatDate(agent.created_at)}
          </p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <button className="btn btn-outline-primary d-inline-flex align-items-center gap-2" onClick={toggleActive}>
            {agent.is_active ? <UserX size={16} /> : <UserCheck size={16} />}
            {agent.is_active ? 'Deactivate' : 'Activate'}
          </button>
          <Link className="btn btn-primary d-inline-flex align-items-center gap-2" to={`/admin/agents/${agent.id}/edit`}>
            <Pencil size={16} /> Edit Agent
          </Link>
        </div>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3 mb-4">
        {[
          ['Active Projects', activeProjects.length],
          ['Assigned Clients', clients.length],
          ['Pending Follow-ups', pendingFollowups.length],
          ['Activities Logged', activities.length],
        ].map(([label, val]) => (
          <div className="col-6 col-lg-3" key={label}>
            <article className="admin-stat h-100">
              <span>{label}</span>
              <strong>{val}</strong>
            </article>
          </div>
        ))}
      </div>

      <div className="row g-4 mb-4">
        <div className="col-lg-6">
          <section className="admin-table-card h-100">
            <div className="p-3 border-bottom d-flex justify-content-between align-items-center">
              <h5 className="mb-0">Project Assignments</h5>
              <Link className="text-link" to="/admin/assignments">Manage →</Link>
            </div>
            <div className="table-responsive">
              <table className="table admin-table mb-0">
                <thead><tr><th>Project</th><th>Clients</th><th>Status</th><th>Assigned</th></tr></thead>
                <tbody>
                  {projects.length === 0 ? (
                    <tr><td colSpan="4"><div className="admin-empty">No projects assigned yet.</div></td></tr>
                  ) : projects.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong><small>{p.location}</small></td>
                      <td>{p.agent_clients_count}</td>
                      <td><StatusBadge status={p.status} /></td>
                      <td>{formatDate(p.assigned_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="col-lg-6">
          <section className="admin-table-card h-100">
            <div className="p-3 border-bottom">
              <h5 className="mb-0">Assigned Clients</h5>
            </div>
            <div className="table-responsive">
              <table className="table admin-table mb-0">
                <thead><tr><th>Client</th><th>Project</th><th>Status</th><th>Follow-up</th></tr></thead>
                <tbody>
                  {clients.length === 0 ? (
                    <tr><td colSpan="4"><div className="admin-empty">No clients assigned yet.</div></td></tr>
                  ) : clients.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.name}</strong><small>{c.phone || c.email}</small></td>
                      <td>{c.project_name || '—'}{c.plot_number ? ` · Plot ${c.plot_number}` : ''}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>{formatDateTime(c.next_followup)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <section className="admin-table-card h-100">
            <div className="p-3 border-bottom">
              <h5 className="mb-0">Follow-up Schedule</h5>
            </div>
            <div className="table-responsive">
              <table className="table admin-table mb-0">
                <thead><tr><th>Client</th><th>Follow-up</th><th>Status</th><th>Note</th></tr></thead>
                <tbody>
                  {followups.length === 0 ? (
                    <tr><td colSpan="4"><div className="admin-empty">No follow-ups scheduled yet.</div></td></tr>
                  ) : followups.map((f) => (
                    <tr key={f.id}>
                      <td><strong>{f.client_name}</strong><small>{f.project_name || '—'}</small></td>
                      <td className="text-nowrap">{formatDateTime(f.next_followup)}</td>
                      <td><StatusBadge status={f.followup_status} /></td>
                      <td><small>{f.description}</small></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="col-lg-6">
          <section className="admin-table-card h-100">
            <div className="p-3 border-bottom">
              <h5 className="mb-0">Activity & Status History</h5>
            </div>
            <div className="p-3" style={{ maxHeight: 420, overflowY: 'auto' }}>
              {activities.length === 0 && history.length === 0 ? (
                <div className="admin-empty">No activities recorded yet.</div>
              ) : (
                <>
                  {activities.map((a) => (
                    <div key={`a-${a.id}`} className="border-bottom pb-2 mb-2">
                      <div className="d-flex justify-content-between gap-2">
                        <strong className="small">{ACTIVITY_TYPE_MAP[a.activity_type] || a.activity_type} · {a.client_name}</strong>
                        <small className="text-muted text-nowrap">{formatDateTime(a.created_at)}</small>
                      </div>
                      <div className="small text-muted">{a.description}</div>
                    </div>
                  ))}
                  {history.slice(0, 15).map((h) => (
                    <div key={`h-${h.id}`} className="border-bottom pb-2 mb-2">
                      <div className="d-flex justify-content-between gap-2">
                        <strong className="small">
                          Status: {h.client_name} ({h.previous_status ? leadStatusLabel(h.previous_status) : 'Created'} → {leadStatusLabel(h.new_status)})
                        </strong>
                        <small className="text-muted text-nowrap">{formatDateTime(h.created_at)}</small>
                      </div>
                      {h.note && <div className="small text-muted">{h.note}</div>}
                    </div>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
