import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import plotRoutes from './routes/plots.js';

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/plots', plotRoutes);

// Central error handler
app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === '23514') return res.status(400).json({ message: 'Invalid value for a field' });
  if (err.message?.includes('image') || err.code === 'LIMIT_FILE_SIZE')
    return res.status(400).json({ message: err.message });
  res.status(500).json({ message: 'Server error' });
});

app.listen(process.env.PORT || 5000, () =>
  console.log(`API running on http://localhost:${process.env.PORT || 5000}`));