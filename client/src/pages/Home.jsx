import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Banknote, MapPin, Ruler, Search, X } from "lucide-react";
import api, { assetUrl } from "../api";

export default function Home() {
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState({
    location: "",
    minSize: "",
    maxPrice: "",
  });
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([
      api.get("/projects"),
    ])
      .then(([projectResponse]) => {
        setProjects(projectResponse.data);
      })
      .catch(() => {});
  }, []);

  const featuredProjects = useMemo(() => {
    const featured = projects.filter((project) => project.is_featured);
    return (featured.length ? featured : projects).slice(0, 3);
  }, [projects]);
  const heroImage = assetUrl(
    projects.find((project) => project.cover_image)?.cover_image,
  );
  const submitSearch = (event) => {
    event.preventDefault();
    const query = new URLSearchParams();
    const location = search.location.trim();
    const minSize = search.minSize.trim();
    const maxPrice = search.maxPrice.trim();
    if (location) query.set("location", location);
    if (minSize) query.set("minSize", minSize);
    if (maxPrice) query.set("maxPrice", maxPrice);
    navigate(`/plots${query.toString() ? `?${query}` : ""}`);
  };
  const hasSearchFilters = Object.values(search).some((value) => value.trim());
  const clearSearch = () =>
    setSearch({ location: "", minSize: "", maxPrice: "" });

  return (
    <>
      <section
        className="luxury-hero"
        style={heroImage ? { backgroundImage: `url(${heroImage})` } : undefined}
      >
        <div className="luxury-hero-content">
          <p className="eyebrow text-gold">RCPDL · Real estate developments</p>
          <h1>
            Find the Perfect Plot.
            <br />
            Build Your Future.
          </h1>
          <p className="hero-copy">
            Discover premium residential and commercial plots in strategically
            located developments.
          </p>
          <form className="plot-search" onSubmit={submitSearch}>
            <label className="search-field">
              <MapPin aria-hidden="true" size={18} />
              <span>
                <b>Location</b>
                <input
                  value={search.location}
                  onChange={(e) =>
                    setSearch({ ...search, location: e.target.value })
                  }
                  placeholder="Any location"
                />
              </span>
            </label>
            <label className="search-field">
              <Ruler aria-hidden="true" size={18} />
              <span>
                <b>Minimum size</b>
                <input
                  type="number"
                  min="0"
                  value={search.minSize}
                  onChange={(e) =>
                    setSearch({ ...search, minSize: e.target.value })
                  }
                  placeholder="Sq ft"
                />
              </span>
            </label>
            <label className="search-field">
              <Banknote aria-hidden="true" size={18} />
              <span>
                <b>Maximum budget</b>
                <input
                  type="number"
                  min="0"
                  value={search.maxPrice}
                  onChange={(e) =>
                    setSearch({ ...search, maxPrice: e.target.value })
                  }
                  placeholder="BDT"
                />
              </span>
            </label>
            {hasSearchFilters && (
              <button
                className="search-clear"
                type="button"
                onClick={clearSearch}
              >
                <X size={15} aria-hidden="true" /> Clear
              </button>
            )}
            <button className="search-submit" type="submit">
              <Search size={18} aria-hidden="true" /> Find plots
            </button>
          </form>
        </div>
      </section>

      <section className="section-space">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Handpicked developments</p>
            <h2>Featured projects</h2>
          </div>
          <Link to="/projects" className="text-link">
            View all projects →
          </Link>
        </div>
        <div className="row g-4">
          {featuredProjects.map((project) => (
            <div className="col-md-6 col-lg-4" key={project.id}>
              <article className="plot-card h-100">
                {project.cover_image ? (
                    <img
                      src={assetUrl(project.cover_image)}
                      alt={`${project.name} development`}
                    />
                ) : (
                  <div className="plot-card-placeholder" />
                )}
                <div className="plot-card-body">
                  <p className="eyebrow mb-1">{project.location}</p>
                  <h3>{project.name}</h3>
                  <p>{project.description || "Explore this RCPDL development and its available plots."}</p>
                  <div className="plot-card-footer">
                    <strong>{project.available_plots || 0} available plots</strong>
                    <Link to={`/projects/${project.slug}`} className="text-link">
                      Explore →
                    </Link>
                  </div>
                </div>
              </article>
            </div>
          ))}
          {!featuredProjects.length && (
            <p className="text-muted">
              No featured projects have been added yet.
            </p>
          )}
        </div>
      </section>

      <section id="locations" className="section-space pt-0">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Where we build</p>
            <h2>Explore by location</h2>
          </div>
          <Link to="/projects" className="text-link">
            Our developments →
          </Link>
        </div>
        <div className="row g-4">
          {projects.slice(0, 3).map((project) => (
            <div className="col-md-4" key={project.id}>
              <Link className="location-card" to={`/projects/${project.slug}`}>
                {project.cover_image ? (
                  <img src={assetUrl(project.cover_image)} alt="" />
                ) : (
                  <div className="plot-card-placeholder" />
                )}
                <span>
                  <small>{project.available_plots} available plots</small>
                  <strong>{project.location}</strong>
                </span>
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="section-space pt-0">
        <div className="master-plan">
          <div>
            <p className="eyebrow text-gold">Plan with confidence</p>
            <h2>Every plot, clearly presented.</h2>
            <p>
              Explore available inventory by development, compare plot details,
              and send an inquiry directly to our team.
            </p>
            <Link className="btn btn-outline-light" to="/plots">
              Explore available plots
            </Link>
          </div>
          <div className="master-plan-grid" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </div>
      </section>

      <section className="section-space pt-0">
        <div className="text-center mx-auto feature-intro">
          <p className="eyebrow">The RCPDL standard</p>
          <h2>Built on clarity and care</h2>
        </div>
        <div className="row g-4 mt-1">
          {[
            [
              "01",
              "Verified Land Information",
              "Clear, dependable details to help you make a confident decision.",
            ],
            [
              "02",
              "Strategic Locations",
              "Thoughtfully selected developments with lasting potential.",
            ],
            [
              "03",
              "Transparent Documentation",
              "A straightforward process from enquiry to ownership.",
            ],
            [
              "04",
              "Dedicated Customer Support",
              "Guidance from a responsive team at every step.",
            ],
          ].map(([number, title, description]) => (
            <div className="col-sm-6 col-lg-3" key={number}>
              <article className="feature-card">
                <span>{number}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
