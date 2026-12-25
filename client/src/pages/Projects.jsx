import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import api, { assetUrl } from "../api";
import { useLanguage } from "../context/LanguageContext";

const statusLabel = (status) =>
  status === "ongoing" ? "Active development" : status || "Project";

export default function Projects() {
  const { isBangla } = useLanguage();
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  useEffect(() => {
    api
      .get("/projects")
      .then((r) => setProjects(r.data))
      .catch(() => setProjects([]));
  }, []);

  const results = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return projects.filter((project) => {
      const matchText =
        `${project.name} ${project.location} ${project.developer_name || ""}`
          .toLowerCase()
          .includes(normalizedQuery);
      return (
        matchText &&
        (status === "all" || project.development_status === status)
      );
    });
  }, [projects, query, status]);

  const copy = isBangla
    ? {
        kicker: "RCPDL · নির্বাচিত প্রকল্প",
        title: (
          <>
            যেখানে ঠিকানার
            <br />
            <em>মূল্য থাকে।</em>
          </>
        ),
        intro:
          "সেরা লোকেশন, সুপরিকল্পিত নকশা ও দীর্ঘমেয়াদি সম্ভাবনায় গড়ে ওঠা আমাদের প্রকল্পগুলো দেখুন।",
        search: "প্রকল্প বা লোকেশন খুঁজুন",
        all: "সব প্রকল্প",
        active: "চলমান প্রকল্প",
        upcoming: "আসন্ন",
        completed: "সম্পন্ন",
        selected: "নির্বাচিত লোকেশন · বাংলাদেশ",
        empty:
          "আপনার অনুসন্ধানের সঙ্গে কোনো প্রকল্প মেলেনি। অন্য নাম বা লোকেশন দিয়ে চেষ্টা করুন।",
        request: "বিস্তারিত জানতে যোগাযোগ করুন",
        explore: "প্রকল্প দেখুন",
        development: "টি প্রকল্প দেখুন",
      }
    : {
        kicker: "RCPDL · Curated developments",
        title: (
          <>
            Places with a<br />
            <em>lasting address.</em>
          </>
        ),
        intro:
          "Explore our carefully considered land developments, shaped by strong locations, organized planning, and enduring potential.",
        search: "Search by project or location",
        all: "All developments",
        active: "Active developments",
        upcoming: "Upcoming",
        completed: "Completed",
        selected: "Selected locations · Bangladesh",
        empty:
          "No developments match your search. Try a different project name or location.",
        request: "Details on request",
        explore: "Explore project",
        development:
          results.length === 1
            ? "development to explore"
            : "developments to explore",
      };
  return (
    <section className="catalog-page">
      <header className="catalog-hero" data-no-translate>
        <div>
          <p className="catalog-kicker">{copy.kicker}</p>
          <h1>{copy.title}</h1>
        </div>
        <p>{copy.intro}</p>
      </header>
      <div className="catalog-toolbar" data-no-translate>
        <label className="catalog-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={copy.search}
            aria-label={copy.search}
          />
        </label>
        <div className="catalog-filter">
          <SlidersHorizontal size={16} />
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by development status"
          >
            <option value="all">{copy.all}</option>
            <option value="ongoing">{copy.active}</option>
            <option value="upcoming">{copy.upcoming}</option>
            <option value="completed">{copy.completed}</option>
          </select>
        </div>
      </div>
      <div className="catalog-summary" data-no-translate>
        <span>
          {results.length} {copy.development}
        </span>
        <span>{copy.selected}</span>
      </div>
      {results.length === 0 ? (
        <div className="catalog-empty" data-no-translate>
          {copy.empty}
        </div>
      ) : (
        <div className="catalog-grid">
          {results.map((project, index) => (
            <article className="catalog-card" key={project.id}>
              <Link
                to={`/projects/${project.slug}`}
                className="catalog-image"
                aria-label={`View ${project.name}`}
              >
                {project.cover_image ? (
                  <img
                    src={assetUrl(project.cover_image)}
                    alt={`${project.name} development`}
                  />
                ) : (
                  <div className="catalog-placeholder" />
                )}
                <span className="catalog-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="catalog-status">
                  {statusLabel(project.development_status)}
                </span>
              </Link>
              <div className="catalog-card-body">
                <div className="catalog-location">
                  <MapPin size={15} /> {project.location}
                </div>
                <h2>{project.name}</h2>
                <p>
                  {project.description ||
                    "A thoughtfully planned RCPDL development with long-term potential."}
                </p>
                <div className="catalog-card-footer">
                  <span
                    data-no-translate={
                      Number(project.total_area_acres) > 0 ? undefined : ""
                    }
                  >
                    {Number(project.total_area_acres) > 0
                      ? `${project.total_area_acres} acres`
                      : copy.request}
                  </span>
                  <Link
                    to={`/projects/${project.slug}`}
                    className="catalog-link"
                    data-no-translate
                  >
                    {copy.explore} <ArrowUpRight size={17} />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
