import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { assetUrl } from '../api';

const HIDDEN = ['id', 'slug', 'created_at', 'updated_at', 'project_id', 'cover_image'];
const LONG_TEXT = ['description', 'overview', 'address', 'about', 'notes', 'nearby'];
const STATUSES = ['available', 'booked', 'sold'];

const label = (k) => k.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function AutoForm({ initial, withImage, currentImage, submitLabel, cancelTo, onSubmit, saving }) {
  const [values, setValues] = useState({});
  const [file, setFile] = useState(null);

  useEffect(() => {
    const v = {};
    Object.entries(initial || {}).forEach(([k, val]) => {
      if (HIDDEN.includes(k)) return;
      if (val !== null && typeof val === 'object') return; // skip arrays/objects
      v[k] = val === null ? '' : val;
    });
    setValues(v);
  }, [initial]);

  const set = (k, val) => setValues((prev) => ({ ...prev, [k]: val }));

  const submit = (e) => {
    e.preventDefault();
    onSubmit(values, file);
  };

  return (
    <form onSubmit={submit}>
      {Object.entries(values).map(([k, val]) => {
        const original = initial[k];

        if (typeof original === 'boolean') {
          return (
            <div className="form-check mb-3" key={k}>
              <input
                id={k}
                type="checkbox"
                className="form-check-input"
                checked={!!val}
                onChange={(e) => set(k, e.target.checked)}
              />
              <label htmlFor={k} className="form-check-label">{label(k)}</label>
            </div>
          );
        }

        if (k === 'status') {
          return (
            <div className="mb-3" key={k}>
              <label className="form-label">{label(k)}</label>
              <select className="form-select" value={val} onChange={(e) => set(k, e.target.value)}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          );
        }

        if (LONG_TEXT.includes(k) || (typeof val === 'string' && val.length > 80)) {
          return (
            <div className="mb-3" key={k}>
              <label className="form-label">{label(k)}</label>
              <textarea
                className="form-control"
                rows={4}
                value={val}
                onChange={(e) => set(k, e.target.value)}
              />
            </div>
          );
        }

        return (
          <div className="mb-3" key={k}>
            <label className="form-label">{label(k)}</label>
            <input
              className="form-control"
              type={typeof original === 'number' ? 'number' : 'text'}
              step="any"
              value={val}
              onChange={(e) => set(k, e.target.value)}
            />
          </div>
        );
      })}

      {withImage && (
        <div className="mb-3">
          <label className="form-label">Cover image (leave empty to keep current)</label>
          {currentImage && (
            <div className="mb-2">
              <img src={assetUrl(currentImage)} alt="current cover" style={{ maxHeight: 120, borderRadius: 8 }} />
            </div>
          )}
          <input
            type="file"
            accept="image/*"
            className="form-control"
            onChange={(e) => setFile(e.target.files[0] || null)}
          />
        </div>
      )}

      <button className="btn btn-primary me-2" disabled={saving}>
        {saving ? 'Saving…' : submitLabel}
      </button>
      <Link to={cancelTo} className="btn btn-outline-secondary">Cancel</Link>
    </form>
  );
}
