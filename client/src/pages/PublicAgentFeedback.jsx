import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MapPin, Star } from 'lucide-react';
import api from '../api';

export default function PublicAgentFeedback() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [scores, setScores] = useState({ professionalism: 0, responsiveness: 0, communication_quality: 0, problem_resolution: 0 });
  const [review, setReview] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [state, setState] = useState('form');

  useEffect(() => {
    let active = true;
    api.get(`/leads/feedback/${token}`)
      .then(({ data: result }) => {
        if (!active) return;
        setData(result);
        if (result.already_submitted) setState('submitted');
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 409) setState('used');
        else if (err.response?.status === 410) setState('expired');
        else setState('invalid');
        setError(err.response?.data?.message || 'This feedback link is invalid.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const submit = async (event) => {
    event.preventDefault();
    if (Object.values(scores).some((score) => score < 1 || score > 5)) {
      setError('Please rate all four parts of your agent experience.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const overall = Math.round(Object.values(scores).reduce((sum, score) => sum + score, 0) / 4 * 10) / 10;
      await api.post(`/leads/feedback/${token}`, { rating: overall, ...scores, review });
      setData((current) => ({ ...current, already_submitted: true, existing_review: { rating: overall, ...scores, review } }));
      setState('submitted');
    } catch (err) {
      const statusCode = err.response?.status;
      if (statusCode === 409) {
        try {
          const { data: result } = await api.get(`/leads/feedback/${token}`);
          setData(result);
          setState('submitted');
          setError('');
        } catch {
          setState('used');
        }
      }
      else if (statusCode === 410) setState('expired');
      setError(err.response?.data?.message || 'Unable to submit your feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const { data: sent } = await api.post(`/leads/feedback/${token}/messages`, { message });
      setData((current) => ({ ...current, messages: [...current.messages, sent] }));
      setMessage('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to send your message.');
    }
  };

  if (loading) return <section className="container py-5"><div className="admin-panel">Loading feedback form…</div></section>;
  if (state !== 'form' && state !== 'submitted') return <section className="container py-5"><div className="admin-panel mx-auto" style={{ maxWidth: 680 }}>
    <p className="eyebrow">Agent review</p><h1 className="h3">{state === 'used' ? 'Review already submitted' : state === 'expired' ? 'Feedback link expired' : 'Feedback link unavailable'}</h1>
    <p className="text-muted mb-0">{error}</p>
  </div></section>;

  const { agent, inquiry } = data;
  return <section className="container py-5">
    <div className="mx-auto" style={{ maxWidth: 760 }}>
      <p className="eyebrow">RCPDL customer feedback</p>
      <h1 className="h2 mb-2">Rate your agent</h1>
      <p className="text-muted mb-4">Submit one rating and use the conversation below to message your agent.</p>
      <div className="admin-panel mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="rounded-circle d-flex align-items-center justify-content-center bg-primary text-white fw-bold" style={{ width: 54, height: 54, fontSize: 22 }} aria-hidden="true">{agent.name.slice(0, 1).toUpperCase()}</div>
          <div><p className="eyebrow mb-1">Your property agent</p><h2 className="h4 mb-1">{agent.name}</h2>
            <div className="small text-muted">{[agent.phone, agent.email].filter(Boolean).join(' · ')}</div></div>
        </div>
        {(inquiry.project_name || inquiry.project_location || inquiry.plot_number) && <div className="border-top mt-3 pt-3 small text-muted">
          <strong className="text-body">Your inquiry</strong><div>{inquiry.project_name || 'Property inquiry'}{inquiry.plot_number ? ` · Plot ${inquiry.plot_number}` : ''}</div>
          {inquiry.project_location && <div className="d-flex align-items-center gap-1"><MapPin size={13} />{inquiry.project_location}</div>}
        </div>}
      </div>
      {data.already_submitted ? <div className="alert alert-success"><strong>Thank you for your evaluation.</strong>{data.existing_review && <div className="mt-2">Overall: {data.existing_review.rating}/5{data.existing_review.review ? ` · ${data.existing_review.review}` : ''}</div>}</div> : <form className="admin-panel mb-4" onSubmit={submit}>
        <label className="form-label fw-semibold">Rate your experience</label>
        <div className="row g-3 mb-3">{[['professionalism','Professionalism'],['responsiveness','Responsiveness'],['communication_quality','Communication quality'],['problem_resolution','Problem resolution']].map(([key,label]) => <div className="col-sm-6" key={key}><div className="small fw-semibold mb-1">{label}</div><div className="d-flex gap-1" role="group" aria-label={`${label}, 1 to 5 stars`}>{[1,2,3,4,5].map((stars) => <button key={stars} type="button" aria-pressed={scores[key] === stars} aria-label={`${stars} stars`} className="btn btn-link p-1 text-warning" onClick={() => setScores((current) => ({ ...current, [key]: stars }))}><Star size={26} fill={scores[key] >= stars ? 'currentColor' : 'none'} /></button>)}</div></div>)}</div>
        <label className="form-label fw-semibold" htmlFor="agent-review">Written feedback <span className="text-muted fw-normal">(optional)</span></label>
        <textarea id="agent-review" className="form-control" rows={5} maxLength={1000} value={review} onChange={(event) => setReview(event.target.value)} placeholder="Tell us what went well or what we could improve." />
        <div className="d-flex justify-content-between small text-muted mt-1 mb-3"><span>Do not include sensitive personal information.</span><span>{review.length}/1000</span></div>
        {error && <div role="alert" className="alert alert-danger">{error}</div>}
        <button className="btn btn-primary" disabled={submitting || Object.values(scores).some((score) => score < 1)}>{submitting ? 'Submitting…' : 'Submit evaluation'}</button>
      </form>}
      <section className="admin-panel">
        <p className="eyebrow">Conversation</p><h2 className="h5">Message {agent.name}</h2>
        <div className="border rounded p-3 mb-3" style={{ maxHeight: 360, overflowY: 'auto' }}>
          {data.messages?.length ? data.messages.map((entry) => <article key={entry.id} className="border-bottom py-2">
            <div className="d-flex justify-content-between gap-2 small"><strong>{entry.sender_role === 'agent' ? agent.name : 'You'}</strong><span className="text-muted">{new Date(entry.created_at).toLocaleString()}</span></div>
            <p className="mb-0 mt-1" style={{ whiteSpace: 'pre-wrap' }}>{entry.message}</p>
          </article>) : <p className="text-muted small mb-0">No messages yet. You can send a message to your agent here.</p>}
        </div>
        <form onSubmit={sendMessage}>
          <label htmlFor="agent-message" className="form-label fw-semibold">Your message</label>
          <textarea id="agent-message" className="form-control mb-2" rows={3} maxLength={2000} required value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask a question or reply to your agent…" />
          {error && <div role="alert" className="alert alert-danger">{error}</div>}
          <button className="btn btn-outline-primary">Send message</button>
        </form>
      </section>
    </div>
  </section>;
}
