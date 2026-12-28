import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import api, { assetUrl, errMsg } from "../api";
import StatusBadge from "../components/StatusBadge";

const PAGE_SIZE = 8;
export default function AdminPlots() {
  const [plots, setPlots] = useState([]);
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const load = () =>
    Promise.all([
      // API call: GET /api/plots -> server/routes/plots.js; search and filter plot inventory.
      api.get("/plots"),
      // API call: GET /api/projects -> server/routes/projects.js; provide project names/IDs for filters.
      api.get("/projects"),
    ])
      .then(([plotResult, projectResult]) => {
        setPlots(plotResult.data);
        setProjects(projectResult.data);
      })
      .catch((e) => setError(errMsg(e)));
  useEffect(() => {
    load();
  }, []);
  const projectMap = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects],
  );
  const normalizedQuery = query.trim().toLowerCase();
  const visible = plots.filter((plot) => {
    const text =
      `${plot.plot_number} ${plot.project_name} ${plot.location}`.toLowerCase();
    return (
      (!status || plot.status === status) && text.includes(normalizedQuery)
    );
  });
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const rows = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const remove = async (plot) => {
    if (
      !window.confirm(`Delete Plot ${plot.plot_number}? This cannot be undone.`)
    )
      return;
    try {
      // API call: DELETE /api/projects/{plot.project_slug}/plots/{plot.id} -> server/routes/projects.js; create or delete a project plot.
      await api.delete(`/projects/${plot.project_slug}/plots/${plot.id}`);
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Inventory</p>
          <h1>Plot Management</h1>
          <p>View and manage all plot inventory across your projects.</p>
        </div>
        <Link className="btn btn-primary" to="/admin/projects">
          <Plus size={17} /> Add New Plot
        </Link>
      </header>
      {error && <div className="alert alert-danger">{error}</div>}
      <section className="admin-table-card">
        <div className="admin-table-tools">
          <label className="table-search">
            <Search size={17} />
            <input
              aria-label="Search plots"
              placeholder="Search plot, project, or location"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Filter plots by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All availability</option>
            <option value="available">Available</option>
            <option value="booked">Booked</option>
            <option value="sold">Sold</option>
          </select>
        </div>
        <div className="table-responsive">
          <table className="table admin-table mb-0">
            <thead>
              <tr>
                <th>Plot</th>
                <th>Project / location</th>
                <th>Size</th>
                <th>Price</th>
                <th>Availability</th>
                <th>Updated</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((plot) => {
                const project = projectMap.get(plot.project_id);
                return (
                  <tr key={plot.id}>
                    <td>
                      <div className="plot-row-title">
                        {project?.cover_image ? (
                          <img src={assetUrl(project.cover_image)} alt="" />
                        ) : (
                          <span className="plot-thumb" />
                        )}
                        <div>
                          <strong>Plot {plot.plot_number}</strong>
                          <small>ID #{plot.id}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong>{plot.project_name}</strong>
                      <small>{plot.location}</small>
                    </td>
                    <td>{Number(plot.size_sqft).toLocaleString()} sq ft</td>
                    <td>৳ {Number(plot.price).toLocaleString()}</td>
                    <td>
                      <StatusBadge status={plot.status} />
                    </td>
                    <td>
                      {plot.updated_at
                        ? new Date(plot.updated_at).toLocaleDateString()
                        : "—"}
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link
                          aria-label="View plot project"
                          to={`/projects/${plot.project_slug}`}
                        >
                          <Eye size={16} />
                        </Link>
                        <Link
                          aria-label="Edit plot"
                          to={`/projects/${plot.project_slug}/plots/${plot.id}/edit`}
                        >
                          <Pencil size={16} />
                        </Link>
                        <button
                          aria-label="Delete plot"
                          onClick={() => remove(plot)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan="7">
                    <div className="admin-empty">
                      No plots match these filters.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="table-pagination">
          <span>
            Showing {rows.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
            {Math.min(page * PAGE_SIZE, visible.length)} of {visible.length}
          </span>
          <div>
            <button
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button
              disabled={page === pages}
              onClick={() => setPage(page + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
