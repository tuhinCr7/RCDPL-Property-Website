import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, Search, ShieldCheck } from 'lucide-react';
import api from '../api';

const statusLabels = {
  new: 'Awaiting response', assigned: 'Awaiting response', contacted: 'In progress', interested: 'In progress',
  site_visit_scheduled: 'In progress', negotiation: 'In progress', booked: 'In progress', closed: 'Resolved',
};

function readableStatus(status) {
  return statusLabels[status] || String(status || 'In progress').replaceAll('_', ' ');
}

export default function MyInquiries() {
  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  useEffect(() => {
    api.get('/leads/mine')
      .then(({ data }) => setInquiries(data))
      .catch((err) => setError(err.response?.data?.message || 'Unable to load your inquiries. Please try again.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => inquiries.filter((item) => {
    const haystack = `${item.project_name || ''} ${item.agent_name || ''} ${item.status || ''}`.toLowerCase();
    const created = new Date(item.created_at).toISOString().slice(0, 10);
    const statusMatch = status === 'all' || (status === 'awaiting' ? ['new', 'assigned'].includes(item.status) : status === 'progress' ? !['new', 'assigned', 'closed'].includes(item.status) : item.status === 'closed');
    return haystack.includes(search.trim().toLowerCase()) && statusMatch && (!fromDate || created >= fromDate) && (!toDate || created <= toDate);
  }), [inquiries, search, status, fromDate, toDate]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const count = (predicate) => inquiries.filter(predicate).length;

  return <section className="crm-page">
    <div className="crm-topline"><div><div className="crm-eyebrow">CUSTOMER PORTAL</div><h1>My inquiries</h1><p>Track your property requests and stay in touch with your representative.</p></div><div className="crm-secure"><ShieldCheck size={18} /> Private to your account</div></div>
    {error && <div role="alert" className="alert alert-danger">{error}<button className="btn btn-sm btn-outline-danger ms-3" onClick={() => { setLoading(true); setError(''); api.get('/leads/mine').then(({ data }) => setInquiries(data)).catch((err) => setError(err.response?.data?.message || 'Unable to load inquiries.')).finally(() => setLoading(false)); }}>Try again</button></div>}
    <div className="crm-stat-grid">
      <article className="crm-stat"><span className="crm-stat-icon"><CalendarDays size={19} /></span><span className="crm-stat-label">Total inquiries</span><strong>{loading ? '—' : inquiries.length}</strong><small>Submitted to RCPDL</small></article>
      <article className="crm-stat"><span className="crm-stat-icon"><Clock3 size={19} /></span><span className="crm-stat-label">Awaiting response</span><strong>{loading ? '—' : count((x) => ['new', 'assigned'].includes(x.status))}</strong><small>Received or assigned</small></article>
      <article className="crm-stat"><span className="crm-stat-icon"><ArrowRight size={19} /></span><span className="crm-stat-label">Under review</span><strong>{loading ? '—' : count((x) => !['new', 'assigned', 'closed'].includes(x.status))}</strong><small>Representative is working on it</small></article>
      <article className="crm-stat"><span className="crm-stat-icon"><CheckCircle2 size={19} /></span><span className="crm-stat-label">Resolved</span><strong>{loading ? '—' : count((x) => x.status === 'closed')}</strong><small>Completed inquiries</small></article>
    </div>
    <div className="crm-panel crm-filters">
      <label className="crm-search"><Search size={17} /><input aria-label="Search inquiries" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search project or representative" /></label>
      <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="all">All statuses</option><option value="awaiting">Awaiting response</option><option value="progress">Under review</option><option value="resolved">Resolved</option></select>
      <label className="crm-date"><span>From</span><input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} /></label>
      <label className="crm-date"><span>To</span><input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} /></label>
    </div>
    {loading ? <div className="crm-list">{[1, 2, 3].map((n) => <div className="crm-skeleton" key={n} />)}</div> : !error && !filtered.length ? <div className="crm-panel crm-empty"><span><Search size={22} /></span><h2>{inquiries.length ? 'No matching inquiries' : 'No inquiries yet'}</h2><p>{inquiries.length ? 'Change your search or filters to see other inquiries.' : 'When you contact us about a property, your inquiry and updates will appear here.'}</p>{inquiries.length > 0 && <button className="btn btn-outline-primary" onClick={() => { setSearch(''); setStatus('all'); setFromDate(''); setToDate(''); }}>Clear filters</button>}</div> : !error ? <>
      <div className="crm-list">
        {visible.map((item) => {
          const activityDates = [item.feedback_at, item.messages?.at(-1)?.created_at].filter(Boolean).sort((a, b) => new Date(b) - new Date(a));
          const activityCount = (item.messages?.length || 0) + (item.feedback_at ? 1 : 0);
          return <article className="crm-inquiry-card" key={item.id}>
          <div className="crm-inquiry-head"><div><div className="crm-eyebrow">INQUIRY #{item.id}</div><h2>{item.project_name || 'Property inquiry'}</h2><p>Submitted {new Date(item.created_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</p></div><span className={`crm-status crm-status-${item.status === 'closed' ? 'closed' : ['new', 'assigned'].includes(item.status) ? 'waiting' : 'active'}`}>{readableStatus(item.status)}</span></div>
          <div className="crm-inquiry-meta"><div className="crm-rep-avatar">{(item.agent_name || 'R').slice(0, 1).toUpperCase()}</div><div><small>YOUR REPRESENTATIVE</small><strong>{item.agent_name || 'Assignment pending'}</strong></div><div className="crm-meta-separator" /><div><small>LAST UPDATE</small><strong>{new Date(activityDates[0] || item.created_at).toLocaleDateString()}</strong></div></div>
          <div className="crm-inquiry-foot"><span>{activityCount ? `${activityCount} recent ${activityCount === 1 ? 'update' : 'updates'}` : 'Open inquiry details for updates and messaging'}</span><Link to={`/my-inquiries/${item.id}`} className="btn btn-primary btn-sm">View details <ArrowRight size={15} /></Link></div>
        </article>;
        })}
      </div>
      {totalPages > 1 && <nav className="crm-pagination" aria-label="Inquiry pages"><span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button></div></nav>}
    </> : null}
  </section>;
}
