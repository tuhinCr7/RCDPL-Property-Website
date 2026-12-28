import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { History, UserCheck, X } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import {
  ACTIVITY_TYPE_MAP,
  LEAD_STATUSES,
  formatDateTime,
  leadStatusLabel,
} from '../utils/crm';

const MANAGERS = ['content_admin', 'sys_admin', 'super_admin'];

export default function AdminLeads() {
  const { user } = useAuth();
  const isManager = !!user && MANAGERS.includes(user.role);
  const [params] = useSearchParams();

  const [leads, setLeads] = useState([]);
  const [projects, setProjects] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [assignedFilter, setAssignedFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState(params.get('project') || '');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const [assignLead, setAssignLead] = useState(null);
  const [eligibleAgents, setEligibleAgents] = useState([]);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assignLoading, setAssignLoading] = useState(false);

  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const [leadsRes, projectsRes] = await Promise.all([
        // API call: GET /api/leads -> server/routes/leads/staff.js; list inquiries for staff.
        api.get('/leads'),
        // API call: GET /api/projects -> server/routes/projects.js; fetch the public project list or a project detail record.
        api.get('/projects'),
      ]);
      setLeads(leadsRes.data);
      setProjects(projectsRes.data);
      setError('');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { all: leads.length, unassigned: 0, assigned: 0 };
    LEAD_STATUSES.forEach((s) => { c[s.value] = 0; });
    leads.forEach((l) => {
      c[l.status] = (c[l.status] || 0) + 1;
      if (l.assigned_agent_id) c.assigned += 1;
      else c.unassigned += 1;
    });
    return c;
  }, [leads]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (assignedFilter === 'unassigned' && l.assigned_agent_id) return false;
      if (assignedFilter === 'assigned' && !l.assigned_agent_id) return false;
      if (projectFilter && String(l.project_id || '') !== String(projectFilter)) return false;
      if (!q) return true;
      return [l.name, l.email, l.phone, l.project_name, l.assigned_agent_name, l.message]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [leads, statusFilter, assignedFilter, projectFilter, search]);

  const patch = async (lead, body) => {
    try {
      // API call: PATCH /api/leads/{lead.id} -> server/routes/leads/staff.js; update inquiry status or notes.
      await api.patch(`/leads/${lead.id}`, body);
      setNotice('Inquiry updated.');
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const remove = async (lead) => {
    if (!window.confirm(`Delete the inquiry from ${lead.name}?`)) return;
    try {
      // API call: DELETE /api/leads/{lead.id} -> server/routes/leads/admin.js; delete an inquiry (manager-only).
      await api.delete(`/leads/${lead.id}`);
      setNotice('Inquiry deleted.');
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const openAssign = async (lead) => {
    setAssignLead(lead);
    setSelectedAgentId(lead.assigned_agent_id ? String(lead.assigned_agent_id) : '');
    setAssignNote('');
    setEligibleAgents([]);
    setAssignLoading(true);
    setError('');
    try {
      // API call: GET /api/leads/{lead.id}/eligible-agents -> server/routes/leads/staff.js; list project-eligible agents.
      const { data } = await api.get(`/leads/${lead.id}/eligible-agents`);
      setEligibleAgents(data);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setAssignLoading(false);
    }
  };

  const submitAssign = async (event) => {
    event.preventDefault();
    if (!assignLead) return;
    setAssignLoading(true);
    setError('');
    try {
      // API call: POST /api/leads/{assignLead.id}/assign -> server/routes/leads/admin.js; assign or unassign the inquiry.
      await api.post(`/leads/${assignLead.id}/assign`, {
        agent_id: selectedAgentId ? Number(selectedAgentId) : null,
        notes: assignNote,
      });
      setNotice(
        selectedAgentId
          ? `Inquiry from ${assignLead.name} assigned successfully.`
          : `Inquiry from ${assignLead.name} marked unassigned.`,
      );
      setAssignLead(null);
      load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setAssignLoading(false);
    }
  };

  const openHistory = async (lead) => {
    setHistoryLoading(true);
    setHistoryData({ lead, status_history: [], assignments: [], activities: [] });
    try {
      // API call: GET /api/leads/{lead.id}/history -> server/routes/leads/staff.js; load inquiry history.
      const { data } = await api.get(`/leads/${lead.id}/history`);
      setHistoryData(data);
    } catch (e) {
      setError(errMsg(e));
      setHistoryData(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="admin-shell rc-leads-page">
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">CRM & Inquiries</p>
          <h1>Inquiries (Leads)</h1>
          <p>
            Review incoming inquiries, assign eligible project agents manually, and monitor every stage.
          </p>
        </div>
        {isManager && (
          <Link to="/admin/assignments" className="btn btn-outline-primary">
            Manage Project Agents
          </Link>
        )}
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="rc-leads-kpis">
        {[
          ['Total Inquiries', counts.all, 'neutral'],
          ['Unassigned', counts.unassigned, 'gold'],
          ['Assigned', counts.assigned, 'green'],
          ['New Inquiry', counts.new, 'green'],
          ['Site Visits', counts.site_visit_scheduled, 'neutral'],
          ['Booked', counts.booked, 'green'],
        ].map(([label, n, tone]) => (
          <article className={`rc-leads-kpi rc-leads-kpi-${tone}`} key={label}>
            <span>{label}</span>
            <strong>{n ?? 0}</strong>
          </article>
        ))}
      </div>

      <section className="admin-table-card rc-leads-toolbar-card">
        <div className="rc-leads-toolbar">
          <div className="rc-leads-tabs" role="tablist" aria-label="Assignment filter">
            {[
              ['all', `All (${counts.all})`],
              ['unassigned', `Unassigned (${counts.unassigned})`],
              ['assigned', `Assigned (${counts.assigned})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={assignedFilter === key}
                className={assignedFilter === key ? 'is-active' : ''}
                onClick={() => setAssignedFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rc-leads-filters">
            <select
              className="form-select form-select-sm"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label} ({counts[s.value] || 0})
                </option>
              ))}
            </select>

            <select
              className="form-select form-select-sm"
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <input
              className="form-control form-control-sm"
              aria-label="Search inquiries"
              placeholder="Search client, phone, email, agent…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </section>

      {assignLead && (
        <div className="rc-leads-drawer">
          <div className="rc-leads-drawer-head">
            <div>
              <p className="eyebrow mb-1">Manual Agent Assignment</p>
              <h5 className="mb-1">{assignLead.name}</h5>
              <small className="text-muted">
                Project: {assignLead.project_name || 'None (unassigned inquiries without a project cannot be assigned to an agent)'}
              </small>
            </div>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setAssignLead(null)}>
              <X size={15} />
            </button>
          </div>

          {!assignLead.project_id ? (
            <div className="alert alert-warning mb-0 mt-2">
              This inquiry is not linked to a project and must remain unassigned.
            </div>
          ) : (
            <form onSubmit={submitAssign} className="row g-3 mt-1 align-items-end">
              <div className="col-md-5">
                <label className="form-label small fw-semibold">Eligible Active Agent</label>
                <select
                  className="form-select"
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  disabled={assignLoading}
                >
                  <option value="">Unassigned</option>
                  {eligibleAgents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.username} ({a.email}) — {a.total_clients} clients
                    </option>
                  ))}
                </select>
                {!assignLoading && eligibleAgents.length === 0 && (
                  <small className="text-danger d-block mt-1">
                    No active agents are assigned to this project.{' '}
                    <Link to="/admin/assignments">Assign agents first.</Link>
                  </small>
                )}
              </div>
              <div className="col-md-5">
                <label className="form-label small fw-semibold">Assignment Note (optional)</label>
                <input
                  className="form-control"
                  value={assignNote}
                  maxLength={500}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="e.g. Call within 2 hours"
                />
              </div>
              <div className="col-md-2">
                <button className="btn btn-primary w-100" disabled={assignLoading}>
                  {assignLoading ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {historyData && (
        <div className="rc-leads-drawer">
          <div className="rc-leads-drawer-head mb-3">
            <div>
              <p className="eyebrow mb-1">Lead Details & Audit Trail</p>
              <h5 className="mb-1">{historyData.lead.name}</h5>
              <small className="text-muted">
                {historyData.lead.project_name || 'No project'} · Current status:{' '}
                <StatusBadge status={historyData.lead.status} />
              </small>
            </div>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setHistoryData(null)}>
              <X size={15} /> Close
            </button>
          </div>
          {historyLoading ? (
            <p className="mb-0">Loading history…</p>
          ) : (
            <div className="row g-3">
              <div className="col-md-4">
                <h6 className="rc-leads-col-title">Status History</h6>
                {historyData.status_history.length === 0 ? (
                  <small className="text-muted">No status changes yet.</small>
                ) : historyData.status_history.map((h) => (
                  <div key={h.id} className="rc-leads-timeline-item">
                    <strong>{h.previous_status ? leadStatusLabel(h.previous_status) : 'Created'} → {leadStatusLabel(h.new_status)}</strong>
                    <div className="text-muted">{h.updated_by_name || 'System'} · {formatDateTime(h.created_at)}</div>
                    {h.note && <div>{h.note}</div>}
                  </div>
                ))}
              </div>
              <div className="col-md-4">
                <h6 className="rc-leads-col-title">Assignment History</h6>
                {historyData.assignments.length === 0 ? (
                  <small className="text-muted">No assignment history yet.</small>
                ) : historyData.assignments.map((a) => (
                  <div key={a.id} className="rc-leads-timeline-item">
                    <strong>{a.previous_agent_name || 'Unassigned'} → {a.agent_name || 'Unassigned'}</strong>
                    <div className="text-muted">By {a.assigned_by_name || 'Admin'} · {formatDateTime(a.assigned_at)}</div>
                    {a.notes && <div>{a.notes}</div>}
                  </div>
                ))}
              </div>
              <div className="col-md-4">
                <h6 className="rc-leads-col-title">Agent Activities & Follow-ups</h6>
                {historyData.activities.length === 0 ? (
                  <small className="text-muted">No activities logged yet.</small>
                ) : historyData.activities.map((act) => (
                  <div key={act.id} className="rc-leads-timeline-item">
                    <strong>{ACTIVITY_TYPE_MAP[act.activity_type] || act.activity_type}</strong> ({act.agent_name || 'Agent'})
                    <div>{act.description}</div>
                    <div className="text-muted">{formatDateTime(act.created_at)}</div>
                    {act.next_followup && (
                      <div className="text-primary">
                        Follow-up: {formatDateTime(act.next_followup)} ({act.followup_status})
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="admin-panel">Loading inquiries…</div>
      ) : visible.length === 0 ? (
        <div className="admin-panel text-muted">No inquiries match your current filters.</div>
      ) : (
        <div className="admin-table-card">
          <div className="table-responsive">
            <table className="table admin-table align-middle mb-0 rc-leads-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Client & Message</th>
                  <th>Project / Plot</th>
                  <th>Assigned Agent</th>
                  <th>Status</th>
                  <th style={{ minWidth: 180 }}>Notes</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((l) => (
                  <tr key={l.id}>
                    <td className="small text-nowrap">
                      <strong>{formatDateTime(l.created_at)}</strong>
                      {l.next_followup && (
                        <small className="text-primary mt-1 d-block">
                          Follow-up: {formatDateTime(l.next_followup)}
                        </small>
                      )}
                    </td>
                    <td>
                      <strong className="rc-leads-client-name">{l.name}</strong>
                      {l.phone && <small><a href={`tel:${l.phone}`}>{l.phone}</a></small>}
                      {l.email && <small><a href={`mailto:${l.email}`}>{l.email}</a></small>}
                      {l.message && <p className="rc-leads-message">{l.message}</p>}
                    </td>
                    <td className="small">
                      {l.project_slug ? (
                        <Link to={`/projects/${l.project_slug}`}><strong>{l.project_name}</strong></Link>
                      ) : (
                        <span className="text-muted">General inquiry</span>
                      )}
                      {l.plot_number && <small className="d-block">Plot {l.plot_number}</small>}
                    </td>
                    <td className="small">
                      {l.assigned_agent_name ? (
                        <>
                          <strong>
                            <Link to={`/admin/agents/${l.assigned_agent_id}`}>{l.assigned_agent_name}</Link>
                          </strong>
                          {l.assigned_agent_active === false && (
                            <span className="badge bg-secondary ms-1">Inactive</span>
                          )}
                          <small className="d-block">{l.assigned_by_name ? `By ${l.assigned_by_name}` : ''}</small>
                        </>
                      ) : (
                        <span className="rc-leads-unassigned">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <select
                        className="form-select form-select-sm rc-leads-status-select"
                        aria-label={`Status for ${l.name}`}
                        value={l.status}
                        onChange={(e) => patch(l, { status: e.target.value })}
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        className="form-control form-control-sm"
                        defaultValue={l.notes || ''}
                        placeholder="Add a note…"
                        maxLength={2000}
                        onBlur={(e) => {
                          if (e.target.value !== (l.notes || '')) patch(l, { notes: e.target.value });
                        }}
                      />
                    </td>
                    <td>
                      <div className="d-flex gap-1 flex-nowrap">
                        {isManager && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                            onClick={() => openAssign(l)}
                            title={l.assigned_agent_id ? 'Reassign agent' : 'Assign agent'}
                          >
                            <UserCheck size={14} /> {l.assigned_agent_id ? 'Reassign' : 'Assign'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => openHistory(l)}
                          title="View full history"
                        >
                          <History size={14} />
                        </button>
                        {isManager && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => remove(l)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
