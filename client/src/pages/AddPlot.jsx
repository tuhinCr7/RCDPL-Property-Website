import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { prepareImageUploads } from '../utils/imageUpload';

export default function AddPlot() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [form, setForm] = useState({
    plot_number: '', block: '', size_sqft: '', price: '', facing: 'north',
    is_corner: false, road_width_ft: 30, possession_status: 'ready', status: 'available',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [images, setImages] = useState([]);

  useEffect(() => {
    api
      .get(`/projects/${slug}`)
      .then(({ data }) => setProject(data.project ?? data))
      .catch((err) => setError(errMsg(err)));
  }, [slug]);

  const set = (k) => (e) =>
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const data = new FormData();
      Object.entries(form).forEach(([key, value]) => data.append(key, value));
      images.forEach((file) => data.append('images', file));
      // API call: POST /api/projects/{slug}/plots -> server/routes/projects.js; create or delete a project plot.
      await api.post(`/projects/${slug}/plots`, data);
      navigate(`/projects/${slug}`);
    } catch (err) {
      setError(errMsg(err));
      setSaving(false);
    }
  };

  return (
    <div className="col-md-6 mx-auto">
      <p className="text-muted mb-1">Project inventory</p>
      <h3>Add Plot{project ? ` to ${project.name}` : ''}</h3>
      {project && (
        <p className="text-muted">
          This plot will be added only to <strong>{project.name}</strong>.
        </p>
      )}
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}>
        <input className="form-control mb-3" placeholder="Plot number" required value={form.plot_number} onChange={set('plot_number')} />
        <input className="form-control mb-3" placeholder="Block" value={form.block} onChange={set('block')} />
        <input className="form-control mb-3" type="number" placeholder="Size (sqft)" required value={form.size_sqft} onChange={set('size_sqft')} />
        <input className="form-control mb-3" type="number" placeholder="Price" required value={form.price} onChange={set('price')} />
        <select className="form-select mb-3" value={form.facing} onChange={set('facing')}>
          <option value="north">North</option><option value="south">South</option>
          <option value="east">East</option><option value="west">West</option>
        </select>
        <input className="form-control mb-3" type="number" placeholder="Road width (ft)" value={form.road_width_ft} onChange={set('road_width_ft')} />
        <select className="form-select mb-3" value={form.possession_status} onChange={set('possession_status')}>
          <option value="ready">Ready</option><option value="soon">Soon</option>
          <option value="under_dev">Under development</option>
        </select>
        <select className="form-select mb-3" value={form.status} onChange={set('status')}>
          <option value="available">Available</option><option value="booked">Booked</option>
          <option value="sold">Sold</option>
        </select>
        <div className="form-check mb-3">
          <input type="checkbox" className="form-check-input" id="corner" checked={form.is_corner} onChange={set('is_corner')} />
          <label htmlFor="corner" className="form-check-label">Corner plot</label>
        </div>
        <label className="form-label">Plot images</label>
        <input
          type="file"
          accept="image/*"
          multiple
          className="form-control mb-3"
          onChange={async (e) => {
            try {
              setImages(await prepareImageUploads(e.target.files));
            } catch (err) {
              setError(err.message);
            }
          }}
        />
        <small className="text-muted d-block mb-3">You can select up to 10 images.</small>
        <button className="btn btn-primary me-2" disabled={saving}>
          {saving ? 'Saving…' : 'Save Plot'}
        </button>
        <Link to={`/projects/${slug}`} className="btn btn-outline-secondary">
          Cancel
        </Link>
      </form>
    </div>
  );
}
