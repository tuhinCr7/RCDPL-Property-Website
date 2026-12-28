import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { prepareImageUpload, prepareImageUploads } from '../utils/imageUpload';

export default function AddProject() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '', location: '', developer_name: 'RCPDL', description: '',
    total_area_acres: '', development_status: 'ongoing', is_featured: false,
  });
  const [image, setImage] = useState(null);
  const [galleryImages, setGalleryImages] = useState([]);
  const [error, setError] = useState('');

  const set = (k) => (e) =>
    setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (image) fd.append('cover_image', image);
    galleryImages.forEach((file) => fd.append('gallery_images', file));
    try {
      // API call: POST /api/projects -> server/routes/projects.js; create a project.
      const { data } = await api.post('/projects', fd);
      navigate(`/projects/${data.slug}`);
    } catch (err) { setError(errMsg(err)); }
  };

  return (
    <div className="col-md-7 mx-auto">
      <h3>Add Project</h3>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}>
        <input className="form-control mb-3" placeholder="Project name" required value={form.name} onChange={set('name')} />
        <input className="form-control mb-3" placeholder="Location" required value={form.location} onChange={set('location')} />
        {/* <input className="form-control mb-3" placeholder="Developer name" value={form.developer_name} onChange={set('developer_name')} /> */}
        <textarea className="form-control mb-3" rows="3" placeholder="Description" value={form.description} onChange={set('description')} />
        <input className="form-control mb-3" type="number" step="0.01" placeholder="Total area (acres)" required value={form.total_area_acres} onChange={set('total_area_acres')} />
        <select className="form-select mb-3" value={form.development_status} onChange={set('development_status')}>
          <option value="upcoming">Upcoming</option>
          <option value="ongoing">Ongoing</option>
          <option value="completed">Completed</option>
        </select>
        <label className="form-label">Cover image</label>
        <input className="form-control mb-3" type="file" accept="image/*" onChange={async (e) => { try { setImage(e.target.files[0] ? await prepareImageUpload(e.target.files[0]) : null); } catch (err) { setError(err.message); } }} />
        <label className="form-label">Project gallery images</label>
        <input className="form-control mb-3" type="file" accept="image/*" multiple onChange={async (e) => { try { setGalleryImages(await prepareImageUploads(e.target.files)); } catch (err) { setError(err.message); } }} />
        <div className="form-check mb-3">
          <input type="checkbox" className="form-check-input" id="feat" checked={form.is_featured} onChange={set('is_featured')} />
          <label htmlFor="feat" className="form-check-label">Show on homepage (featured)</label>
        </div>
        <button className="btn btn-primary">Save Project</button>
      </form>
    </div>
  );
}
