import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, Bot, ChevronDown, LoaderCircle, MapPin, MessageCircle, Minus, Send, Trash2, X } from 'lucide-react';
import api, { assetUrl, errMsg } from '../api';
import { useLanguage } from '../context/LanguageContext';

const SESSION_KEY = 'rcpdl-chat-session-v1';
const CONVERSATION_KEY = 'rcpdl-chat-conversation-v1';
const welcome = {
  en: "Hello! Welcome to RCPDL.\n\nI'm your AI Property Assistant. I can help you explore our projects, find available plots, check prices, and connect with our sales team.",
  bn: 'হ্যালো! RCPDL-এ স্বাগতম।\n\nআমি আপনার AI প্রপার্টি সহকারী। প্রকল্প ও উপলব্ধ প্লট খুঁজে পেতে, দাম জানতে এবং বিক্রয় দলের সাথে যোগাযোগ করতে আমি সাহায্য করতে পারি।',
};
const quickActions = {
  en: ['Explore Projects', 'Find Available Plots', 'Check Prices', 'Talk to an Agent'],
  bn: ['প্রকল্প দেখুন', 'উপলব্ধ প্লট খুঁজুন', 'দাম জানুন', 'প্রতিনিধির সাথে কথা বলুন'],
};
const actionMessages = {
  en: ['What projects do you have?', 'Show me available plots.', 'Check current plot prices.', "I'd like to talk to an agent."],
  bn: ['আপনাদের কী কী প্রকল্প আছে?', 'উপলব্ধ প্লট দেখান।', 'প্লটের বর্তমান দাম জানতে চাই।', 'আমি একজন প্রতিনিধির সাথে কথা বলতে চাই।'],
};
const labels = {
  en: { title: 'RCPDL Property Assistant', online: 'Here to help you find the right property', placeholder: 'Ask about projects, plots, or prices…', clear: 'Clear conversation', close: 'Close chat', minimize: 'Minimize chat', open: 'Open property assistant', submit: 'Send', details: 'View details', ask: 'Ask about this', plot: 'Plot', available: 'Available', callback: 'Request a callback', name: 'Your name', phone: 'Phone number', email: 'Email (optional)', consent: 'Send my details to the sales team', sent: 'Thanks. The RCPDL sales team will contact you.', sending: 'Sending…' },
  bn: { title: 'RCPDL প্রপার্টি সহকারী', online: 'সঠিক সম্পত্তি খুঁজতে সাহায্য করছি', placeholder: 'প্রকল্প, প্লট বা দাম সম্পর্কে জিজ্ঞাসা করুন…', clear: 'কথোপকথন মুছুন', close: 'চ্যাট বন্ধ করুন', minimize: 'চ্যাট ছোট করুন', open: 'প্রপার্টি সহকারী খুলুন', submit: 'পাঠান', details: 'বিস্তারিত দেখুন', ask: 'এটি সম্পর্কে জিজ্ঞাসা', plot: 'প্লট', available: 'উপলব্ধ', callback: 'ফোন করার অনুরোধ', name: 'আপনার নাম', phone: 'ফোন নম্বর', email: 'ইমেইল (ঐচ্ছিক)', consent: 'আমার তথ্য বিক্রয় দলের কাছে পাঠান', sent: 'ধন্যবাদ। RCPDL বিক্রয় দল আপনার সাথে যোগাযোগ করবে।', sending: 'পাঠানো হচ্ছে…' },
};

function makeSessionId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.random() * 16 | 0;
    return (char === 'x' ? random : (random & 3 | 8)).toString(16);
  });
}

function timestamp(value, isBangla) {
  if (!value) return '';
  return new Date(value).toLocaleTimeString(isBangla ? 'bn-BD' : undefined, { hour: 'numeric', minute: '2-digit' });
}

