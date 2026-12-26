import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import api, { assetUrl, errMsg } from '../api';
import StatusBadge from '../components/StatusBadge';

export default function AgentProjects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/agent/projects')
      .then((res) => setProjects(res.data))
      .catch((err) => setError(errMsg(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Read-only Portfolio</p>
          <h1>My Projects</h1>
          <p>Developments assigned to you by RCPDL administration.</p>
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <div className="admin-panel">Loading assigned projects…</div>
      ) : projects.length === 0 ? (
        <div className="admin-panel">
          <p className="mb-0 text-muted">No projects have been assigned to your account yet.</p>
        </div>
      ) : (
        <div className="d-grid gap-4">
          {projects.map((p) => (
            <article className="admin-table-card" key={p.id}>
              <div className="row g-0">
                <div className="col-md-4">
                  {p.cover_image ? (
                    <img
                      src={assetUrl(p.cover_image)}
                      alt={p.name}
                      style={{ width: '100%', height: '100%', minHeight: 220, objectFit: 'cover' }}
                    />
                  ) : (
                    <div className="admin-project-image h-100" />
                  )}
                </div>
                <div className="col-md-8 p-4">
                  <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
                    <div>
                      <p className="eyebrow mb-1 d-flex align-items-center gap-1">
                        <MapPin size={13} /> {p.location}
                      </p>
                      <h3 className="mb-2">{p.name}</h3>
                    </div>
                    <span className="project-status text-capitalize">{p.development_status}</span>
                  </div>
                  <p className="text-muted small mb-3">
                    {p.description || 'RCPDL development project.'}
                  </p>
                  <div className="d-flex gap-4 small mb-3">
                    <div><strong>{p.assigned_clients_count}</strong> assigned client{p.assigned_clients_count === 1 ? '' : 's'}</div>
                    <div><strong>{p.plots.length}</strong> plot{p.plots.length === 1 ? '' : 's'}</div>
                    {Number(p.total_area_acres) > 0 && <div><strong>{p.total_area_acres}</strong> acres</div>}
                  </div>
                  {p.plots.length > 0 && (
                    <div className="table-responsive border">
                      <table className="table table-sm mb-0">
                        <thead className="table-light">
                          <tr><th>Plot</th><th>Size (sqft)</th><th>Price (BDT)</th><th>Facing</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                          {p.plots.map((pl) => (
                            <tr key={pl.id}>
                              <td>{pl.plot_number}{pl.block ? ` (Block ${pl.block})` : ''}</td>
                              <td>{Number(pl.size_sqft).toLocaleString()}</td>
                              <td>৳ {Number(pl.price).toLocaleString()}</td>
                              <td className="text-capitalize">{pl.facing}</td>
                              <td><StatusBadge status={pl.status} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
