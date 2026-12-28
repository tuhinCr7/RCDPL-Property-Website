import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { errMsg } from "../api";
import AutoForm from "../components/AutoForm";

export default function EditPlot() {
  const { slug, plotId } = useParams();
  const navigate = useNavigate();
  const [plot, setPlot] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get(`/plots/${plotId}`)
      .then((r) => setPlot(r.data))
      .catch((e) => setError(errMsg(e)));
  }, [plotId]);

  const save = async (values, _coverImage, galleryFiles) => {
    setSaving(true);
    setError("");
    try {
      const form = new FormData();
      Object.entries(values).forEach(([key, value]) => form.append(key, value));
      galleryFiles.forEach((file) => form.append("images", file));
      // API call: PUT /api/plots/{plotId} -> server/routes/manage.js; read or update a plot and its images.
      await api.put(`/plots/${plotId}`, form);
      navigate(`/projects/${slug}`);
    } catch (e) {
      setError(errMsg(e));
      setSaving(false);
    }
  };

  return (
    <div className="container py-4" style={{ maxWidth: 720 }}>
      <h2 className="mb-3">Edit Plot</h2>
      {error && <div className="alert alert-danger">{error}</div>}
      {!plot && !error && <p>Loading…</p>}
      {plot && (
        <AutoForm
          initial={plot}
          withGallery
          galleryImages={plot.images || []}
          galleryLabel="Plot images"
          submitLabel="Save changes"
          cancelTo={`/projects/${slug}`}
          onSubmit={save}
          saving={saving}
        />
      )}
    </div>
  );
}
