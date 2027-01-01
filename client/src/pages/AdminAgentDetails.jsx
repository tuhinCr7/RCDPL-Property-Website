import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, UserCheck, UserX } from 'lucide-react';
import api, { errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';
import { ACTIVITY_TYPE_MAP, formatDate, formatDateTime, leadStatusLabel } from '../utils/crm';
import { RatingDistributionChart, RatingTrendChart } from '../components/PerformanceCharts';

export default function AdminAgentDetails() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      // API call: GET /api/admin/agents/{id} -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
      const [res, performance] = await Promise.all([
        api.get(`/admin/agents/${id}`),
        api.get(`/admin/performance/agents/${id}`),
      ]);
      setData({ ...res.data, performance: performance.data });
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

  const { agent, projects, clients, activities, followups, status_history: history, performance } = data;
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

      <section className="admin-panel mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3"><div><p className="eyebrow">Verified customer reviews</p><h2 className="h4 mb-1">Performance report</h2><p className="text-muted mb-0">Bayesian rating uses a five-review prior; official rank starts at five reviews.</p></div>
          {performance.agent.eligible ? <span className="badge text-bg-success fs-6">Leaderboard #{performance.agent.leaderboard_position}</span> : <span className="badge text-bg-secondary">Not eligible · {performance.agent.review_count}/5 reviews</span>}
        </div>
        <div className="row g-3 mb-4">{[
          ['Average rating', performance.agent.average_rating ? `${Number(performance.agent.average_rating).toFixed(2)} / 5` : 'No reviews'],
          ['Verified reviews', performance.agent.review_count],
          ['Assigned inquiries', performance.agent.assigned_inquiries],
          ['Contacted inquiries', `${performance.agent.contacted_inquiries} (${performance.agent.contact_rate}%)`],
          ['Successful conversions', `${performance.agent.converted_inquiries} (${performance.agent.conversion_rate}% of contacted)`],
        ].map(([label, value]) => <div className="col-6 col-xl" key={label}><article className="admin-stat h-100"><span>{label}</span><strong>{value}</strong></article></div>)}</div>
        <div className="row g-4">
          <div className="col-md-4"><h3 className="h6">Rating distribution</h3><RatingDistributionChart data={performance.rating_distribution} /></div>
          <div className="col-md-8"><h3 className="h6">Monthly performance history</h3><RatingTrendChart data={performance.monthly_history} valueKey="average_rating" label="Average rating" /></div>
        </div>
        <div className="table-responsive mt-3"><table className="table table-sm mb-0"><thead><tr><th>Month</th><th>Assigned</th><th>Contacted</th><th>Converted</th><th>Reviews</th><th>Average rating</th></tr></thead><tbody>
          {performance.monthly_history.map((month) => <tr key={month.month}><td>{month.month}</td><td>{month.assigned_inquiries}</td><td>{month.contacted_inquiries}</td><td>{month.converted_inquiries}</td><td>{month.review_count}</td><td>{month.review_count ? Number(month.average_rating).toFixed(2) : '—'}</td></tr>)}
        </tbody></table></div>
        <div className="border-top mt-4 pt-3"><h3 className="h6">Customer feedback</h3>
          {performance.reviews.length ? performance.reviews.map((review) => { const stars = Math.round(Number(review.rating)); return <article key={review.id} className="border-bottom py-2"><div className="d-flex flex-wrap justify-content-between gap-2"><strong>{review.customer_name} · <span className="text-warning">{'★'.repeat(stars)}{'☆'.repeat(5 - stars)}</span></strong><small className="text-muted">{formatDateTime(review.created_at)}{review.project_name ? ` · ${review.project_name}` : ''}{review.plot_number ? ` · Plot ${review.plot_number}` : ''}</small></div><div className="small text-muted mt-1">Professionalism {review.professionalism}/5 · Responsiveness {review.responsiveness}/5 · Communication {review.communication_quality}/5 · Resolution {review.problem_resolution}/5{review.recommend === null ? '' : ` · Recommended: ${review.recommend ? 'Yes' : 'No'}`}</div>{review.review && <p className="small mb-0 mt-1" style={{ whiteSpace: 'pre-wrap' }}>{review.review}</p>}</article>; }) : <p className="text-muted small mb-0">No verified reviews yet.</p>}
        </div>
        <div className="border-top mt-3 pt-3"><h3 className="h6">Assigned inquiries</h3><div className="table-responsive"><table className="table table-sm align-middle mb-0"><thead><tr><th>Customer</th><th>Property</th><th>Status</th><th>Contacted</th><th>Converted</th></tr></thead><tbody>
          {performance.inquiries.length ? performance.inquiries.map((inquiry) => <tr key={inquiry.id}><td>{inquiry.customer_name}</td><td>{inquiry.project_name || '—'}{inquiry.plot_number ? ` · Plot ${inquiry.plot_number}` : ''}</td><td>{inquiry.status}</td><td>{inquiry.was_contacted ? 'Yes' : 'No'}</td><td>{inquiry.status === 'booked' ? 'Yes' : 'No'}</td></tr>) : <tr><td colSpan="5" className="text-muted">No inquiries assigned.</td></tr>}
        </tbody></table></div></div>
      </section>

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
