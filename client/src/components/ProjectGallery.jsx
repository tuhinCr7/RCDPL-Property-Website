import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { assetUrl } from "../api";
import { prepareImageUploads } from "../utils/imageUpload";

export default function ProjectGallery({ project, onUpload }) {
  const images = [
    ...(project.cover_image ? [{ id: "cover", image_path: project.cover_image }] : []),
    ...(project.images || []),
  ];
  const [active, setActive] = useState(0);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => setActive(0), [project.id]);
  const show = (index) => setActive((index + images.length) % images.length);
  const selectFiles = async (event) => {
    try {
      setUploadError("");
      setSelectedFiles(await prepareImageUploads(event.target.files));
    } catch (err) {
      setUploadError(err.message);
    }
  };
  const upload = async () => {
    setUploading(true);
    setUploadError("");
    const result = await onUpload(selectedFiles);
    setUploading(false);
    if (result?.error) return setUploadError(result.error);
    setSelectedFiles([]);
  };
  if (!images.length) {
    return (
      <section className="project-gallery-section" aria-label={`${project.name} gallery`}>
        <div className="project-gallery-empty">No gallery photos have been added yet.</div>
        {onUpload && (
          <div className="gallery-upload">
            <label>
              <span>Add gallery photos</span>
              <input type="file" accept="image/*" multiple onChange={selectFiles} />
            </label>
            {selectedFiles.length > 0 && <button type="button" onClick={upload} disabled={uploading}>{uploading ? "Adding…" : `Add ${selectedFiles.length} photo${selectedFiles.length === 1 ? "" : "s"}`}</button>}
            {uploadError && <p role="alert">{uploadError}</p>}
          </div>
        )}
      </section>
    );
  }
  const image = images[active];
  return (
    <section className="project-gallery-section" aria-label={`${project.name} gallery`}>
      <div className="project-gallery">
        <img src={assetUrl(image.image_path)} alt={`${project.name} ${active + 1}`} />
        {images.length > 1 && (
          <>
          <span className="gallery-count">{active + 1} / {images.length}</span>
          <button type="button" className="gallery-nav gallery-prev" onClick={() => show(active - 1)} aria-label="Previous image">
            <ChevronLeft size={22} />
          </button>
          <button type="button" className="gallery-nav gallery-next" onClick={() => show(active + 1)} aria-label="Next image">
            <ChevronRight size={22} />
          </button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="gallery-thumbnails" aria-label="Choose gallery image">
          {images.map((galleryImage, index) => (
            <button key={galleryImage.id} type="button" className={index === active ? "is-active" : ""} onClick={() => setActive(index)}>
              <img src={assetUrl(galleryImage.image_path)} alt={`View ${project.name} image ${index + 1}`} />
            </button>
          ))}
        </div>
      )}
      {onUpload && (
        <div className="gallery-upload">
          <label>
            <span>Add gallery photos</span>
            <input type="file" accept="image/*" multiple onChange={selectFiles} />
          </label>
          {selectedFiles.length > 0 && (
            <button type="button" onClick={upload} disabled={uploading}>
              {uploading ? "Adding…" : `Add ${selectedFiles.length} photo${selectedFiles.length === 1 ? "" : "s"}`}
            </button>
          )}
          {uploadError && <p role="alert">{uploadError}</p>}
        </div>
      )}
    </section>
  );
}
