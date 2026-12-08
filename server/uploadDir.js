import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Set UPLOAD_DIR to a mounted persistent disk in production, e.g.
// UPLOAD_DIR=/var/data/rcpdl-uploads
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, 'uploads'));
fs.mkdirSync(uploadDir, { recursive: true });

export default uploadDir;
