import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { ACTIVITY_TYPE_MAP, formatDateTime } from '../utils/crm';
import { RatingDistributionChart, RatingTrendChart } from '../components/PerformanceCharts';

export default function AgentDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [performance, setPerformance] = useState(null);
  const [performanceError, setPerformanceError] = useState('');

  useEffect(() => {
    api
      .get('/agent/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  }, []);

  useEffect(() => {
    api.get('/agent/performance')
      .then(({ data: result }) => setPerformance(result))
      .catch((err) => setPerformanceError(errMsg(err)));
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

      <section className="admin-panel mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3"><div><p className="eyebrow">Customer feedback</p><h2 className="h4 mb-1">My performance</h2><p className="text-muted mb-0">Your customer reviews and inquiry progress.</p></div>
          {performance?.performance?.eligible ? <span className="badge text-bg-success fs-6">Leaderboard #{performance.performance.leaderboard_position}</span> : performance && <span className="badge text-bg-secondary">Not ranked · {performance.performance.review_count}/5 verified reviews</span>}
        </div>
        {performanceError ? <div className="alert alert-warning mb-0">{performanceError}</div> : !performance ? <div className="text-muted">Loading your performance…</div> : <>
          <div className="row g-3 mb-4">
            {[
              ['Average rating', performance.performance.average_rating ? `${Number(performance.performance.average_rating).toFixed(2)} / 5` : 'No reviews yet'],
              ['Verified reviews', performance.performance.review_count],
              ['Assigned inquiries', performance.performance.assigned_inquiries],
              ['Contacted / converted', `${performance.performance.contacted_inquiries} / ${performance.performance.converted_inquiries}`],
            ].map(([label, value]) => <div className="col-6 col-xl-3" key={label}><article className="admin-stat h-100"><span>{label}</span><strong>{value}</strong></article></div>)}
          </div>
          <div className="row g-4">
            <div className="col-md-5"><h3 className="h6">Rating breakdown</h3><RatingDistributionChart data={performance.rating_distribution} /></div>
            <div className="col-md-7"><h3 className="h6">Monthly rating trend</h3><RatingTrendChart data={performance.monthly_trends} /></div>
          </div>
          <div className="border-top mt-4 pt-3"><h3 className="h6">Recent customer reviews</h3>
            {performance.reviews.length ? performance.reviews.slice(0, 5).map((review) => { const stars = Math.round(Number(review.rating)); return <article key={review.id} className="border-bottom py-2 small"><strong className="text-warning">{'★'.repeat(stars)}{'☆'.repeat(5 - stars)}</strong><span className="text-muted ms-2">{formatDateTime(review.created_at)}{review.project_name ? ` · ${review.project_name}` : ''}</span><div className="text-muted mt-1">Professionalism {review.professionalism}/5 · Responsiveness {review.responsiveness}/5 · Communication {review.communication_quality}/5 · Resolution {review.problem_resolution}/5</div>{review.review && <p className="mb-0 mt-1" style={{ whiteSpace: 'pre-wrap' }}>{review.review}</p>}</article>; }) : <p className="text-muted small mb-0">No customer reviews yet.</p>}
          </div>
        </>}
      </section>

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
