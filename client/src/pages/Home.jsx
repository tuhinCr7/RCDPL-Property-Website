import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Landmark,
  MapPin,
  Ruler,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import api, { assetUrl } from "../api";
import { useLanguage } from "../context/LanguageContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";

const toKatha = (sqft) =>
  Number.isFinite(Number(sqft)) && Number(sqft) > 0
    ? (Number(sqft) / 720).toFixed(2)
    : null;

const formatPrice = (value) =>
  Number.isFinite(Number(value)) && Number(value) > 0
    ? `৳ ${Number(value).toLocaleString()}`
    : null;

const statusLabel = (status, isBangla) => {
  if (isBangla) {
    if (status === "ongoing") return "চলমান প্রকল্প";
    if (status === "upcoming") return "আসন্ন প্রকল্প";
    if (status === "completed") return "সম্পন্ন প্রকল্প";
    return status || "প্রকল্প";
  }
  if (status === "ongoing") return "Ongoing";
  if (status === "upcoming") return "Upcoming";
  if (status === "completed") return "Completed";
  return status || "Development";
};

export default function Home() {
  const { isBangla } = useLanguage();
  const { settings } = useSiteSettings();
  const { isManager, isAgent } = useAuth();
  const canInquire = !isManager && !isAgent;
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [plots, setPlots] = useState([]);
  const [galleryItems, setGalleryItems] = useState([]);
  const [galleryFilter, setGalleryFilter] = useState("all");
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [search, setSearch] = useState({
    location: "",
    minSize: "",
    maxPrice: "",
  });

  useEffect(() => {
    let active = true;

    Promise.all([
      // API call: GET /api/projects -> server/routes/projects.js; fetch the public project list or a project detail record.
      api.get("/projects"),
      // API call: GET /api/plots -> server/routes/plots.js; search and filter plot inventory.
      api.get("/plots", { params: { status: "available" } }),
    ])
      .then(async ([projectRes, plotRes]) => {
        if (!active) return;
        const projList = Array.isArray(projectRes.data) ? projectRes.data : [];
        const plotList = Array.isArray(plotRes.data) ? plotRes.data : [];
        setProjects(projList);
        setPlots(plotList);

        // Fetch uploaded gallery images for each project using existing detail endpoint
        const details = await Promise.allSettled(
          // API call: GET /api/projects/{p.slug} -> server/routes/projects.js; fetch the public project list or a project detail record.
          projList.map((p) => api.get(`/projects/${p.slug}`)),
        );
        if (!active) return;
        const collected = [];
        const plotImageMap = new Map();

        details.forEach((result) => {
          if (result.status !== "fulfilled") return;
          const proj = result.value.data;
          (proj.images || []).forEach((img) => {
            collected.push({
              id: `proj-${img.id}`,
              src: assetUrl(img.image_path),
              title: proj.name,
              location: proj.location,
              projectSlug: proj.slug,
            });
          });
          (proj.plots || []).forEach((pl) => {
            if (pl.images?.length) {
              plotImageMap.set(pl.id, assetUrl(pl.images[0].image_path));
              collected.push({
                id: `plot-${pl.images[0].id}`,
                src: assetUrl(pl.images[0].image_path),
                title: `${proj.name} · Plot ${pl.plot_number}`,
                location: proj.location,
                projectSlug: proj.slug,
              });
            }
          });
        });

        // Fallback to project cover photos only if no uploaded gallery items exist
        if (!collected.length) {
          projList.forEach((proj) => {
            if (proj.cover_image) {
              collected.push({
                id: `cover-${proj.id}`,
                src: assetUrl(proj.cover_image),
                title: proj.name,
                location: proj.location,
                projectSlug: proj.slug,
              });
            }
          });
        }

        setGalleryItems(collected);
        if (plotImageMap.size) {
          setPlots((current) =>
            current.map((pl) => ({
              ...pl,
              image_url: plotImageMap.get(pl.id) || pl.image_url,
            })),
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const projectsById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );

  const featuredProjects = useMemo(() => {
    const featured = projects.filter((p) => p.is_featured);
    return (featured.length ? featured : projects).slice(0, 4);
  }, [projects]);

  const heroImage = useMemo(() => {
    if (settings.hero.coverImage) return assetUrl(settings.hero.coverImage);
    const preferred =
      projects.find((p) => p.slug === "rc-rivery-village" && p.cover_image) ||
      projects.find((p) => p.cover_image);
    return preferred ? assetUrl(preferred.cover_image) : "";
  }, [projects, settings.hero.coverImage]);

  const aboutImage = useMemo(() => {
    if (settings.about.image) return assetUrl(settings.about.image);
    const secondary = projects.find((p) => p.slug === "rc-maya-kanon" && p.cover_image)
      || projects.find((p) => p.cover_image);
    return secondary ? assetUrl(secondary.cover_image) : "/project-images/rc-property.avif";
  }, [projects, settings.about.image]);

  const combinedGallery = useMemo(() => {
    if (!settings.gallerySection.featuredImage) return galleryItems;
    return [
      {
        id: "custom-featured",
        src: assetUrl(settings.gallerySection.featuredImage),
        title: settings.gallerySection.featuredTitle || "RCPDL Featured View",
        location: settings.gallerySection.featuredLocation || "",
        projectSlug: "__custom__",
      },
      ...galleryItems,
    ];
  }, [galleryItems, settings.gallerySection.featuredImage, settings.gallerySection.featuredTitle, settings.gallerySection.featuredLocation]);

  const filteredGallery = useMemo(() => {
    if (galleryFilter === "all") return combinedGallery;
    return combinedGallery.filter((item) => item.projectSlug === galleryFilter);
  }, [combinedGallery, galleryFilter]);

  const galleryProjects = useMemo(() => {
    const slugs = new Set(galleryItems.map((i) => i.projectSlug));
    return projects.filter((p) => slugs.has(p.slug));
  }, [galleryItems, projects]);

  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight") {
        setLightboxIndex((i) => (i + 1) % filteredGallery.length);
      }
      if (e.key === "ArrowLeft") {
        setLightboxIndex((i) => (i - 1 + filteredGallery.length) % filteredGallery.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIndex, filteredGallery.length]);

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
  const hasSearchFilters = Object.values(search).some((v) => v.trim());
  const clearSearch = () =>
    setSearch({ location: "", minSize: "", maxPrice: "" });

  const pick = (section, key) =>
    isBangla ? section[`${key}Bn`] || section[`${key}En`] : section[`${key}En`];

  const copy = {
    eyebrow: pick(settings.hero, "eyebrow"),
    heroTitle: pick(settings.hero, "title"),
    heroDesc: pick(settings.hero, "subtitle"),
    ctaProjects: pick(settings.hero, "primaryCta"),
    ctaProjectsLink: settings.hero.primaryCtaLink || "/projects",
    ctaPlots: pick(settings.hero, "secondaryCta"),
    ctaPlotsLink: settings.hero.secondaryCtaLink || "/plots",
    searchEyebrow: pick(settings.search, "eyebrow"),
    locLabel: pick(settings.search, "locationLabel"),
    locPlaceholder: pick(settings.search, "locationPlaceholder"),
    sizeLabel: pick(settings.search, "sizeLabel"),
    sizePlaceholder: isBangla ? "বর্গফুট (Sq ft)" : "Sq ft",
    budgetLabel: pick(settings.search, "budgetLabel"),
    budgetPlaceholder: "BDT",
    clear: isBangla ? "মুছুন" : "Clear",
    findBtn: pick(settings.search, "button"),
    aboutEyebrow: pick(settings.about, "eyebrow"),
    aboutTitle: pick(settings.about, "title"),
    aboutBody: pick(settings.about, "body"),
    aboutTagline: pick(settings.about, "tagline"),
    aboutCta: pick(settings.about, "cta"),
    aboutCtaLink: settings.about.ctaLink || "/projects",
    projEyebrow: pick(settings.projectsSection, "eyebrow"),
    projTitle: pick(settings.projectsSection, "title"),
    projDesc: pick(settings.projectsSection, "subtitle"),
    viewAllProjects: pick(settings.projectsSection, "viewAll"),
    exploreProject: isBangla ? "প্রকল্প দেখুন" : "Explore Project",
    availSuffix: isBangla ? "টি উপলব্ধ প্লট" : "available plots",
    plotsEyebrow: pick(settings.plotsSection, "eyebrow"),
    plotsTitle: pick(settings.plotsSection, "title"),
    plotsDesc: pick(settings.plotsSection, "subtitle"),
    kathaUnit: isBangla ? "কাঠা" : "Katha",
    sqftUnit: isBangla ? "বর্গফুট" : "sq ft",
    viewDetails: isBangla ? "বিস্তারিত দেখুন" : "View Details",
    exploreAllPlots: pick(settings.plotsSection, "cta"),
    noPlots: isBangla
      ? "এই মুহূর্তে কোনো উপলব্ধ প্লট তালিকাভুক্ত নেই। সর্বশেষ তথ্যের জন্য যোগাযোগ করুন।"
      : "No plots are currently listed as available. Reach out to our team for upcoming releases.",
    whyEyebrow: pick(settings.whySection, "eyebrow"),
    whyTitle: pick(settings.whySection, "title"),
    whyItems: (settings.whySection.items || []).map((item) => [
      item.number,
      isBangla ? item.titleBn || item.titleEn : item.titleEn,
      isBangla ? item.descBn || item.descEn : item.descEn,
    ]),
    galEyebrow: pick(settings.gallerySection, "eyebrow"),
    galTitle: pick(settings.gallerySection, "title"),
    galDesc: pick(settings.gallerySection, "subtitle"),
    allFilter: isBangla ? "সব ছবি" : "All Photos",
    exploreGallery: pick(settings.gallerySection, "cta"),
    ctaEyebrow: pick(settings.ctaBanner, "eyebrow"),
    ctaTitle: pick(settings.ctaBanner, "title"),
    ctaDesc: pick(settings.ctaBanner, "subtitle"),
    ctaPrimary: pick(settings.ctaBanner, "primaryCta"),
    ctaPrimaryLink: settings.ctaBanner.primaryCtaLink || "/projects",
    ctaSubmit: pick(settings.ctaBanner, "secondaryCta"),
    ctaSubmitLink: settings.ctaBanner.secondaryCtaLink || "/contact",
  };

  const whyIcons = [Compass, MapPin, Landmark, Users];

  return (
    <div className="rc-home">
      {/* 1. HERO SECTION */}
      <section
        className="rc-hero"
        style={heroImage ? { backgroundImage: `url(${heroImage})` } : undefined}
      >
        <div className="rc-hero-overlay" />
        <div className="container rc-hero-inner">
          <p className="rc-hero-eyebrow">{copy.eyebrow}</p>
          <h1>{copy.heroTitle}</h1>
          <p className="rc-hero-sub">{copy.heroDesc}</p>
          <div className="rc-hero-actions">
            <Link to={copy.ctaProjectsLink} className="rc-btn-primary">
              {copy.ctaProjects} <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link to={copy.ctaPlotsLink} className="rc-btn-ghost">
              {copy.ctaPlots}
            </Link>
          </div>
        </div>
        <a
          href="#property-search"
          className="rc-scroll-cue"
          aria-label="Scroll to property search"
        >
          <ChevronDown size={20} aria-hidden="true" />
        </a>
      </section>

      {/* 2. PROPERTY DISCOVERY / SEARCH */}
      <section id="property-search" className="rc-search-band">
        <div className="container">
          <div className="rc-search-panel">
            <span className="rc-search-eyebrow">{copy.searchEyebrow}</span>
            <form className="rc-search-form" onSubmit={submitSearch}>
              <label className="rc-search-field">
                <MapPin size={18} aria-hidden="true" />
                <span>
                  <b>{copy.locLabel}</b>
                  <input
                    value={search.location}
                    onChange={(e) =>
                      setSearch({ ...search, location: e.target.value })
                    }
                    placeholder={copy.locPlaceholder}
                  />
                </span>
              </label>
              <label className="rc-search-field">
                <Ruler size={18} aria-hidden="true" />
                <span>
                  <b>{copy.sizeLabel}</b>
                  <input
                    type="number"
                    min="0"
                    value={search.minSize}
                    onChange={(e) =>
                      setSearch({ ...search, minSize: e.target.value })
                    }
                    placeholder={copy.sizePlaceholder}
                  />
                </span>
              </label>
              <label className="rc-search-field">
                <Banknote size={18} aria-hidden="true" />
                <span>
                  <b>{copy.budgetLabel}</b>
                  <input
                    type="number"
                    min="0"
                    value={search.maxPrice}
                    onChange={(e) =>
                      setSearch({ ...search, maxPrice: e.target.value })
                    }
                    placeholder={copy.budgetPlaceholder}
                  />
                </span>
              </label>
              {hasSearchFilters && (
                <button
                  type="button"
                  className="rc-search-clear"
                  onClick={clearSearch}
                >
                  <X size={15} aria-hidden="true" /> {copy.clear}
                </button>
              )}
              <button type="submit" className="rc-search-btn">
                <Search size={17} aria-hidden="true" /> {copy.findBtn}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 3. ABOUT RCPDL */}
      <section id="about" className="rc-section">
        <div className="container">
          <div className="rc-about-grid">
            <div className="rc-about-media">
              <img
                src={aboutImage}
                alt="RC Property Development Ltd. residential project"
                loading="lazy"
              />
              <span className="rc-about-frame" aria-hidden="true" />
            </div>
            <div className="rc-about-copy">
              <p className="rc-eyebrow">{copy.aboutEyebrow}</p>
              <h2>{copy.aboutTitle}</h2>
              <p>{copy.aboutBody}</p>
              <div className="rc-about-meta">
                <ShieldCheck size={18} aria-hidden="true" />
                <span>{copy.aboutTagline}</span>
              </div>
              <Link to={copy.aboutCtaLink} className="rc-btn-outline-green">
                {copy.aboutCta} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. FEATURED PROJECTS */}
      <section id="locations" className="rc-section rc-section-ivory">
        <div className="container">
          <div className="rc-section-head">
            <div>
              <p className="rc-eyebrow">{copy.projEyebrow}</p>
              <h2>{copy.projTitle}</h2>
              <p className="rc-section-sub">{copy.projDesc}</p>
            </div>
            <Link to="/projects" className="rc-link-arrow">
              {copy.viewAllProjects} <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>

          <div className="rc-projects-grid">
            {featuredProjects.map((project) => (
              <article className="rc-proj-card" key={project.id}>
                <Link
                  to={`/projects/${project.slug}`}
                  className="rc-proj-media"
                  aria-label={project.name}
                >
                  {project.cover_image ? (
                    <img
                      src={assetUrl(project.cover_image)}
                      alt={`${project.name} — ${project.location}`}
                      loading="lazy"
                    />
                  ) : (
                    <div className="rc-media-placeholder" />
                  )}
                  <span className="rc-proj-status">
                    {statusLabel(project.development_status, isBangla)}
                  </span>
                </Link>
                <div className="rc-proj-body">
                  <p className="rc-proj-loc">
                    <MapPin size={14} aria-hidden="true" /> {project.location}
                  </p>
                  <h3>{project.name}</h3>
                  <p className="rc-proj-desc">
                    {project.description ||
                      (isBangla
                        ? "সুপরিকল্পিত আবাসিক ও বিনিয়োগবান্ধব প্রকল্প।"
                        : "A thoughtfully planned RCPDL development designed for lasting value.")}
                  </p>
                  <div className="rc-proj-foot">
                    <span>
                      <strong>{project.available_plots || 0}</strong> {copy.availSuffix}
                    </span>
                    <Link to={`/projects/${project.slug}`} className="rc-link-arrow">
                      {copy.exploreProject} <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. AVAILABLE PLOTS */}
      <section id="available-plots" className="rc-section">
        <div className="container">
          <div className="rc-section-head">
            <div>
              <p className="rc-eyebrow">{copy.plotsEyebrow}</p>
              <h2>{copy.plotsTitle}</h2>
              <p className="rc-section-sub">{copy.plotsDesc}</p>
            </div>
            <Link to="/plots" className="rc-link-arrow">
              {copy.exploreAllPlots} <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>

          {plots.length === 0 ? (
            <div className="rc-empty-box">
              <p>{copy.noPlots}</p>
              {canInquire && <Link to="/contact" className="rc-btn-outline-green">
                {copy.ctaSubmit}
              </Link>}
            </div>
          ) : (
            <>
              <div className="rc-plots-grid">
                {plots.slice(0, 6).map((plot) => {
                  const project = projectsById.get(plot.project_id);
                  const thumb =
                    plot.image_url ||
                    (project?.cover_image ? assetUrl(project.cover_image) : "");
                  const kathaValue = toKatha(plot.size_sqft);
                  const priceLabel = formatPrice(plot.price);
                  return (
                    <article className="rc-plot-card" key={plot.id}>
                      <div className="rc-plot-media">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={`${plot.project_name} Plot ${plot.plot_number}`}
                            loading="lazy"
                          />
                        ) : (
                          <div className="rc-media-placeholder" />
                        )}
                        <div className="rc-plot-badge">
                          <StatusBadge status={plot.status} />
                        </div>
                      </div>
                      <div className="rc-plot-body">
                        <p className="rc-proj-loc">
                          <MapPin size={14} aria-hidden="true" /> {plot.location}
                        </p>
                        <h3>
                          {isBangla ? "প্লট" : "Plot"} {plot.plot_number}
                          <small> · {plot.project_name}</small>
                        </h3>
                        <dl className="rc-plot-specs">
                          <div>
                            <dt>{isBangla ? "আকার" : "Size"}</dt>
                            <dd>
                              {kathaValue ? `${kathaValue} ${copy.kathaUnit}` : "—"}
                              {plot.size_sqft ? (
                                <span> ({Number(plot.size_sqft).toLocaleString()} {copy.sqftUnit})</span>
                              ) : null}
                            </dd>
                          </div>
                          <div>
                            <dt>{isBangla ? "দিক" : "Facing"}</dt>
                            <dd className="text-capitalize">{plot.facing || "—"}</dd>
                          </div>
                          <div>
                            <dt>{isBangla ? "মূল্য" : "Price"}</dt>
                            <dd className="rc-plot-price">{priceLabel || "—"}</dd>
                          </div>
                        </dl>
                        <Link
                          to={canInquire ? `/projects/${plot.project_slug}?plot=${plot.id}#enquiry` : `/projects/${plot.project_slug}`}
                          className="rc-plot-cta"
                        >
                          {copy.viewDetails} <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="text-center mt-5">
                <Link to="/plots" className="rc-btn-primary">
                  {copy.exploreAllPlots} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 6. WHY CHOOSE RCPDL */}
      <section className="rc-section rc-section-ivory">
        <div className="container">
          <div className="rc-why-head">
            <p className="rc-eyebrow">{copy.whyEyebrow}</p>
            <h2>{copy.whyTitle}</h2>
          </div>
          <div className="rc-why-grid">
            {copy.whyItems.map(([num, title, desc], idx) => {
              const Icon = whyIcons[idx];
              return (
                <article className="rc-why-card" key={num}>
                  <div className="rc-why-top">
                    <span>{num}</span>
                    <Icon size={22} strokeWidth={1.6} aria-hidden="true" />
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. EDITORIAL GALLERY */}
      {combinedGallery.length > 0 && (
        <section id="gallery" className="rc-section">
          <div className="container">
            <div className="rc-section-head">
              <div>
                <p className="rc-eyebrow">{copy.galEyebrow}</p>
                <h2>{copy.galTitle}</h2>
                <p className="rc-section-sub">{copy.galDesc}</p>
              </div>
              <Link to="/projects" className="rc-link-arrow">
                {copy.exploreGallery} <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>

            {galleryProjects.length > 1 && (
              <div className="rc-gal-filters" role="tablist" aria-label="Filter gallery by project">
                <button
                  type="button"
                  role="tab"
                  aria-selected={galleryFilter === "all"}
                  className={galleryFilter === "all" ? "is-active" : ""}
                  onClick={() => setGalleryFilter("all")}
                >
                  {copy.allFilter}
                </button>
                {galleryProjects.map((p) => (
                  <button
                    type="button"
                    role="tab"
                    key={p.id}
                    aria-selected={galleryFilter === p.slug}
                    className={galleryFilter === p.slug ? "is-active" : ""}
                    onClick={() => setGalleryFilter(p.slug)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}

            <div className="rc-gal-grid">
              {filteredGallery.slice(0, 5).map((item, index) => (
                <button
                  type="button"
                  key={item.id}
                  className={`rc-gal-tile ${index === 0 ? "rc-gal-featured" : ""}`}
                  onClick={() => setLightboxIndex(index)}
                  aria-label={`View ${item.title}`}
                >
                  <img src={item.src} alt={`${item.title} — ${item.location}`} loading="lazy" />
                  <span className="rc-gal-caption">
                    <strong>{item.title}</strong>
                    <small>{item.location}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. INQUIRY / CONTACT CTA */}
      <section className="rc-cta-banner">
        <div className="container rc-cta-inner">
          <div>
            <p className="rc-hero-eyebrow">{copy.ctaEyebrow}</p>
            <h2>{copy.ctaTitle}</h2>
            <p>{copy.ctaDesc}</p>
          </div>
          <div className="rc-cta-actions">
            <Link to={copy.ctaPrimaryLink} className="rc-btn-ghost">
              {copy.ctaPrimary}
            </Link>
            {canInquire && <Link to={copy.ctaSubmitLink} className="rc-btn-gold">
              {copy.ctaSubmit} <ArrowRight size={16} aria-hidden="true" />
            </Link>}
          </div>
        </div>
      </section>

      {/* Lightbox */}
      {lightboxIndex !== null && filteredGallery[lightboxIndex] && (
        <div
          className="rc-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={filteredGallery[lightboxIndex].title}
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            className="rc-lb-close"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close image preview"
          >
            <X size={22} />
          </button>
          {filteredGallery.length > 1 && (
            <button
              type="button"
              className="rc-lb-nav rc-lb-prev"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((i) => (i - 1 + filteredGallery.length) % filteredGallery.length);
              }}
              aria-label="Previous image"
            >
              <ChevronLeft size={26} />
            </button>
          )}
          <figure className="rc-lb-figure" onClick={(e) => e.stopPropagation()}>
            <img
              src={filteredGallery[lightboxIndex].src}
              alt={filteredGallery[lightboxIndex].title}
            />
            <figcaption>
              <strong>{filteredGallery[lightboxIndex].title}</strong>
              <span>{filteredGallery[lightboxIndex].location}</span>
            </figcaption>
          </figure>
          {filteredGallery.length > 1 && (
            <button
              type="button"
              className="rc-lb-nav rc-lb-next"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((i) => (i + 1) % filteredGallery.length);
              }}
              aria-label="Next image"
            >
              <ChevronRight size={26} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
