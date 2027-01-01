import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, Users, MessageSquare, PhoneCall, Trophy } from 'lucide-react';
import api, { errMsg } from '../api';
import { RatingDistributionChart, RatingTrendChart } from '../components/PerformanceCharts';

export default function AdminAgentPerformance() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(null);

  useEffect(() => {
    api.get('/admin/performance')
      .then(({ data: result }) => setData(result))
      .catch((err) => setError(errMsg(err)));
  }, []);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data) return <div className="admin-panel">Loading agent performance…</div>;

  const metrics = [
    ['Registered agents', data.total_agents, Users],
    ['Average rating', `${Number(data.average_rating || 0).toFixed(2)} / 5`, Star],
    ['Verified customer reviews', data.total_reviews, MessageSquare],
    ['Contacted inquiries', data.contacted_inquiries, PhoneCall],
  ];

  return <>
    <header className="admin-page-header"><div><p className="eyebrow">Agent management</p><h1>Agent Performance</h1><p>Verified customer reviews and inquiry outcomes, ranked by Bayesian average.</p></div></header>
    <div className="row g-3 mb-4">
      {metrics.map(([label, value, Icon]) => <div className="col-6 col-xl-3" key={label}><article className="admin-stat h-100"><span className="d-flex align-items-center gap-2"><Icon size={16} />{label}</span><strong>{value}</strong></article></div>)}
    </div>
    <div className="row g-4 mb-4">
      <div className="col-lg-5"><section className="admin-panel h-100"><p className="eyebrow">Customer feedback</p><h2 className="h5 mb-3">Rating distribution</h2><RatingDistributionChart data={data.rating_distribution} /></section></div>
      <div className="col-lg-7"><section className="admin-panel h-100"><p className="eyebrow">Last 12 months</p><h2 className="h5 mb-3">Monthly rating trend</h2><RatingTrendChart data={data.monthly_trends} onSelect={setSelectedMonth} />{selectedMonth && <div className="small mt-2"><strong>{selectedMonth.month}</strong>: {selectedMonth.review_count} reviews · {Number(selectedMonth.average_rating || 0).toFixed(2)} average</div>}</section></div>
    </div>
    <section className="admin-table-card">
      <div className="p-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2"><div><p className="eyebrow mb-1">Leaderboard</p><h2 className="h5 mb-0">Agent rankings</h2></div><span className="small text-muted">Official ranking requires at least 5 verified reviews. Score uses a 5-review Bayesian prior.</span></div>
      <div className="table-responsive"><table className="table admin-table mb-0"><thead><tr><th>Rank</th><th>Agent</th><th>Average</th><th>Reviews</th><th>Assigned</th><th>Contacted</th><th>Converted</th><th>Contact rate</th><th>Conversion rate</th></tr></thead>
        <tbody>{data.rankings.length ? data.rankings.map((agent) => <tr key={agent.id}>
          <td>{agent.eligible ? <strong className="d-inline-flex align-items-center gap-1"><Trophy size={14} />#{agent.leaderboard_position}</strong> : <span className="text-muted">Not eligible</span>}</td>
          <td><Link to={`/admin/agents/${agent.id}`}><strong>{agent.username}</strong></Link><small>{agent.email}{!agent.is_active ? ' · Inactive' : ''}</small></td>
          <td><strong>{agent.average_rating ? Number(agent.average_rating).toFixed(2) : '—'}</strong><small>Bayesian {Number(agent.bayesian_rating).toFixed(2)}</small></td>
          <td>{agent.review_count}{!agent.eligible && <small>{Math.max(0, 5 - agent.review_count)} more to qualify</small>}</td>
          <td>{agent.assigned_inquiries}</td><td>{agent.contacted_inquiries}</td><td>{agent.converted_inquiries}</td>
          <td>{agent.contact_rate}%</td><td>{agent.conversion_rate}%</td>
        </tr>) : <tr><td colSpan="9"><div className="admin-empty">No agents are registered yet.</div></td></tr>}</tbody>
      </table></div>
    </section>
  </>;
}
