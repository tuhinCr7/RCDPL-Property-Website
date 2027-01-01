import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Clock3, LockKeyhole, MapPin, MessageCircle, Send, ShieldCheck, Star, UserRound, RotateCcw } from 'lucide-react';
import api from '../api';

const criteria = [
  ['professionalism', 'Professionalism'], ['responsiveness', 'Responsiveness'],
  ['communication_quality', 'Communication quality'], ['problem_resolution', 'Problem resolution'],
];
const statusLabels = { new: 'Awaiting response', assigned: 'Awaiting response', contacted: 'In progress', interested: 'In progress', site_visit_scheduled: 'In progress', negotiation: 'In progress', booked: 'In progress', closed: 'Resolved' };

function RatingField({ label, value, onChange, disabled }) {
  return <fieldset className="crm-rating-field"><legend>{label}</legend><div className="crm-stars" role="group" aria-label={`${label} rating`}>
    {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} disabled={disabled} aria-label={`${n} out of 5`} aria-pressed={value === n} onClick={() => onChange(n)}><Star size={23} fill={value >= n ? 'currentColor' : 'none'} /></button>)}
    <span>{value ? `${value}/5` : 'Select'}</span>
  </div></fieldset>;
}

export default function InquiryDetails() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [scores, setScores] = useState(Object.fromEntries(criteria.map(([key]) => [key, 0])));
  const [review, setReview] = useState('');
  const [recommend, setRecommend] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { const { data: result } = await api.get(`/leads/mine/${id}`); setData(result); }
    catch (err) { setError(err.response?.data?.message || 'Unable to load this inquiry.'); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const sendMessage = async (event) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setSending(true); setError('');
    try {
      const { data: sent } = await api.post(`/leads/${id}/messages`, { message: draft.trim() });
      setData((current) => ({ ...current, messages: [...(current.messages || []), sent], timeline: [...(current.timeline || []), { type: 'message', title: 'You sent a message', detail: sent.message, at: sent.created_at }] }));
      setDraft('');
    } catch (err) { setError(err.response?.data?.message || 'Unable to send your message.'); }
    finally { setSending(false); }
  };
  const resolutionAction = async (action) => {
    setActionBusy(true); setError(''); setNotice('');
    try {
      const { data: result } = await api.post(`/leads/mine/${id}/resolution`, { action });
      setNotice(action === 'confirm' ? 'Thanks for confirming. Your inquiry is marked resolved.' : 'Your inquiry has been reopened and your representative has been notified.');
      setData((current) => ({ ...current, status: result.status, resolution_confirmed: result.resolution_confirmed }));
      await load();
    } catch (err) { setError(err.response?.data?.message || 'Unable to update this inquiry.'); }
    finally { setActionBusy(false); }
  };
  const submitEvaluation = async (event) => {
    event.preventDefault();
    if (criteria.some(([key]) => !scores[key])) { setError('Please rate all four parts of your experience.'); return; }
    setSubmitting(true); setError('');
    const rating = Math.round(criteria.reduce((sum, [key]) => sum + scores[key], 0) / criteria.length * 10) / 10;
    try {
      const { data: result } = await api.post(`/leads/mine/${id}/evaluation`, { ...scores, rating, review, recommend });
      setData((current) => ({ ...current, rating_id: result.review.id, ...result.review, rated_at: result.review.created_at }));
      setNotice('Thank you. Your evaluation has been submitted.');
    } catch (err) { setError(err.response?.data?.message || 'Unable to submit your evaluation.'); if (err.response?.status === 409) await load(); }
    finally { setSubmitting(false); }
  };

  if (loading) return <section className="crm-page"><div className="crm-skeleton" /></section>;
  if (error && !data) return <section className="crm-page"><Link className="crm-back" to="/my-inquiries"><ArrowLeft size={16} /> My inquiries</Link><div className="crm-panel crm-empty"><h1>Inquiry unavailable</h1><p>{error}</p><button className="btn btn-outline-primary" onClick={() => { setLoading(true); load(); }}>Try again</button></div></section>;

  const timeline = [...(data.timeline || [])].sort((a, b) => new Date(a.at) - new Date(b.at));
  const conversation = [
    ...(data.agent_updates || []).map((entry) => ({ ...entry, sender_role: 'agent', is_update: true })),
    ...(data.messages || []),
  ].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const hasEvaluation = Boolean(data.rating_id);
  return <section className="crm-page">
    <Link className="crm-back" to="/my-inquiries"><ArrowLeft size={16} /> Back to my inquiries</Link>
    <header className="crm-detail-header"><div><div className="crm-eyebrow">INQUIRY #{data.id}</div><h1>{data.project_name || 'Property inquiry'}</h1><p>Submitted {new Date(data.created_at).toLocaleDateString(undefined, { dateStyle: 'long' })}</p></div><span className={`crm-status crm-status-${data.status === 'closed' ? 'closed' : ['new', 'assigned'].includes(data.status) ? 'waiting' : 'active'}`}>{statusLabels[data.status] || data.status}</span></header>
    {notice && <div className="alert alert-success crm-alert"><CheckCircle2 size={17} /> {notice}</div>}{error && <div role="alert" className="alert alert-danger">{error}</div>}
    <div className="crm-detail-grid">
      <div className="crm-detail-main">
        <section className="crm-panel crm-context"><div className="crm-section-title"><div><span className="crm-eyebrow">REQUEST OVERVIEW</span><h2>Property inquiry</h2></div><MapPin size={19} /></div>
          <dl className="crm-facts"><div><dt>Project</dt><dd>{data.project_name || 'General inquiry'}</dd></div>{data.plot_number && <div><dt>Plot</dt><dd>{data.plot_number}</dd></div>}{data.size_sqft && <div><dt>Plot size</dt><dd>{Number(data.size_sqft).toLocaleString()} sq ft</dd></div>}{data.project_location && <div><dt>Location</dt><dd>{data.project_location}</dd></div>}</dl>
          {data.inquiry_message && <div className="crm-request-note"><span>Your original message</span><p>{data.inquiry_message}</p></div>}
        </section>
        <section className="crm-panel"><div className="crm-section-title"><div><span className="crm-eyebrow">ACTIVITY</span><h2>Inquiry timeline</h2></div><Clock3 size={19} /></div>
          <ol className="crm-timeline">{timeline.length ? timeline.map((event, index) => <li key={`${event.type}-${event.at}-${index}`} className={index === timeline.length - 1 ? 'is-latest' : ''}><span className="crm-timeline-dot">{event.type === 'submitted' ? <Check size={13} /> : event.type === 'message' ? <MessageCircle size={13} /> : <Clock3 size={13} />}</span><div><strong>{event.title}</strong>{event.detail && <p>{event.detail}</p>}<time>{new Date(event.at).toLocaleString()}</time></div></li>) : <li><div>No activity has been recorded.</div></li>}</ol>
        </section>
        {data.status === 'closed' && <section className="crm-panel crm-resolution"><div className="crm-section-title"><div><span className="crm-eyebrow">RESOLUTION</span><h2>Was your inquiry resolved?</h2></div><CheckCircle2 size={19} /></div><p>{data.resolution_summary || 'Your representative marked this inquiry as resolved. Please confirm or request that it be reopened.'}</p>{data.resolution_confirmed ? <div className="crm-confirmed"><CheckCircle2 size={18} /> You confirmed this resolution.</div> : <div className="crm-action-row"><button className="btn btn-primary" disabled={actionBusy} onClick={() => resolutionAction('confirm')}><Check size={16} /> Confirm resolution</button><button className="btn btn-outline-primary" disabled={actionBusy} onClick={() => resolutionAction('reopen')}><RotateCcw size={16} /> Reopen inquiry</button></div>}</section>}
      </div>
      <aside className="crm-detail-side">
        <section className="crm-panel crm-representative"><span className="crm-eyebrow">YOUR REPRESENTATIVE</span>{data.agent_id ? <><div className="crm-agent-card"><div className="crm-agent-avatar"><UserRound size={24} /></div><div><h2>{data.agent_name}</h2><p>Property representative</p></div></div><div className="crm-agent-contact">{data.agent_phone && <a href={`tel:${data.agent_phone}`}>{data.agent_phone}</a>}{data.agent_email && <a href={`mailto:${data.agent_email}`}>{data.agent_email}</a>}</div></> : <p className="crm-muted mt-3">An agent has not been assigned yet.</p>}</section>
        <section className="crm-panel crm-conversation"><div className="crm-section-title"><div><span className="crm-eyebrow">SECURE MESSAGES</span><h2>Conversation</h2></div><LockKeyhole size={18} /></div><p className="crm-conversation-hint">Messages are visible to you and the representative assigned to this inquiry.</p><div className="crm-thread">{conversation.map((entry) => <article key={`${entry.is_update ? 'update' : 'message'}-${entry.id}`} className={`crm-message crm-message-${entry.sender_role}`}><small>{entry.sender_role === 'customer' ? 'You' : data.agent_name}{entry.is_update ? ' · Inquiry update' : ''} · {new Date(entry.created_at).toLocaleString()}</small><p>{entry.message}</p></article>)}{!conversation.length && <div className="crm-thread-empty"><MessageCircle size={21} /><p>No messages yet. Send your representative a message below.</p></div>}</div>{data.agent_id && <form onSubmit={sendMessage}><textarea className="form-control" rows="3" maxLength="2000" aria-label="Message your representative" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" required /><div className="crm-compose-footer"><small>{draft.length}/2000</small><button type="submit" className="btn btn-primary btn-sm" disabled={sending || !draft.trim()}><Send size={14} /> {sending ? 'Sending…' : 'Send'}</button></div></form>}</section>
      </aside>
    </div>
    {data.status === 'closed' && data.agent_id && <section className="crm-panel crm-evaluation"><div className="crm-section-title"><div><span className="crm-eyebrow">CUSTOMER FEEDBACK</span><h2>Evaluate your representative</h2><p>Your evaluation helps us improve and informs the agent performance ranking.</p></div><ShieldCheck size={20} /></div>
      {hasEvaluation ? <div className="crm-review-result"><div className="crm-confirmed"><CheckCircle2 size={18} /> Evaluation received · {new Date(data.rated_at).toLocaleDateString()}</div><div className="crm-review-grid">{criteria.map(([key, label]) => <div key={key}><span>{label}</span><strong>{data[key]} <small>/ 5</small></strong></div>)}</div>{data.review && <blockquote>“{data.review}”</blockquote>}{data.recommend !== null && data.recommend !== undefined && <p className="crm-muted">Recommendation: {data.recommend ? 'Yes' : 'No'}</p>}</div> : <form onSubmit={submitEvaluation}><div className="crm-rating-grid">{criteria.map(([key, label]) => <RatingField key={key} label={label} value={scores[key]} onChange={(value) => setScores((current) => ({ ...current, [key]: value }))} />)}</div><label className="form-label fw-semibold mt-3" htmlFor="crm-review">Your overall experience <span className="crm-muted fw-normal">(optional)</span></label><textarea id="crm-review" className="form-control" rows="4" maxLength="1000" value={review} onChange={(event) => setReview(event.target.value)} placeholder="Share what worked well or where we can improve." /><div className="crm-recommend"><span>Would you recommend your representative?</span><div><button type="button" className={recommend === true ? 'selected' : ''} onClick={() => setRecommend(recommend === true ? null : true)}>Yes</button><button type="button" className={recommend === false ? 'selected' : ''} onClick={() => setRecommend(recommend === false ? null : false)}>No</button></div></div><button className="btn btn-primary" disabled={submitting || criteria.some(([key]) => !scores[key])}><Star size={16} /> {submitting ? 'Submitting…' : 'Submit evaluation'}</button></form>}
    </section>}
  </section>;
}