export default function PropertyChatbot() {
  const { isBangla } = useLanguage();
  const lang = isBangla ? 'bn' : 'en';
  const t = labels[lang];
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(() => [{ id: 'welcome', sender: 'assistant', message: welcome[lang] }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leadForm, setLeadForm] = useState(null);
  const [lead, setLead] = useState({ name: '', phone: '', email: '' });
  const [leadSent, setLeadSent] = useState(false);
  const [leadBusy, setLeadBusy] = useState(false);
  const listRef = useRef(null);
  const sessionIdRef = useRef('');
  const conversationIdRef = useRef('');

  useEffect(() => {
    sessionIdRef.current = sessionStorage.getItem(SESSION_KEY) || makeSessionId();
    sessionStorage.setItem(SESSION_KEY, sessionIdRef.current);
    conversationIdRef.current = sessionStorage.getItem(CONVERSATION_KEY) || '';
    if (conversationIdRef.current) {
      api.get(`/chat/history/${conversationIdRef.current}`, { params: { sessionId: sessionIdRef.current } })
        .then(({ data }) => {
          if (data.messages.length) setMessages(data.messages);
          else sessionStorage.removeItem(CONVERSATION_KEY);
          setLeadSent(Boolean(data.inquiryId));
        })
        .catch(() => sessionStorage.removeItem(CONVERSATION_KEY));
    }
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy, leadForm]);

  const sendMessage = async (value) => {
    const message = String(value || '').trim();
    if (!message || busy) return;
    setError('');
    const localMessage = { id: `local-${Date.now()}`, sender: 'user', message, createdAt: new Date().toISOString() };
    setMessages((current) => [...current, localMessage]);
    setDraft('');
    setBusy(true);
    try {
      const { data } = await api.post('/chat/message', {
        sessionId: sessionIdRef.current,
        conversationId: conversationIdRef.current || null,
        message,
      });
      conversationIdRef.current = data.conversationId;
      sessionStorage.setItem(CONVERSATION_KEY, data.conversationId);
      setMessages((current) => [...current, {
        id: `assistant-${Date.now()}`, sender: 'assistant', message: data.message,
        propertyCards: data.propertyCards || [], showLeadForm: data.showLeadForm,
        createdAt: data.createdAt || new Date().toISOString(),
      }]);
      if (data.showLeadForm) setLeadForm({ projectId: null, plotId: null });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const sendQuickAction = (index) => {
    if (index === 3) setLeadForm({ projectId: null, plotId: null });
    sendMessage(actionMessages[lang][index]);
  };

  const requestAbout = (property) => {
    setLeadForm({ projectId: property.project_id || property.id, plotId: property.type === 'plot' ? property.id : null });
    sendMessage(`${lang === 'bn' ? 'আমি এই সম্পত্তি সম্পর্কে জানতে চাই: ' : 'I would like to know more about: '}${property.name || `${property.project_name} — ${t.plot} ${property.plot_number}`}`);
  };

  const clearConversation = async () => {
    setError('');
    try {
      await api.post('/chat/clear', { sessionId: sessionIdRef.current, conversationId: conversationIdRef.current || null });
      conversationIdRef.current = '';
      sessionStorage.removeItem(CONVERSATION_KEY);
      setMessages([{ id: `welcome-${Date.now()}`, sender: 'assistant', message: welcome[lang], createdAt: new Date().toISOString() }]);
      setLeadForm(null);
      setLeadSent(false);
    } catch (err) { setError(errMsg(err)); }
  };

  const submitLead = async (event) => {
    event.preventDefault();
    if (!conversationIdRef.current) {
      setError(lang === 'bn' ? 'প্রথমে আপনার পছন্দের সম্পত্তি সম্পর্কে একটি বার্তা পাঠান।' : 'Please send a message first so we can attach the request to this conversation.');
      return;
    }
    setLeadBusy(true);
    setError('');
    try {
      await api.post('/chat/create-inquiry', {
        sessionId: sessionIdRef.current,
        conversationId: conversationIdRef.current,
        ...lead,
        ...leadForm,
      });
      setLeadSent(true);
      setLeadForm(null);
    } catch (err) { setError(errMsg(err)); }
    finally { setLeadBusy(false); }
  };

  return (
    <div className="rc-chatbot" data-no-translate>
      {open && <section className="rc-chat-window" aria-label={t.title}>
        <header className="rc-chat-header">
          <div className="rc-chat-brand"><span className="rc-chat-brand-icon"><Bot size={20} /></span><div><strong>{t.title}</strong><small><i />{t.online}</small></div></div>
          <div className="rc-chat-head-actions">
            <button type="button" aria-label={t.clear} title={t.clear} disabled={busy || leadBusy} onClick={clearConversation}><Trash2 size={17} /></button>
            <button type="button" aria-label={t.minimize} title={t.minimize} onClick={() => setOpen(false)}><Minus size={18} /></button>
            <button type="button" aria-label={t.close} title={t.close} onClick={() => setOpen(false)}><X size={18} /></button>
          </div>
        </header>

        <div className="rc-chat-messages" ref={listRef} aria-live="polite">
          {messages.map((item) => <article key={item.id} className={`rc-chat-message rc-chat-message-${item.sender}`}>
            <div className="rc-chat-bubble">{item.message}</div>
            <time>{timestamp(item.createdAt, isBangla)}</time>
            {item.propertyCards?.length > 0 && <div className="rc-chat-cards">
              {item.propertyCards.map((property) => {
                const isPlot = property.type === 'plot';
                const detailsPath = isPlot ? `/projects/${property.project_slug}?plot=${property.id}` : `/projects/${property.slug}`;
                return <article key={`${property.type}-${property.id}`} className="rc-chat-card">
                  {property.image && <img src={assetUrl(property.image)} alt="" loading="lazy" />}
                  <div className="rc-chat-card-body">
                    <strong>{isPlot ? `${property.project_name} · ${t.plot} ${property.plot_number}` : property.name}</strong>
                    <span><MapPin size={13} />{property.location}</span>
                    {isPlot ? <div className="rc-chat-card-facts"><span>{Number(property.size_sqft).toLocaleString(isBangla ? 'bn-BD' : undefined)} sq ft</span><strong>৳ {Number(property.price).toLocaleString(isBangla ? 'bn-BD' : undefined)}</strong><em>{t.available}</em></div>
                      : property.description && <p>{property.description}</p>}
                    <div className="rc-chat-card-actions"><Link to={detailsPath} onClick={() => setOpen(false)}>{t.details} <ArrowUpRight size={14} /></Link><button type="button" onClick={() => requestAbout(property)}>{t.ask}</button></div>
                  </div>
                </article>;
              })}
            </div>}
          </article>)}
          {messages.length <= 1 && !busy && <div className="rc-chat-quick-actions">{quickActions[lang].map((action, index) => <button type="button" key={action} onClick={() => sendQuickAction(index)}>{index === 0 ? <Building2 size={14} /> : index === 3 ? <MessageCircle size={14} /> : <ArrowUpRight size={14} />}{action}</button>)}</div>}
          {leadSent && <div className="rc-chat-success">{t.sent}</div>}
          {leadForm && !leadSent && <form className="rc-chat-lead" onSubmit={submitLead}>
            <strong>{t.callback}</strong>
            <input required maxLength={100} autoComplete="name" placeholder={t.name} value={lead.name} onChange={(event) => setLead({ ...lead, name: event.target.value })} />
            <input required maxLength={20} autoComplete="tel" type="tel" placeholder={t.phone} value={lead.phone} onChange={(event) => setLead({ ...lead, phone: event.target.value })} />
            <input maxLength={120} autoComplete="email" type="email" placeholder={t.email} value={lead.email} onChange={(event) => setLead({ ...lead, email: event.target.value })} />
            <button type="submit" disabled={leadBusy || busy}>{leadBusy ? t.sending : t.consent}</button>
          </form>}
          {busy && <div className="rc-chat-typing"><span /><span /><span /><small>{isBangla ? 'উত্তর তৈরি হচ্ছে' : 'Assistant is typing'}</small></div>}
          {error && <div className="rc-chat-error" role="alert">{error}</div>}
        </div>

        <form className="rc-chat-compose" onSubmit={(event) => { event.preventDefault(); sendMessage(draft); }}>
          <input value={draft} maxLength={1500} onChange={(event) => setDraft(event.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} />
          <button type="submit" aria-label={t.submit} disabled={busy || !draft.trim()}>{busy ? <LoaderCircle size={19} className="rc-chat-spin" /> : <Send size={18} />}</button>
        </form>
      </section>}
      <button type="button" className={`rc-chat-launcher${open ? ' is-open' : ''}`} onClick={() => setOpen((value) => !value)} aria-label={open ? t.close : t.open}>
        {open ? <ChevronDown size={22} /> : <><MessageCircle size={23} /><span>{isBangla ? 'সহায়তা' : 'Ask RCPDL'}</span></>}
      </button>
    </div>
  );
}
