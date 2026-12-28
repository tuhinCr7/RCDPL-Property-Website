import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import api, { assetUrl, errMsg } from "../api";

export default function AdminProjects() {
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    api
      .get("/projects")
      .then((r) => {
        setProjects(r.data);
        setError("");
      })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);
  const remove = async (project) => {
    if (
      !window.confirm(
        `Delete ${project.name} and all its plots? This cannot be undone.`,
      )
    )
      return;
    try {
      // API call: DELETE /api/projects/{project.slug} -> server/routes/projects.js; delete a project.
      await api.delete(`/projects/${project.slug}`);
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Portfolio</p>
          <h1>Project Management</h1>
          <p>Manage development information, imagery, and plot inventory.</p>
        </div>
        <Link className="btn btn-primary" to="/projects/add">
          <Plus size={17} /> Add Project
        </Link>
      </header>
      {error && <div className="alert alert-danger">{error}</div>}
      {loading ? (
        <div className="admin-loading-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
      ) : (
        <section className="admin-project-grid">
          {projects.map((project) => (
            <article className="admin-project-card" key={project.id}>
              {project.cover_image ? (
                <img src={assetUrl(project.cover_image)} alt={project.name} />
              ) : (
                <div className="admin-project-image" />
              )}
              <div className="admin-project-body">
                <div className="d-flex justify-content-between gap-3">
                  <div>
                    <p className="eyebrow mb-2">{project.location}</p>
                    <h3>{project.name}</h3>
                  </div>
                  <span className="project-status text-capitalize">
                    {project.development_status}
                  </span>
                </div>
                <dl>
                  <div>
                    <dt>Total plots</dt>
                    <dd>{project.total_plots}</dd>
                  </div>
                  <div>
                    <dt>Available</dt>
                    <dd>{project.available_plots}</dd>
                  </div>
                  <div>
                    <dt>Area</dt>
                    <dd>{project.total_area_acres} acres</dd>
                  </div>
                </dl>
                <div className="admin-card-actions">
                  <Link to={`/projects/${project.slug}`}>
                    <Eye size={16} /> View
                  </Link>
                  <Link to={`/projects/${project.slug}/add-plot`}>
                    <Plus size={16} /> Add plot
                  </Link>
                  <Link to={`/projects/${project.slug}/edit`}>
                    <Pencil size={16} /> Edit
                  </Link>
                  <button onClick={() => remove(project)}>
                    <Trash2 size={16} /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
          {!projects.length && (
            <div className="admin-empty">
              No projects have been added.{" "}
              <Link to="/projects/add">Create your first project.</Link>
            </div>
          )}
        </section>
      )}
    </>
  );
}
