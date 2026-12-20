const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024;
const MAX_DIMENSION = 2400;

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read ${file.name}. Please choose a JPEG, PNG, or WebP image.`));
    };
    image.src = url;
  });

const canvasBlob = (canvas, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not compress image.'))), 'image/jpeg', quality);
  });

export async function prepareImageUpload(file) {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image.`);
  if (file.size <= MAX_UPLOAD_BYTES) return file;

  const image = await loadImage(file);
  let scale = Math.min(1, MAX_DIMENSION / Math.max(image.width, image.height));
  let blob;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.72, 0.6]) {
      blob = await canvasBlob(canvas, quality);
      if (blob.size <= MAX_UPLOAD_BYTES) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'image'}.jpg`, { type: 'image/jpeg' });
      }
    }
    scale *= 0.7;
  }
  throw new Error(`${file.name} could not be reduced below 5 MB. Please choose a smaller image.`);
}

export const prepareImageUploads = (files) => Promise.all(Array.from(files || []).map(prepareImageUpload));
