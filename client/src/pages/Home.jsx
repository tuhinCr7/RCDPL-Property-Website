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
      api.get("/projects"),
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
    const preferred =
      projects.find((p) => p.slug === "rc-rivery-village" && p.cover_image) ||
      projects.find((p) => p.cover_image);
    return preferred ? assetUrl(preferred.cover_image) : "";
  }, [projects]);

  const aboutImage = useMemo(() => {
    const secondary = projects.find((p) => p.slug === "rc-maya-kanon" && p.cover_image)
      || projects.find((p) => p.cover_image);
    return secondary ? assetUrl(secondary.cover_image) : "/project-images/rc-property.avif";
  }, [projects]);

  const filteredGallery = useMemo(() => {
    if (galleryFilter === "all") return galleryItems;
    return galleryItems.filter((item) => item.projectSlug === galleryFilter);
  }, [galleryItems, galleryFilter]);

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

  const copy = isBangla
    ? {
        eyebrow: "RC PROPERTY DEVELOPMENT LTD.",
        heroTitle: "উন্নত জনপদ গড়ে তোলা। দীর্ঘস্থায়ী মূল্য সৃষ্টি।",
        heroDesc:
          "আগামী প্রজন্মের জন্য সুপরিকল্পিত আবাসিক প্রকল্প এবং প্রিমিয়াম জমির সুযোগ আবিষ্কার করুন।",
        ctaProjects: "আমাদের প্রকল্প দেখুন",
        ctaPlots: "উপলব্ধ প্লট খুঁজুন",
        searchEyebrow: "প্রপার্টি অনুসন্ধান",
        locLabel: "প্রকল্প বা লোকেশন",
        locPlaceholder: "যেমন: কেরানীগঞ্জ, রূপগঞ্জ বা প্রকল্পের নাম",
        sizeLabel: "ন্যূনতম আকার",
        sizePlaceholder: "বর্গফুট (Sq ft)",
        budgetLabel: "সর্বোচ্চ বাজেট",
        budgetPlaceholder: "BDT",
        clear: "মুছুন",
        findBtn: "প্লট খুঁজুন",
        aboutEyebrow: "RCPDL সম্পর্কে",
        aboutTitle: "সচেতন পরিকল্পনার মাধ্যমে আরও সুন্দর ভবিষ্যৎ নির্মাণ।",
        aboutBody:
          "RC Property Development Ltd. (রিয়েল ক্যাপিটা গ্রুপের একটি উদ্যোগ)-এ আমরা গুণগত মান, সুবিধাজনক লোকেশন এবং দীর্ঘমেয়াদি মূল্যের সমন্বয়ে সুপরিকল্পিত আবাসিক ও বাণিজ্যিক জমির সুযোগ তৈরিতে কাজ করি।",
        aboutCta: "RCPDL আবিষ্কার করুন",
        projEyebrow: "নির্বাচিত পোর্টফোলিও",
        projTitle: "আমাদের প্রকল্পসমূহ দেখুন",
        projDesc: "আমাদের চলমান ও সুপরিকল্পিত প্রকল্পগুলো ঘুরে দেখুন।",
        viewAllProjects: "সব প্রকল্প দেখুন",
        exploreProject: "প্রকল্প দেখুন",
        availSuffix: "টি উপলব্ধ প্লট",
        plotsEyebrow: "উপলব্ধ ইনভেন্টরি",
        plotsTitle: "আপনার পছন্দের প্লট খুঁজে নিন",
        plotsDesc:
          "বর্তমানে উপলব্ধ প্লটগুলো দেখুন এবং আপনার ভবিষ্যতের জন্য সঠিক সিদ্ধান্ত নিন।",
        kathaUnit: "কাঠা",
        sqftUnit: "বর্গফুট",
        facingLabel: "মুখ",
        viewDetails: "বিস্তারিত দেখুন",
        exploreAllPlots: "সব উপলব্ধ প্লট দেখুন",
        noPlots: "এই মুহূর্তে কোনো উপলব্ধ প্লট তালিকাভুক্ত নেই। সর্বশেষ তথ্যের জন্য যোগাযোগ করুন।",
        whyEyebrow: "কেন RCPDL বেছে নেবেন",
        whyTitle: "স্বচ্ছতা, পরিকল্পনা ও আস্থার সমন্বয়",
        whyItems: [
          ["01", "সুচিন্তিত পরিকল্পনা", "দীর্ঘমেয়াদি বসবাস ও বিনিয়োগের উপযোগী সুসংগঠিত লেআউট ও উন্নয়ন।"],
          ["02", "কৌশলগত লোকেশন", "সম্ভাবনাময় ও সহজগম্য এলাকায় নির্বাচিত আবাসিক প্রকল্প।"],
          ["03", "মানসম্মত উন্নয়ন", "পরিবেশবান্ধব ও দায়িত্বশীল ভূমি উন্নয়নের প্রতিশ্রুতি।"],
          ["04", "গ্রাহককেন্দ্রিক সেবা", "অনুসন্ধান থেকে হস্তান্তর পর্যন্ত আন্তরিক ও স্বচ্ছ সহায়তা।"],
        ],
        galEyebrow: "ভিজ্যুয়াল গ্যালারি",
        galTitle: "আমাদের প্রকল্পের ঝলক",
        galDesc: "আমাদের প্রকল্প ও প্লটের প্রকৃত ছবি দেখুন।",
        allFilter: "সব ছবি",
        exploreGallery: "প্রকল্প ও গ্যালারি দেখুন",
        ctaEyebrow: "চলুন কথা বলি",
        ctaTitle: "চলুন একসাথে দারুণ কিছু গড়ে তুলি।",
        ctaDesc:
          "আমাদের প্রকল্প বা উপলব্ধ প্লট সম্পর্কে আগ্রহী? সঠিক সুযোগ খুঁজে পেতে আমাদের উপদেষ্টা দল প্রস্তুত।",
        ctaSubmit: "অনুসন্ধান জমা দিন",
      }
    : {
        eyebrow: "RC PROPERTY DEVELOPMENT LTD.",
        heroTitle: "Building Better Communities. Creating Lasting Value.",
        heroDesc:
          "Discover thoughtfully planned residential developments and premium land opportunities designed for a better tomorrow.",
        ctaProjects: "Explore Our Projects",
        ctaPlots: "Find Available Plots",
        searchEyebrow: "Property Discovery",
        locLabel: "Project or Location",
        locPlaceholder: "e.g. Keranigonj, Rupgonj, or project name",
        sizeLabel: "Minimum Size",
        sizePlaceholder: "Sq ft",
        budgetLabel: "Maximum Budget",
        budgetPlaceholder: "BDT",
        clear: "Clear",
        findBtn: "Search Plots",
        aboutEyebrow: "About RCPDL",
        aboutTitle: "Building a Better Future Through Thoughtful Development.",
        aboutBody:
          "At RC Property Development Ltd., a concern of Real Capita Group, we focus on creating thoughtfully planned property opportunities with attention to quality, location, and long-term value.",
        aboutCta: "Discover RCPDL",
        projEyebrow: "Selected Portfolio",
        projTitle: "Explore Our Developments",
        projDesc: "Discover the places and opportunities we are developing.",
        viewAllProjects: "View All Projects",
        exploreProject: "Explore Project",
        availSuffix: "available plots",
        plotsEyebrow: "Available Inventory",
        plotsTitle: "Find Your Ideal Plot",
        plotsDesc:
          "Explore available plots and discover the right opportunity for your future.",
        kathaUnit: "Katha",
        sqftUnit: "sq ft",
        facingLabel: "facing",
        viewDetails: "View Details",
        exploreAllPlots: "Explore All Available Plots",
        noPlots:
          "No plots are currently listed as available. Reach out to our team for upcoming releases.",
        whyEyebrow: "Why Choose RCPDL",
        whyTitle: "Guided by Clarity, Quality & Care",
        whyItems: [
          ["01", "Thoughtful Planning", "Organized layouts and responsible land development built for lasting community living."],
          ["02", "Strategic Locations", "Carefully chosen developments positioned in accessible, high-potential growth corridors."],
          ["03", "Quality Development", "A focused commitment to structured planning, environmental appeal, and dependable standards."],
          ["04", "Customer-Focused Service", "Clear, responsive advisory support from your first inquiry onward."],
        ],
        galEyebrow: "Visual Experience",
        galTitle: "Inside Our Developments",
        galDesc: "Authentic photography from RCPDL projects and available plots.",
        allFilter: "All Photos",
        exploreGallery: "Explore Our Gallery",
        ctaEyebrow: "Private Consultation",
        ctaTitle: "Let's Build Something Great Together.",
        ctaDesc:
          "Interested in our projects or available plots? Our team is ready to help you find the right opportunity.",
        ctaSubmit: "Submit an Inquiry",
      };

  const whyIcons = [Compass, MapPin, Landmark, Users];

  return (
    <div className="rc-home" data-no-translate>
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
            <Link to="/projects" className="rc-btn-primary">
              {copy.ctaProjects} <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link to="/plots" className="rc-btn-ghost">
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
                <span>
                  {isBangla
                    ? "রিয়েল ক্যাপিটা গ্রুপের একটি প্রতিষ্ঠান"
                    : "A concern of Real Capita Group"}
                </span>
              </div>
              <Link to="/projects" className="rc-btn-outline-green">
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
              <Link to="/contact" className="rc-btn-outline-green">
                {copy.ctaSubmit}
              </Link>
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
                          to={`/projects/${plot.project_slug}?plot=${plot.id}#enquiry`}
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
      {galleryItems.length > 0 && (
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
            <Link to="/projects" className="rc-btn-ghost">
              {copy.ctaProjects}
            </Link>
            <Link to="/contact" className="rc-btn-gold">
              {copy.ctaSubmit} <ArrowRight size={16} aria-hidden="true" />
            </Link>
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
