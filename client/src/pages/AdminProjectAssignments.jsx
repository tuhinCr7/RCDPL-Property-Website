import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, RefreshCw, UserPlus } from 'lucide-react';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/crm';

export default function AdminProjectAssignments() {
  const [projects, setProjects] = useState([]);
  const [activeAgents, setActiveAgents] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectDetail, setProjectDetail] = useState(null);
  const [selectedAgentIds, setSelectedAgentIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [assignRes, agentsRes] = await Promise.all([
        // API call: GET /api/admin/assignments -> server/routes/agents.js; manage project assignments or agent reports.
        api.get('/admin/assignments'),
        // API call: GET /api/admin/agents -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
        api.get('/admin/agents', { params: { active: 'true' } }),
      ]);
      setProjects(assignRes.data);
      setActiveAgents(agentsRes.data);
      setSelectedProjectId((current) => {
        if (current && assignRes.data.some((p) => String(p.id) === String(current))) return current;
        return assignRes.data[0] ? String(assignRes.data[0].id) : '';
      });
      setError('');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadProjectDetail = useCallback(async (projectId) => {
    if (!projectId) {
      setProjectDetail(null);
      return;
    }
    try {
      // API call: GET /api/admin/assignments/project/{projectId} -> server/routes/agents.js; manage project assignments or agent reports.
      const { data } = await api.get(`/admin/assignments/project/${projectId}`);
      setProjectDetail(data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadProjectDetail(selectedProjectId);
    setSelectedAgentIds([]);
  }, [selectedProjectId, loadProjectDetail]);

  const activeAssignedSet = useMemo(() => {
    const list = projectDetail?.assignments || [];
    return new Set(list.filter((a) => a.status === 'active').map((a) => a.agent_id));
  }, [projectDetail]);

  const toggleAgent = (agentId) => {
    setSelectedAgentIds((prev) =>
      prev.includes(agentId) ? prev.filter((id) => id !== agentId) : [...prev, agentId],
    );
  };

  const assignSelected = async () => {
    if (!selectedProjectId || !selectedAgentIds.length) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      // API call: POST /api/admin/assignments -> server/routes/agents.js; manage project assignments or agent reports.
      const { data } = await api.post('/admin/assignments', {
        project_id: Number(selectedProjectId),
        agent_ids: selectedAgentIds,
      });
      setNotice(data.message);
      setSelectedAgentIds([]);
      await Promise.all([loadAll(), loadProjectDetail(selectedProjectId)]);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const deactivate = async (assignment) => {
    if (!window.confirm(`Remove ${assignment.agent_name} from active assignment on this project? History will be kept.`)) return;
    try {
      // API call: PATCH /api/admin/assignments/{assignment.id}/deactivate -> server/routes/agents.js; manage project assignments or agent reports.
      await api.patch(`/admin/assignments/${assignment.id}/deactivate`);
      setNotice(`${assignment.agent_name} assignment deactivated.`);
      await Promise.all([loadAll(), loadProjectDetail(selectedProjectId)]);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const activate = async (assignment) => {
    try {
      // API call: PATCH /api/admin/assignments/{assignment.id}/activate -> server/routes/agents.js; manage project assignments or agent reports.
      await api.patch(`/admin/assignments/${assignment.id}/activate`);
      setNotice(`${assignment.agent_name} assignment reactivated.`);
      await Promise.all([loadAll(), loadProjectDetail(selectedProjectId)]);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Agent Management</p>
          <h1>Project Assignments</h1>
          <p>Assign one or multiple active agents to each development and track related inquiries.</p>
        </div>
        <Link className="btn btn-outline-primary" to="/admin/agents/new">
          <UserPlus size={16} /> Create Agent
        </Link>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {loading && !projects.length ? (
        <div className="admin-panel">Loading projects and agents…</div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-4">
            <section className="admin-panel h-100">
              <h5 className="mb-3 d-flex align-items-center gap-2">
                <FolderKanban size={18} /> Select Project
              </h5>
              <div className="d-grid gap-2">
                {projects.map((p) => {
                  const selected = String(p.id) === String(selectedProjectId);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => setSelectedProjectId(String(p.id))}
                      className={`text-start p-3 border ${selected ? 'border-success bg-light' : 'bg-white'}`}
                    >
                      <div className="d-flex justify-content-between align-items-start gap-2">
                        <strong className="small">{p.name}</strong>
                        <span className="badge bg-secondary">{p.active_agents_count}</span>
                      </div>
                      <small className="text-muted d-block">{p.location}</small>
                      <small className="text-muted">
                        {p.total_inquiries} inquiries ({p.unassigned_inquiries} unassigned)
                      </small>
                    </button>
                  );
                })}
                {!projects.length && <p className="text-muted mb-0">No projects found.</p>}
              </div>
            </section>
          </div>

          <div className="col-lg-8">
            {projectDetail ? (
              <div className="d-grid gap-4">
                <section className="admin-panel">
                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                    <div>
                      <p className="eyebrow mb-1">{projectDetail.project.location}</p>
                      <h3 className="mb-0">{projectDetail.project.name}</h3>
                    </div>
                    <Link to={`/admin/leads?project=${projectDetail.project.id}`} className="text-link">
                      Manage Inquiries →
                    </Link>
                  </div>

                  <p className="small text-muted mb-2">Select active agents to assign to this project:</p>
                  {activeAgents.length === 0 ? (
                    <div className="alert alert-info mb-0">
                      No active agents exist yet. <Link to="/admin/agents/new">Create an agent</Link> first.
                    </div>
                  ) : (
                    <>
                      <div className="row g-2 mb-3">
                        {activeAgents.map((agent) => {
                          const alreadyAssigned = activeAssignedSet.has(agent.id);
                          const checked = selectedAgentIds.includes(agent.id);
                          return (
                            <div className="col-md-6" key={agent.id}>
                              <label className={`d-flex align-items-start gap-2 p-2 border h-100 ${alreadyAssigned ? 'bg-light text-muted' : 'bg-white'}`}>
                                <input
                                  type="checkbox"
                                  className="form-check-input mt-1"
                                  disabled={alreadyAssigned}
                                  checked={alreadyAssigned || checked}
                                  onChange={() => toggleAgent(agent.id)}
                                />
                                <span>
                                  <strong className="small d-block">{agent.username}</strong>
                                  <small className="d-block">{agent.email}</small>
                                  <small>{alreadyAssigned ? 'Already assigned' : `${agent.total_clients} clients`}</small>
                                </span>
                              </label>
                            </div>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={submitting || !selectedAgentIds.length}
                        onClick={assignSelected}
                      >
                        {submitting ? 'Assigning…' : `Assign Selected (${selectedAgentIds.length})`}
                      </button>
                    </>
                  )}
                </section>

                <section className="admin-table-card">
                  <div className="p-3 border-bottom d-flex justify-content-between align-items-center">
                    <h5 className="mb-0">Assigned Agents & History</h5>
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => loadProjectDetail(selectedProjectId)}>
                      <RefreshCw size={14} /> Refresh
                    </button>
                  </div>
                  <div className="table-responsive">
                    <table className="table admin-table mb-0">
                      <thead>
                        <tr><th>Agent</th><th>Managed Clients</th><th>Assigned</th><th>Status</th><th>Action</th></tr>
                      </thead>
                      <tbody>
                        {projectDetail.assignments.length === 0 ? (
                          <tr><td colSpan="5"><div className="admin-empty">No agents have been assigned to this project yet.</div></td></tr>
                        ) : projectDetail.assignments.map((a) => (
                          <tr key={a.id}>
                            <td>
                              <Link to={`/admin/agents/${a.agent_id}`}><strong>{a.agent_name}</strong></Link>
                              <small>{a.agent_email}{!a.agent_is_active ? ' (Account inactive)' : ''}</small>
                            </td>
                            <td>{a.managed_clients}</td>
                            <td>
                              {formatDate(a.assigned_at)}
                              <small>By {a.assigned_by_name || 'Admin'}</small>
                            </td>
                            <td><StatusBadge status={a.status} /></td>
                            <td>
                              {a.status === 'active' ? (
                                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => deactivate(a)}>
                                  Deactivate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-success"
                                  disabled={!a.agent_is_active}
                                  onClick={() => activate(a)}
                                >
                                  Reactivate
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="admin-table-card">
                  <div className="p-3 border-bottom">
                    <h5 className="mb-0">Project Inquiries ({projectDetail.inquiries.length})</h5>
                  </div>
                  <div className="table-responsive">
                    <table className="table admin-table mb-0">
                      <thead>
                        <tr><th>Client</th><th>Plot</th><th>Assigned Agent</th><th>Status</th><th>Date</th></tr>
                      </thead>
                      <tbody>
                        {projectDetail.inquiries.length === 0 ? (
                          <tr><td colSpan="5"><div className="admin-empty">No inquiries for this project yet.</div></td></tr>
                        ) : projectDetail.inquiries.map((inq) => (
                          <tr key={inq.id}>
                            <td><strong>{inq.name}</strong><small>{inq.phone || inq.email}</small></td>
                            <td>{inq.plot_number ? `Plot ${inq.plot_number}` : 'Whole project'}</td>
                            <td>{inq.assigned_agent_name || <span className="text-muted">Unassigned</span>}</td>
                            <td><StatusBadge status={inq.status} /></td>
                            <td>{formatDate(inq.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : (
              <div className="admin-panel">Select a project to manage its agent assignments.</div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
