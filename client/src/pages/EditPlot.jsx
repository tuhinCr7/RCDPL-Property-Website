import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import AutoForm from '../components/AutoForm';

export default function EditPlot() {
  const { slug, plotId } = useParams();
  const navigate = useNavigate();
  const [plot, setPlot] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get(`/plots/${plotId}`)
      .then((r) => setPlot(r.data))
      .catch((e) => setError(errMsg(e)));
  }, [plotId]);

  const save = async (values) => {
    setSaving(true);
    setError('');
    try {
      await api.put(`/plots/${plotId}`, values);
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
          submitLabel="Save changes"
          cancelTo={`/projects/${slug}`}
          onSubmit={save}
          saving={saving}
        />
      )}
    </div>
  );
}