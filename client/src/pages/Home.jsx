import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';

export default function Home() {
  const [featured, setFeatured] = useState([]);
  const [location, setLocation] = useState('');
  const navigate = useNavigate();

<<<<<<< HEAD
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

=======
  useEffect(() => { api.get('/projects?featured=true').then((r) => setFeatured(r.data)); }, []);

  return (
    <>
      <div className="p-5 mb-4 bg-light rounded">
        <h1>Find Your Perfect Plot</h1>
        <form className="d-flex gap-2 mt-3"
          onSubmit={(e) => { e.preventDefault(); navigate(`/plots?location=${encodeURIComponent(location)}`); }}>
          <input className="form-control" placeholder="Search by location"
            value={location} onChange={(e) => setLocation(e.target.value)} />
          <button className="btn btn-success">Search</button>
        </form>
      </div>
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34
      <h4>Featured Projects</h4>
      <div className="row">
        {featured.length === 0 && <p>No featured projects yet.</p>}
        {featured.map((p) => (
          <div className="col-md-4 mb-3" key={p.id}>
            <div className="card h-100">
<<<<<<< HEAD
              {p.cover_image && (
                <img src={p.cover_image} className="card-img-top" alt={p.name} />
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
=======
              {p.cover_image && <img src={p.cover_image} className="card-img-top" alt={p.name} />}
              <div className="card-body">
                <h5>{p.name}</h5>
                <p>{p.location} · {p.available_plots} plots available</p>
                <Link to={`/projects/${p.slug}`} className="btn btn-outline-primary btn-sm">View</Link>
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
<<<<<<< HEAD
}
=======
}
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34
