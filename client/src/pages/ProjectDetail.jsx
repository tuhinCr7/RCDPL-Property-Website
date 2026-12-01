import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';

export default function ProjectDetail() {
  const { slug } = useParams();
  const { isManager } = useAuth();
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/projects/${slug}`).then((r) => setProject(r.data)).catch(() => setError('Project not found'));
  }, [slug]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!project) return <p>Loading...</p>;

  return (
    <>
      <h2>{project.name}</h2>
      <p className="text-muted">{project.location} · Developer: {project.developer_name}</p>
      {project.cover_image && <img src={project.cover_image} alt={project.name} className="img-fluid rounded mb-3" style={{ maxHeight: 350 }} />}
      <p>{project.description}</p>
      {isManager && <Link to={`/projects/${slug}/add-plot`} className="btn btn-success mb-3">+ Add Plot</Link>}

      <table className="table table-striped">
        <thead>
          <tr><th>Plot</th><th>Block</th><th>Size (sqft)</th><th>Price</th><th>Facing</th><th>Corner</th><th>Status</th></tr>
        </thead>
        <tbody>
          {project.plots.length === 0 && <tr><td colSpan="7">No plots added.</td></tr>}
          {project.plots.map((pl) => (
            <tr key={pl.id}>
              <td>{pl.plot_number}</td><td>{pl.block}</td><td>{pl.size_sqft}</td>
              <td>{Number(pl.price).toLocaleString()}</td>
              <td className="text-capitalize">{pl.facing}</td>
              <td>{pl.is_corner ? 'Yes' : '-'}</td>
              <td><StatusBadge status={pl.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}