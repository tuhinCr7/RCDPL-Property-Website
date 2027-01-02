import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import uploadDir from './uploadDir.js';

import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import plotRoutes from './routes/plots.js';
import manageRoutes from './routes/manage.js';
import leadRoutes from './routes/leads.js';
import translationRoutes from './routes/translation.js';
import chatRoutes from './routes/chat.js';
import agentAdminRoutes from './routes/agents.js';
import agentPortalRoutes from './routes/agentPortal.js';
import siteSettingsRoutes from './routes/siteSettings.js';

const app = express();
const PORT = process.env.PORT || 5001;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors());
app.use(express.json());

// Uploaded images
app.use('/uploads', express.static(uploadDir));

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true }));

// API routes: these mount prefixes match the client call comments and route maps in server/routes/*.js.
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/plots', plotRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/admin', agentAdminRoutes);
app.use('/api/agent', agentPortalRoutes);
app.use('/api/site-settings', siteSettingsRoutes);
app.use('/api/translation', translationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api', manageRoutes); // edit project / edit plot / plot status

// Unknown API route
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Not found', error: 'Not found' });
});

// Central error handler (also catches upload errors)
app.use((err, req, res, next) => {
  console.error(err);
  const message = err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 5 MB)' : 'Server error';
  res.status(err.code === 'LIMIT_FILE_SIZE' ? 400 : 500).json({ message, error: message });
});

app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
