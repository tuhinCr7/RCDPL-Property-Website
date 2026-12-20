import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api";
import StatusBadge from "../components/StatusBadge";

export default function Plots() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({
    location: params.get("location") || "",
    minPrice: "",
    maxPrice: params.get("maxPrice") || "",
    minSize: params.get("minSize") || "",
    facing: "",
    corner: false,
    sort: "latest",
    status:
      params.get("status") === "all" ? "" : params.get("status") || "available",
  });
  const [plots, setPlots] = useState([]);

  const load = () => {
    const q = {};
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== "" && v !== false) q[k] = v;
    });
    api.get("/plots", { params: q }).then((r) => setPlots(r.data));
  };

  useEffect(() => {
    load();
  }, []); // first load

  const set = (k) => (e) =>
    setFilters({
      ...filters,
      [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value,
    });

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">RCPDL inventory</p>
        <h1>Available Plots</h1>
        <p>Search current availability across our developments.</p>
      </header>
      <form
        className="row g-2 mb-4"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <div className="col-md-3">
          <input
            className="form-control"
            placeholder="Location"
            value={filters.location}
            onChange={set("location")}
          />
        </div>
        <div className="col-md-2">
          <input
            className="form-control"
            placeholder="Min price"
            value={filters.minPrice}
            onChange={set("minPrice")}
          />
        </div>
        <div className="col-md-2">
          <input
            className="form-control"
            placeholder="Max price"
            value={filters.maxPrice}
            onChange={set("maxPrice")}
          />
        </div>
        <div className="col-md-2">
          <input
            className="form-control"
            placeholder="Min sqft"
            value={filters.minSize}
            onChange={set("minSize")}
          />
        </div>
        <div className="col-md-3">
          <select
            className="form-select"
            value={filters.facing}
            onChange={set("facing")}
          >
            <option value="">Any facing</option>
            <option value="north">North</option>
            <option value="south">South</option>
            <option value="east">East</option>
            <option value="west">West</option>
          </select>
        </div>
        <div className="col-md-3">
          <select
            className="form-select"
            value={filters.status}
            onChange={set("status")}
          >
            <option value="available">Available</option>
            <option value="booked">Booked</option>
            <option value="sold">Sold</option>
            <option value="">All</option>
          </select>
        </div>
        <div className="col-md-3">
          <select
            className="form-select"
            value={filters.sort}
            onChange={set("sort")}
          >
            <option value="latest">Latest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </div>
        <div className="col-md-2 d-flex align-items-center">
          <input
            type="checkbox"
            className="form-check-input me-2"
            id="corner"
            checked={filters.corner}
            onChange={set("corner")}
          />
          <label htmlFor="corner">Corner plot</label>
        </div>
        <div className="col-md-2">
          <button className="btn btn-primary w-100">Filter</button>
        </div>
      </form>

      <div className="table-responsive">
        <table className="table mb-0">
          <thead>
            <tr>
              <th>Project</th>
              <th>Plot</th>
              <th>Size</th>
              <th>Price</th>
              <th>Facing</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {plots.length === 0 && (
              <tr>
                <td colSpan="6">No plots match your filters.</td>
              </tr>
            )}
            {plots.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link to={`/projects/${p.project_slug}`}>
                    {p.project_name}
                  </Link>
                </td>
                <td>{p.plot_number}</td>
                <td>{p.size_sqft}</td>
                <td>{Number(p.price).toLocaleString()}</td>
                <td className="text-capitalize">{p.facing}</td>
                <td>
                  <StatusBadge status={p.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
