import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  MapPin,
  Ruler,
  Send,
} from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import api, { assetUrl, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";
import PlotStatusSelect from "../components/PlotStatusSelect";
import InquirySection from "../components/InquirySection";
import ProjectGallery from "../components/ProjectGallery";

const STAFF = ["sales", "content_admin", "sys_admin"];
const pick = (obj, keys) =>
  keys
    .map((key) => obj[key])
    .find((value) => value !== undefined && value !== null && value !== "") ??
  "—";
const money = (value) =>
  Number.isFinite(Number(value)) ? `৳ ${Number(value).toLocaleString()}` : "—";

export default function ProjectDetail() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isManager, isAgent } = useAuth();
  const canInquire = !isManager && !isAgent;
  const isStaff = !!user && (STAFF.includes(user.role) || isAgent || isManager);
  const [project, setProject] = useState(null);
  const [plots, setPlots] = useState([]);
  const [error, setError] = useState("");
  const [galleryNotice, setGalleryNotice] = useState("");
  const [selectedPlotId, setSelectedPlotId] = useState(
    () => searchParams.get("plot") || "",
  );

  useEffect(() => {
    const plotParam = searchParams.get("plot");
    if (plotParam) setSelectedPlotId(plotParam);
  }, [searchParams]);
  const load = useCallback(async () => {
    try {
      // API call: GET /api/projects/{slug} -> server/routes/projects.js; fetch the public project list or a project detail record.
      const { data } = await api.get(`/projects/${slug}`);
      const item = data.project ?? data;
      setProject(item);
      setPlots(data.plots ?? item.plots ?? []);
      setError("");
    } catch (err) {
      setError(errMsg(err));
    }
  }, [slug]);
  useEffect(() => {
    load();
  }, [load]);
  const enquire = (plot) => {
    setSelectedPlotId(plot.id);
    document
      .getElementById("enquiry")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const deleteProject = async () => {
    if (
      !window.confirm(
        "Delete this project and ALL its plots? This cannot be undone.",
      )
    )
      return;
    try {
      // API call: DELETE /api/projects/{slug} -> server/routes/projects.js; delete a project.
      await api.delete(`/projects/${slug}`);
      navigate("/projects");
    } catch (err) {
      alert(errMsg(err));
    }
  };
  const deletePlot = async (plot) => {
    if (!window.confirm("Delete this plot?")) return;
    try {
      // API call: DELETE /api/projects/{slug}/plots/{plot.id} -> server/routes/projects.js; create or delete a project plot.
      await api.delete(`/projects/${slug}/plots/${plot.id}`);
      load();
    } catch (err) {
      alert(errMsg(err));
    }
  };
  const uploadGallery = async (files) => {
    try {
      const form = new FormData();
      files.forEach((file) => form.append("gallery_images", file));
      // API call: PUT /api/projects/{slug} -> server/routes/manage.js; update project fields and gallery.
      await api.put(`/projects/${slug}`, form);
      await load();
      setGalleryNotice(`${files.length} photo${files.length === 1 ? "" : "s"} added to the gallery.`);
      window.setTimeout(() => setGalleryNotice(""), 3500);
      return { ok: true };
    } catch (err) {
      return { error: errMsg(err) };
    }
  };

  if (error)
    return (
      <div className="container py-4">
        <div className="alert alert-danger">{error}</div>
        <Link to="/projects" className="btn btn-outline-secondary">
          Back to projects
        </Link>
      </div>
    );
  if (!project) return <div className="container py-4">Loading…</div>;
  const requestInfo = () => {
    setSelectedPlotId("");
    document.getElementById("enquiry")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="project-detail-page">
      <Link to="/projects" className="project-back">
        <ArrowLeft size={16} /> All developments
      </Link>
      <header className="project-showcase">
        <div className="project-showcase-image">
          {project.cover_image ? (
            <img src={assetUrl(project.cover_image)} alt={project.name} />
          ) : (
            <div className="catalog-placeholder" />
          )}
          <div />
          <span>
            {project.development_status === "ongoing"
              ? "Active development"
              : project.development_status}
          </span>
        </div>
        <div className="project-showcase-copy">
          <p className="catalog-kicker">
            {project.developer_name || "RCPDL"} · Project profile
          </p>
          <h1>{project.name}</h1>
          {project.location && (
            <p className="project-showcase-location">
              <MapPin size={17} /> {project.location}
            </p>
          )}
          <p className="project-description">
            {project.description ||
              "A thoughtfully planned development designed for enduring value."}
          </p>
          <div className="project-actions">
            {canInquire && <button className="project-inquiry" onClick={requestInfo}>
              Request information <Send size={16} />
            </button>}
            <a href="#inventory" className="project-secondary">
              View inventory <ArrowUpRight size={16} />
            </a>
          </div>
          {isStaff && (
            <Link to="/admin/leads" className="project-admin-link">
              View leads
            </Link>
          )}
          {isManager && (
            <div className="project-admin-actions">
              <Link to={`/projects/${project.slug}/edit`}>Edit project</Link>
              <Link to={`/projects/${project.slug}/add-plot`}>Add plot</Link>
              <button onClick={deleteProject}>Delete project</button>
            </div>
          )}
        </div>
      </header>
      {galleryNotice && <div className="gallery-toast" role="status">{galleryNotice}</div>}
      <ProjectGallery project={project} onUpload={isManager ? uploadGallery : undefined} />
      <div className="project-facts">
        <div>
          <MapPin size={18} />
          <span>Location</span>
          <strong>{project.location || "On request"}</strong>
        </div>
        <div>
          <Building2 size={18} />
          <span>Development</span>
          <strong className="text-capitalize">
            {project.development_status || "Active"}
          </strong>
        </div>
        <div>
          <Ruler size={18} />
          <span>Land area</span>
          <strong>
            {Number(project.total_area_acres) > 0
              ? `${project.total_area_acres} acres`
              : "Details on request"}
          </strong>
        </div>
      </div>
      <section id="inventory" className="project-inventory">
        <div className="project-section-heading">
          <div>
            <p className="catalog-kicker">Project availability</p>
            <h2>
              Available inventory <small>({plots.length})</small>
            </h2>
          </div>
          <div>
            <p>
              Review current plot availability and send an enquiry directly to our
              sales team.
            </p>
            {isManager && (
              <Link
                to={`/projects/${project.slug}/add-plot`}
                className="btn btn-primary btn-sm mt-2"
              >
                Add plot to this project
              </Link>
            )}
          </div>
        </div>
        {plots.length === 0 ? (
          <div className="project-empty">
            Inventory details are currently being prepared. Contact our team for
            the latest availability.
          </div>
        ) : (
          <div className="table-responsive project-table-wrap">
            <table className="table table-hover align-middle">
              <thead>
                <tr>
                  <th>Plot</th>
                  <th>Size</th>
                  <th>Facing</th>
                  <th>Price</th>
                  <th>Possession</th>
                  <th>Images</th>
                  <th>Status</th>
                  <th></th>
                  {isManager && <th>Manage</th>}
                </tr>
              </thead>
              <tbody>
                {plots.map((plot) => (
                  <tr key={plot.id}>
                    <td>
                      {pick(plot, ["plot_number", "plot_no", "number", "name"])}
                    </td>
                    <td>
                      {pick(plot, ["size_sqft", "size", "area", "plot_size"])}
                    </td>
                    <td className="text-capitalize">
                      {pick(plot, ["facing"])}
                    </td>
                    <td>{money(pick(plot, ["price", "total_price"]))}</td>
                    <td>{pick(plot, ["possession_status", "possession"])}</td>
                    <td>
                      {plot.images?.length ? (
                        <div className="plot-image-preview" title={`${plot.images.length} plot image(s)`}>
                          <img src={assetUrl(plot.images[0].image_path)} alt={`Plot ${plot.plot_number}`} />
                          {plot.images.length > 1 && <span>+{plot.images.length - 1}</span>}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <StatusBadge status={plot.status} />
                    </td>
                    {canInquire && <td>
                      {plot.status !== "sold" && (
                        <button
                          className="btn btn-sm btn-outline-success"
                          onClick={() => enquire(plot)}
                        >
                          Enquire
                        </button>
                      )}
                    </td>}
                    {isManager && (
                      <td>
                        <div className="d-flex gap-2 align-items-center">
                          <PlotStatusSelect plot={plot} onChanged={load} />
                          <Link
                            to={`/projects/${project.slug}/plots/${plot.id}/edit`}
                            className="btn btn-sm btn-outline-primary"
                          >
                            Edit
                          </Link>
                          <button
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => deletePlot(plot)}
                          >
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
      </section>
      {canInquire && <InquirySection
        id="enquiry"
        project={project}
        plots={plots}
        selectedPlotId={selectedPlotId}
        eyebrowEn="Speak with our team"
        eyebrowBn="আমাদের দলের সাথে কথা বলুন"
      />}
    </section>
  );
}
