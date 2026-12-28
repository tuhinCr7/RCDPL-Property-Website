import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import AutoForm from '../components/AutoForm';

export default function EditProject() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get(`/projects/${slug}/edit-data`)
      .then((r) => setProject(r.data))
      .catch((e) => setError(errMsg(e)));
  }, [slug]);

  const save = async (values, file, galleryFiles) => {
    setSaving(true);
    setError('');
    try {
      const fd = new FormData();
      Object.entries(values).forEach(([k, v]) => fd.append(k, String(v)));
      if (file) fd.append('cover_image', file);
      galleryFiles.forEach((galleryFile) => fd.append('gallery_images', galleryFile));
      // API call: PUT /api/projects/{slug} -> server/routes/manage.js; update project fields and gallery.
      await api.put(`/projects/${slug}`, fd);
      navigate(`/projects/${slug}`);
    } catch (e) {
      setError(errMsg(e));
      setSaving(false);
    }
  };

  return (
    <div className="container py-4" style={{ maxWidth: 720 }}>
      <h2 className="mb-3">Edit Project</h2>
      {error && <div className="alert alert-danger">{error}</div>}
      {!project && !error && <p>Loading…</p>}
      {project && (
        <AutoForm
          initial={project}
          withImage
          currentImage={project.cover_image}
          withGallery
          galleryImages={project.images || []}
          galleryLabel="Project gallery images"
          submitLabel="Save changes"
          cancelTo={`/projects/${slug}`}
          onSubmit={save}
          saving={saving}
        />
      )}
    </div>
  );
}
