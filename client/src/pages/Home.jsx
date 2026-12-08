import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';

export default function Home() {
  const [featured, setFeatured] = useState([]);
  const [location, setLocation] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/projects?featured=true').then((r) => setFeatured(r.data));
  }, []);

  return (
    <>
      <div className="rc-hero p-5 mb-4 rounded">
        <h1>Find Your Perfect Plot</h1>
        <p className="lead mb-0">
          Trusted plots and projects from RC Property Development Ltd.
        </p>
        <form
          className="d-flex gap-2 mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(`/plots?location=${encodeURIComponent(location)}`);
          }}
        >
          <input
            className="form-control"
            placeholder="Search by location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <button className="btn btn-light fw-semibold">Search</button>
        </form>
      </div>

      <h4>Featured Projects</h4>
      <div className="row">
        {featured.length === 0 && <p>No featured projects yet.</p>}
        {featured.map((p) => (
          <div className="col-md-4 mb-3" key={p.id}>
            <div className="card project-card h-100">
              {p.cover_image && (
                <img src={p.cover_image} className="card-img-top project-card-image" alt={p.name} />
              )}
              <div className="card-body">
                <h5>{p.name}</h5>
                <p>
                  {p.location} · {p.available_plots} plots available
                </p>
                <Link
                  to={`/projects/${p.slug}`}
                  className="btn btn-outline-primary btn-sm"
                >
                  View
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
