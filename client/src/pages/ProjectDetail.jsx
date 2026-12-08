import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import PlotStatusSelect from '../components/PlotStatusSelect';
import InquiryForm from '../components/InquiryForm';

const MANAGERS = ['content_admin', 'sys_admin'];
const STAFF = ['sales', 'content_admin', 'sys_admin'];

// Return the first non-empty value among several possible column names
const pick = (obj, keys) => {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return '—';
};

const money = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? '৳ ' + n.toLocaleString() : '—';
};

export default function ProjectDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isManager = !!user && MANAGERS.includes(user.role);
  const isStaff = !!user && STAFF.includes(user.role);

  const [project, setProject] = useState(null);
  const [plots, setPlots] = useState([]);
  const [error, setError] = useState('');
  const [selectedPlotId, setSelectedPlotId] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/projects/${slug}`);
      const proj = data.project ?? data;
      setProject(proj);
      setPlots(data.plots ?? proj.plots ?? []);
      setError('');
    } catch (e) {
      setError(errMsg(e));
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const deleteProject = async () => {
    if (!window.confirm('Delete this project and ALL its plots? This cannot be undone.')) return;
    try {
      await api.delete(`/projects/${slug}`);
      navigate('/projects');
    } catch (e) {
      alert(errMsg(e));
    }
  };

  const deletePlot = async (plot) => {
    if (!window.confirm('Delete this plot?')) return;
    try {
      await api.delete(`/projects/${slug}/plots/${plot.id}`);
      load();
    } catch (e) {
      alert(errMsg(e));
    }
  };

  const enquire = (plot) => {
    setSelectedPlotId(plot.id);
    const el = document.getElementById('enquiry');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (error) {
    return (
      <div className="container py-4">
        <div className="alert alert-danger">{error}</div>
        <Link to="/projects" className="btn btn-outline-secondary">Back to projects</Link>
      </div>
    );
  }
  if (!project) return <div className="container py-4">Loading…</div>;

  return (
    <div className="container py-4">
      <Link to="/projects" className="text-decoration-none">← All projects</Link>

      <div className="row g-4 mt-1">
        {project.cover_image && (
          <div className="col-md-5">
            <img
              src={project.cover_image}
              alt={project.name}
              className="img-fluid rounded shadow-sm w-100"
              style={{ maxHeight: 320, objectFit: 'cover' }}
            />
          </div>
        )}
        <div className={project.cover_image ? 'col-md-7' : 'col-12'}>
          <h2 className="mb-1">{project.name}</h2>
          {project.location && <p className="text-muted mb-2">📍 {project.location}</p>}
          {project.description && <p>{project.description}</p>}

          <div className="mt-3 d-flex flex-wrap gap-2">
            <button
              className="btn btn-primary"
              onClick={() => {
                setSelectedPlotId('');
                document.getElementById('enquiry')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              Request Info
            </button>

            {isStaff && (
              <Link to="/admin/leads" className="btn btn-outline-secondary">
                View Leads
              </Link>
            )}
            {isManager && (
              <>
                <Link to={`/projects/${project.slug}/edit`} className="btn btn-outline-primary">
                  Edit Project
                </Link>
                <Link to={`/projects/${project.slug}/add-plot`} className="btn btn-outline-primary">
                  + Add Plot
                </Link>
                <button className="btn btn-outline-danger" onClick={deleteProject}>
                  Delete Project
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <h4 className="mt-5 mb-3">Plot Inventory ({plots.length})</h4>

      {plots.length === 0 ? (
        <div className="alert alert-info">No plots have been added to this project yet.</div>
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle">
            <thead className="table-light">
              <tr>
                <th>Plot</th>
                <th>Size</th>
                <th>Facing</th>
                <th>Price</th>
                <th>Possession</th>
                <th>Status</th>
                <th></th>
                {isManager && <th style={{ minWidth: 260 }}>Manage</th>}
              </tr>
            </thead>
            <tbody>
              {plots.map((p) => (
                <tr key={p.id}>
                  <td>{pick(p, ['plot_number', 'plot_no', 'number', 'name'])}</td>
                  <td>{pick(p, ['size_sqft', 'size', 'area', 'plot_size'])}</td>
                  <td>{pick(p, ['facing'])}</td>
                  <td>{money(pick(p, ['price', 'total_price']))}</td>
                  <td>{pick(p, ['possession_status', 'possession'])}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td>
                    {p.status !== 'sold' && (
                      <button className="btn btn-sm btn-outline-success" onClick={() => enquire(p)}>
                        Enquire
                      </button>
                    )}
                  </td>
                  {isManager && (
                    <td>
                      <div className="d-flex gap-2 align-items-center">
                        <PlotStatusSelect plot={p} onChanged={load} />
                        <Link
                          to={`/projects/${project.slug}/plots/${p.id}/edit`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Edit
                        </Link>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => deletePlot(p)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div id="enquiry" className="card shadow-sm mt-5">
        <div className="card-body">
          <h4 className="mb-1">Request Information</h4>
          <p className="text-muted">
            Interested in {project.name}? Leave your details and our team will contact you.
          </p>
          <InquiryForm project={project} plots={plots} selectedPlotId={selectedPlotId} />
        </div>
      </div>
    </div>
  );
}