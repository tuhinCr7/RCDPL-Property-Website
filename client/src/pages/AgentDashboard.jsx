import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { ACTIVITY_TYPE_MAP, formatDateTime } from '../utils/crm';

export default function AgentDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/agent/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  }, []);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data) return <div className="admin-panel">Loading dashboard…</div>;

  const s = data.stats || {};

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Agent Workspace</p>
          <h1>Dashboard</h1>
          <p>Track your assigned projects, clients, follow-ups, and bookings in real time.</p>
        </div>
        <Link to="/agent/clients" className="btn btn-primary">View My Clients</Link>
      </header>

      <div className="row g-3 mb-4">
        {[
          ['Assigned Projects', s.assigned_projects || 0, '/agent/projects', 'View projects'],
          ['Assigned Clients', s.total_clients || 0, '/agent/clients', 'View clients'],
          ['New Inquiries', s.new_inquiries || 0, '/agent/clients?status=assigned', 'Review new'],
          ['Contacted Clients', s.contacted_clients || 0, '/agent/clients?status=contacted', 'View contacted'],
          ['Follow-ups Due', s.followups_due || 0, '/agent/followups?bucket=today', `${s.overdue_followups || 0} overdue`],
          ['Successful Bookings', s.successful_bookings || 0, '/agent/clients?status=booked', 'View bookings'],
        ].map(([label, val, to, action]) => (
          <div className="col-6 col-lg-4 col-xl-2" key={label}>
            <article className="admin-stat h-100">
              <span>{label}</span>
              <strong>{val}</strong>
              <Link to={to}>{action} →</Link>
            </article>
          </div>
        ))}
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <section className="admin-table-card h-100">
            <div className="p-3 border-bottom d-flex justify-content-between align-items-center">
              <h5 className="mb-0">Upcoming Follow-ups</h5>
              <Link to="/agent/followups" className="text-link">All →</Link>
            </div>
            <div className="table-responsive">
              <table className="table admin-table mb-0">
                <thead><tr><th>Client</th><th>Scheduled</th><th>Note</th></tr></thead>
                <tbody>
                  {data.upcoming_followups.length === 0 ? (
                    <tr><td colSpan="3"><div className="admin-empty">No pending follow-ups.</div></td></tr>
                  ) : data.upcoming_followups.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <Link to={`/agent/clients/${f.inquiry_id}`}><strong>{f.client_name}</strong></Link>
                        <small>{f.project_name || '—'}</small>
                      </td>
                      <td className="text-nowrap">{formatDateTime(f.next_followup)}</td>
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
            <div className="p-3 border-bottom d-flex justify-content-between align-items-center">
              <h5 className="mb-0">Recent Activity</h5>
              <Link to="/agent/activities" className="text-link">History →</Link>
            </div>
            <div className="p-3">
              {data.recent_activities.length === 0 ? (
                <div className="admin-empty">No activities recorded yet.</div>
              ) : data.recent_activities.map((a) => (
                <div key={a.id} className="border-bottom pb-2 mb-2">
                  <div className="d-flex justify-content-between gap-2">
                    <Link to={`/agent/clients/${a.inquiry_id}`} className="text-decoration-none">
                      <strong className="small">{ACTIVITY_TYPE_MAP[a.activity_type] || a.activity_type} · {a.client_name}</strong>
                    </Link>
                    <small className="text-muted text-nowrap">{formatDateTime(a.created_at)}</small>
                  </div>
                  <div className="small text-muted">{a.description}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
