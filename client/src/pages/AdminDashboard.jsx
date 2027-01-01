import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";

export default function AdminDashboard() {
  const [summary, setSummary] = useState({
    projects: [],
    plots: [],
    leads: [],
    rankings: [],
  });
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      // API call: GET /api/projects -> server/routes/projects.js; fetch the public project list.
      api.get("/projects"),
      // API call: GET /api/plots -> server/routes/plots.js; fetch plot inventory for dashboard totals.
      api.get("/plots"),
      // API call: GET /api/leads -> server/routes/leads/staff.js; fetch inquiry totals (staff-only endpoint).
      api.get("/leads"),
      api.get("/admin/agent-rankings"),
    ])
      .then(([projects, plots, leads, rankings]) =>
        setSummary({
          projects: projects.data,
          plots: plots.data,
          leads: leads.data,
          rankings: rankings.data,
        }),
      )
      .catch(() => setError("Unable to load the dashboard summary."));
  }, []);

  const available = summary.plots.filter(
    (plot) => plot.status === "available",
  ).length;
  const newLeads = summary.leads.filter((lead) => lead.status === "new").length;

  return (
    <section className="admin-shell">
      <p className="eyebrow">RCPDL administration</p>
      <div className="d-flex flex-wrap justify-content-between gap-3 align-items-end mb-4">
        <div>
          <h2 className="mb-1">Dashboard</h2>
          <p className="text-muted mb-0">
            Manage projects, plot inventory, and customer inquiries.
          </p>
        </div>
        <Link to="/projects/add" className="btn btn-primary">
          Add Project
        </Link>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="row g-3 mb-5">
        {[
          ["Projects", summary.projects.length, "View projects", "/projects"],
          [
            "Total plots",
            summary.plots.length,
            "View all plots",
            "/plots?status=all",
          ],
          [
            "Available plots",
            available,
            "Manage inventory",
            "/plots?status=available",
          ],
          ["New inquiries", newLeads, "View leads", "/admin/leads"],
        ].map(([label, value, action, to]) => (
          <div className="col-6 col-lg-3" key={label}>
            <article className="admin-stat h-100">
              <span>{label}</span>
              <strong>{value}</strong>
              <Link to={to}>{action} →</Link>
            </article>
          </div>
        ))}
      </div>
      <div className="row g-4">
        <div className="col-12">
          <div className="admin-panel">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
              <div><p className="eyebrow">Agent performance</p><h3 className="mb-1">Agent rankings</h3>
                <p className="text-muted mb-0">Official positions require five verified reviews; eligible agents use a Bayesian average.</p></div>
              <Link to="/admin/performance" className="btn btn-outline-primary">Full performance</Link>
            </div>
            <div className="table-responsive"><table className="table align-middle mb-0">
              <thead><tr><th>Rank</th><th>Agent</th><th>Bayesian rating</th><th>Customer reviews</th><th>Contacted</th><th>Converted</th></tr></thead>
              <tbody>{summary.rankings.length ? summary.rankings.slice(0, 10).map((agent) => <tr key={agent.id}>
                <td>{agent.eligible ? <strong>#{agent.leaderboard_position}</strong> : <span className="text-muted">Not eligible</span>}</td>
                <td><Link to={`/admin/agents/${agent.id}`}>{agent.username}</Link></td>
                <td>{Number(agent.bayesian_rating || 0).toFixed(2)} / 5</td>
                <td>{agent.eligible ? `${agent.review_count} verified reviews` : `${agent.review_count} / 5 minimum`}</td>
                <td>{agent.contacted_inquiries}</td>
                <td>{agent.converted_inquiries}</td>
              </tr>) : <tr><td colSpan="6" className="text-muted">No agents to rank yet.</td></tr>}</tbody>
            </table></div>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="admin-panel h-100">
            <p className="eyebrow">Quick actions</p>
            <h3>Property management</h3>
            <p>
              Create projects, view the full plot inventory, or review customer
              inquiries without navigating through public pages.
            </p>
            <div className="d-flex flex-wrap gap-2">
              <Link to="/projects/add" className="btn btn-primary">
                Add Project
              </Link>
              <Link to="/plots?status=all" className="btn btn-outline-primary">
                View All Plots
              </Link>
              <Link to="/admin/leads" className="btn btn-outline-primary">
                View Inquiries
              </Link>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="admin-panel h-100">
            <p className="eyebrow">Current inventory</p>
            <h3>Latest projects</h3>
            {summary.projects.length ? (
              <ul className="admin-project-list">
                {summary.projects.slice(0, 4).map((project) => (
                  <li key={project.id}>
                    <Link to={`/projects/${project.slug}`}>{project.name}</Link>
                    <span>{project.available_plots} plots available</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted mb-0">
                No projects have been added yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
