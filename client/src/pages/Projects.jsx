import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { assetUrl } from '../api';

export default function Projects() {
  const [projects, setProjects] = useState([]);
  useEffect(() => { api.get('/projects').then((r) => setProjects(r.data)); }, []);

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">RCPDL developments</p>
        <h1>Our Projects</h1>
        <p>Discover thoughtfully planned developments in locations with lasting potential.</p>
      </header>
      <div className="row">
        {projects.length === 0 && <p>No projects yet.</p>}
        {projects.map((p) => (
          <div className="col-md-4 mb-3" key={p.id}>
            <div className="card project-card h-100">
              {p.cover_image && <img src={assetUrl(p.cover_image)} className="card-img-top project-card-image" alt={p.name} />}
              <div className="card-body">
                <p className="eyebrow mb-2">{p.location}</p>
                <h5>{p.name}</h5>
                <p className="mb-2">
                  {p.location}<br />
                  {p.total_area_acres} acres · <span className="text-capitalize">{p.development_status}</span><br />
                  Available plots: {p.available_plots}
                </p>
                <Link to={`/projects/${p.slug}`} className="btn btn-primary btn-sm">Details</Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
