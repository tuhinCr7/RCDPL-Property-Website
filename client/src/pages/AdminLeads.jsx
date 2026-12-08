import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';

const MANAGERS = ['content_admin', 'sys_admin'];
const STATUS_COLOR = { new: 'primary', contacted: 'warning', closed: 'secondary' };
const FILTERS = ['all', 'new', 'contacted', 'closed'];

export default function AdminLeads() {
  const { user } = useAuth();
  const isManager = !!user && MANAGERS.includes(user.role);

  const [leads, setLeads] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/leads');
      setLeads(data);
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
    const c = { all: leads.length, new: 0, contacted: 0, closed: 0 };
    leads.forEach((l) => {
      c[l.status] = (c[l.status] || 0) + 1;
    });
    return c;
  }, [leads]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (filter !== 'all' && l.status !== filter) return false;
      if (!q) return true;
      return [l.name, l.email, l.phone, l.project_name, l.message]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [leads, filter, search]);

  const patch = async (lead, body) => {
    try {
      await api.patch(`/leads/${lead.id}`, body);
      load();
    } catch (e) {
      alert(errMsg(e));
    }
  };

  const remove = async (lead) => {
    if (!window.confirm(`Delete the inquiry from ${lead.name}?`)) return;
    try {
      await api.delete(`/leads/${lead.id}`);
      load();
    } catch (e) {
      alert(errMsg(e));
    }
  };

  return (
    <div className="admin-shell">
      <p className="eyebrow">Staff workspace</p>
      <h2 className="mb-3">Inquiries (Leads)</h2>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3 mb-4">
        {[
          ['Total', counts.all, 'dark'],
          ['New', counts.new, 'primary'],
          ['Contacted', counts.contacted, 'warning'],
          ['Closed', counts.closed, 'secondary'],
        ].map(([label, n, color]) => (
          <div className="col-6 col-md-3" key={label}>
            <div className={`card border-${color} h-100`}>
              <div className="card-body py-3">
                <div className="text-muted small">{label}</div>
                <div className="fs-3 fw-semibold">{n}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        <div className="btn-group">
          {FILTERS.map((f) => (
            <button
              key={f}
              className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setFilter(f)}
            >
              {f[0].toUpperCase() + f.slice(1)} ({counts[f] ?? 0})
            </button>
          ))}
        </div>
        <input
          className="form-control form-control-sm"
          style={{ maxWidth: 280 }}
          placeholder="Search name, phone, email, project…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : visible.length === 0 ? (
        <div className="alert alert-info">No inquiries to show.</div>
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle">
            <thead className="table-light">
              <tr>
                <th>Received</th>
                <th>Contact</th>
                <th>Interested in</th>
                <th style={{ minWidth: 200 }}>Message</th>
                <th>Status</th>
                <th style={{ minWidth: 200 }}>Notes</th>
                {isManager && <th></th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => (
                <tr key={l.id}>
                  <td className="small text-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                  <td>
                    <div className="fw-semibold">{l.name}</div>
                    {l.phone && (
                      <div className="small">
                        <a href={`tel:${l.phone}`}>{l.phone}</a>
                      </div>
                    )}
                    {l.email && (
                      <div className="small">
                        <a href={`mailto:${l.email}`}>{l.email}</a>
                      </div>
                    )}
                  </td>
                  <td className="small">
                    {l.project_slug ? (
                      <Link to={`/projects/${l.project_slug}`}>{l.project_name}</Link>
                    ) : (
                      '—'
                    )}
                    {l.plot_number && <div className="text-muted">Plot {l.plot_number}</div>}
                  </td>
                  <td className="small" style={{ whiteSpace: 'pre-wrap' }}>
                    {l.message || '—'}
                  </td>
                  <td>
                    <select
                      className={`form-select form-select-sm border-${STATUS_COLOR[l.status]}`}
                      style={{ width: 130 }}
                      value={l.status}
                      onChange={(e) => patch(l, { status: e.target.value })}
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="closed">Closed</option>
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
                  {isManager && (
                    <td>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => remove(l)}>
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
