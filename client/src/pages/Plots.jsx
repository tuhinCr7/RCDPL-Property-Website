import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { errMsg } from "../api";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";

const DEFAULT_FILTERS = {
  location: "",
  minPrice: "",
  maxPrice: "",
  minSize: "",
  maxSize: "",
  facing: "",
  corner: false,
  sort: "latest",
  status: "available",
};

const readFilters = (params) => {
  const statusParam = params.get("status");
  return {
    location: params.get("location") || "",
    minPrice: params.get("minPrice") || "",
    maxPrice: params.get("maxPrice") || "",
    minSize: params.get("minSize") || "",
    maxSize: params.get("maxSize") || "",
    facing: params.get("facing") || "",
    corner: params.get("corner") === "true",
    sort: params.get("sort") || "latest",
    status: statusParam === "all" ? "" : statusParam || "available",
  };
};

const toApiParams = (filters) => {
  const q = {};
  const location = filters.location.trim();
  const minPrice = String(filters.minPrice).trim();
  const maxPrice = String(filters.maxPrice).trim();
  const minSize = String(filters.minSize).trim();
  const maxSize = String(filters.maxSize).trim();
  if (location) q.location = location;
  if (minPrice) q.minPrice = minPrice;
  if (maxPrice) q.maxPrice = maxPrice;
  if (minSize) q.minSize = minSize;
  if (maxSize) q.maxSize = maxSize;
  if (filters.facing) q.facing = filters.facing;
  if (filters.corner) q.corner = "true";
  if (filters.sort) q.sort = filters.sort;
  if (filters.status) q.status = filters.status;
  return q;
};

const toUrlParams = (filters) => {
  const q = new URLSearchParams();
  const apiParams = toApiParams(filters);
  Object.entries(apiParams).forEach(([k, v]) => {
    if (k === "sort" && v === "latest") return;
    if (k === "status" && v === "available") return;
    q.set(k, v);
  });
  if (!filters.status) q.set("status", "all");
  return q;
};

export default function Plots() {
  const { isManager, isAgent } = useAuth();
  const canInquire = !isManager && !isAgent;
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => readFilters(params));
  const [plots, setPlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const paramsKey = params.toString();

  useEffect(() => {
    const nextFilters = readFilters(new URLSearchParams(paramsKey));
    setFilters(nextFilters);

    const controller = new AbortController();
    setLoading(true);
    setError("");

    api
      .get("/plots", {
        params: toApiParams(nextFilters),
        signal: controller.signal,
      })
      .then((r) => setPlots(r.data))
      .catch((err) => {
        if (err.code === "ERR_CANCELED") return;
        setPlots([]);
        setError(errMsg(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [paramsKey, reloadKey]);

  const applyFilters = (event) => {
    event.preventDefault();
    const nextParams = toUrlParams(filters);
    if (nextParams.toString() === paramsKey) {
      setReloadKey((k) => k + 1);
    } else {
      setParams(nextParams);
    }
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    if (paramsKey === "") {
      setReloadKey((k) => k + 1);
    } else {
      setParams(new URLSearchParams());
    }
  };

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
      <form className="row g-2 mb-4" onSubmit={applyFilters}>
        <div className="col-md-3">
          <input
            className="form-control"
            placeholder="Location or project"
            value={filters.location}
            onChange={set("location")}
          />
        </div>
        <div className="col-md-2">
          <input
            type="number"
            min="0"
            className="form-control"
            placeholder="Min price"
            value={filters.minPrice}
            onChange={set("minPrice")}
          />
        </div>
        <div className="col-md-2">
          <input
            type="number"
            min="0"
            className="form-control"
            placeholder="Max price"
            value={filters.maxPrice}
            onChange={set("maxPrice")}
          />
        </div>
        <div className="col-md-2">
          <input
            type="number"
            min="0"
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
        <div className="col-md-4 d-flex gap-2">
          <button type="submit" className="btn btn-primary flex-grow-1">
            Filter
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={resetFilters}
          >
            Clear
          </button>
        </div>
      </form>

      {error && <div className="alert alert-danger">{error}</div>}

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
              {canInquire && <th aria-label="Action" />}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={canInquire ? 7 : 6}>Loading plots…</td>
              </tr>
            ) : plots.length === 0 ? (
              <tr>
                <td colSpan={canInquire ? 7 : 6}>
                  {error
                    ? "Could not load plots. Please try again."
                    : "No plots match your filters."}
                </td>
              </tr>
            ) : (
              plots.map((p) => (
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
                  {canInquire && <td className="text-end">
                    {p.status !== "sold" && (
                      <Link
                        className="btn btn-sm btn-outline-success"
                        to={`/projects/${p.project_slug}?plot=${p.id}#enquiry`}
                      >
                        Enquire
                      </Link>
                    )}
                  </td>}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
