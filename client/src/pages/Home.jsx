import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banknote, MapPin, Ruler, Search, X } from 'lucide-react';
import api, { assetUrl } from '../api';
import StatusBadge from '../components/StatusBadge';

const katha = (sqft) => Number.isFinite(Number(sqft)) ? `${(Number(sqft) / 720).toFixed(2)} Katha` : 'Size on request';
const price = (value) => Number(value) > 0 ? `৳ ${Number(value).toLocaleString()}` : 'Contact for price';

export default function Home() {
  const [projects, setProjects] = useState([]);
  const [plots, setPlots] = useState([]);
  const [search, setSearch] = useState({ location: '', minSize: '', maxPrice: '' });
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([api.get('/projects'), api.get('/plots', { params: { status: 'available' } })])
      .then(([projectResponse, plotResponse]) => { setProjects(projectResponse.data); setPlots(plotResponse.data); })
      .catch(() => {});
  }, []);

  const projectsById = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const heroImage = assetUrl(projects.find((project) => project.cover_image)?.cover_image);
  const submitSearch = (event) => {
    event.preventDefault();
    const query = new URLSearchParams();
    if (search.location) query.set('location', search.location);
    if (search.minSize) query.set('minSize', search.minSize);
    if (search.maxPrice) query.set('maxPrice', search.maxPrice);
    navigate(`/plots${query.toString() ? `?${query}` : ''}`);
  };
  const hasSearchFilters = Object.values(search).some(Boolean);
  const clearSearch = () => setSearch({ location: '', minSize: '', maxPrice: '' });

  return <>
    <section className="luxury-hero" style={heroImage ? { backgroundImage: `url(${heroImage})` } : undefined}>
      <div className="luxury-hero-content"><p className="eyebrow text-gold">RCPDL · Real estate developments</p><h1>Find the Perfect Plot.<br />Build Your Future.</h1><p className="hero-copy">Discover premium residential and commercial plots in strategically located developments.</p>
        <form className="plot-search" onSubmit={submitSearch}>
          <label className="search-field"><MapPin aria-hidden="true" size={18} /><span><b>Location</b><input value={search.location} onChange={(e) => setSearch({ ...search, location: e.target.value })} placeholder="Any location" /></span></label>
          <label className="search-field"><Ruler aria-hidden="true" size={18} /><span><b>Minimum size</b><input type="number" min="0" value={search.minSize} onChange={(e) => setSearch({ ...search, minSize: e.target.value })} placeholder="Sq ft" /></span></label>
          <label className="search-field"><Banknote aria-hidden="true" size={18} /><span><b>Maximum budget</b><input type="number" min="0" value={search.maxPrice} onChange={(e) => setSearch({ ...search, maxPrice: e.target.value })} placeholder="BDT" /></span></label>
          {hasSearchFilters && <button className="search-clear" type="button" onClick={clearSearch}><X size={15} aria-hidden="true" /> Clear</button>}
          <button className="search-submit" type="submit"><Search size={18} aria-hidden="true" /> Find plots</button>
        </form>
      </div>
    </section>

    <section className="section-space"><div className="section-heading"><div><p className="eyebrow">Handpicked opportunities</p><h2>Featured plots</h2></div><Link to="/plots" className="text-link">View all plots →</Link></div>
      <div className="row g-4">
        {plots.slice(0, 3).map((plot) => { const project = projectsById.get(plot.project_id); return <div className="col-md-6 col-lg-4" key={plot.id}><article className="plot-card h-100">
          {project?.cover_image ? <img src={assetUrl(project.cover_image)} alt={`${project.name} development`} /> : <div className="plot-card-placeholder" />}
          <div className="plot-card-body"><div className="d-flex justify-content-between gap-2 align-items-start"><p className="eyebrow mb-1">{plot.project_name || project?.name}</p><StatusBadge status={plot.status} /></div><h3>Plot {plot.plot_number}</h3><p className="plot-location">{plot.location || project?.location}</p><div className="plot-specs"><span>{katha(plot.size_sqft)}</span><span>{plot.road_width_ft || '—'} ft road</span><span className="text-capitalize">{plot.facing} facing</span></div><div className="plot-card-footer"><strong>{price(plot.price)}</strong><Link to={`/projects/${plot.project_slug || project?.slug}`} className="text-link">Details →</Link></div></div>
        </article></div>; })}
        {!plots.length && <p className="text-muted">No available plots have been added yet.</p>}
      </div>
    </section>

    <section id="locations" className="section-space pt-0"><div className="section-heading"><div><p className="eyebrow">Where we build</p><h2>Explore by location</h2></div><Link to="/projects" className="text-link">Our developments →</Link></div><div className="row g-4">
      {projects.slice(0, 3).map((project) => <div className="col-md-4" key={project.id}><Link className="location-card" to={`/projects/${project.slug}`}>{project.cover_image ? <img src={assetUrl(project.cover_image)} alt="" /> : <div className="plot-card-placeholder" />}<span><small>{project.available_plots} available plots</small><strong>{project.location}</strong></span></Link></div>)}
    </div></section>

    <section className="section-space pt-0"><div className="master-plan"><div><p className="eyebrow text-gold">Plan with confidence</p><h2>Every plot, clearly presented.</h2><p>Explore available inventory by development, compare plot details, and send an inquiry directly to our team.</p><Link className="btn btn-outline-light" to="/plots">Explore available plots</Link></div><div className="master-plan-grid" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div></div></section>

    <section className="section-space pt-0"><div className="text-center mx-auto feature-intro"><p className="eyebrow">The RCPDL standard</p><h2>Built on clarity and care</h2></div><div className="row g-4 mt-1">{[['01', 'Verified Land Information', 'Clear, dependable details to help you make a confident decision.'], ['02', 'Strategic Locations', 'Thoughtfully selected developments with lasting potential.'], ['03', 'Transparent Documentation', 'A straightforward process from enquiry to ownership.'], ['04', 'Dedicated Customer Support', 'Guidance from a responsive team at every step.']].map(([number, title, description]) => <div className="col-sm-6 col-lg-3" key={number}><article className="feature-card"><span>{number}</span><h3>{title}</h3><p>{description}</p></article></div>)}</div></section>
  </>;
}
