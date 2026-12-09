import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Route Imports
import authRoutes, { ensureAllStudentAccounts } from './routes/authRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
// student route protection is handled inside the route file to allow public POST submissions
import authMiddleware from './middleware/authMiddleware.js';
import splRoutes from './routes/splRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import User from './models/User.js';
import emailRoutes from './routes/emailRoutes.js';
import dailyActivityRoutes from './routes/dailyActivityRoutes.js';
import jobApplicationRoutes from './routes/jobApplicationRoutes.js';
import interviewExperienceRoutes from './routes/interviewExperienceRoutes.js';
import mockInterviewRoutes from './routes/mockInterviewRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import leaveRoutes from './routes/leaveRoutes.js';
import teamRoutes from './routes/teamRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import timetableRoutes from './routes/timetableRoutes.js';
import aptitudeRoutes from './routes/aptitudeRoutes.js';
import communicationRoutes from './routes/communicationRoutes.js';
import batchRoutes, { ensureDefaultAndStudentBatches } from './routes/batchRoutes.js';
import errorHandler from './middleware/errorHandler.js';
import { runStudentMigration, runTeamMigration } from './utils/migration.js';
import { runDuplicateMergeMigration } from './utils/mergeDuplicateStudents.js';
import { invalidateDashboardCache } from './utils/redis.js';

// ESM __dirname equivalent
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config(); // fallback

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Auto-invalidate dashboard & student caches on any successful state-changing mutation
app.use((req, res, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    const url = req.originalUrl || req.url;
    if (
      url.startsWith('/api/students') || 
      url.startsWith('/api/spl-registration') ||
      url.startsWith('/api/attendance') ||
      url.startsWith('/api/tasks') ||
      url.startsWith('/api/job-applications') ||
      url.startsWith('/api/interview-experiences') ||
      url.startsWith('/api/daily-activities') ||
      url.startsWith('/api/leaves')
    ) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          invalidateDashboardCache().catch(() => {});
        }
      });
    }
  }
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/spl-registration', splRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/admin', emailRoutes);
app.use('/api/daily-activities', dailyActivityRoutes);
app.use('/api/job-applications', jobApplicationRoutes);
app.use('/api/interview-experiences', interviewExperienceRoutes);
app.use('/api/mock-interviews', mockInterviewRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/timetables', timetableRoutes);
app.use('/api/aptitude', aptitudeRoutes);
app.use('/api/communication', communicationRoutes);
app.use('/api/batches', batchRoutes);
app.use(errorHandler);

// Database Connection
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('PlaceX Database Linked: MongoDB Connected');
    
    // Asynchronously run background migrations and student sync without blocking request handling
    setTimeout(async () => {
      try {
        await runTeamMigration();
      } catch (teamMigErr) {
        console.error('Failed to run team migration:', teamMigErr);
      }
      try {
        await runDuplicateMergeMigration();
      } catch (mergeErr) {
        console.error('Failed to run duplicate merge migration:', mergeErr);
      }
      try {
        await ensureAllStudentAccounts();
      } catch (syncErr) {
        console.error('Failed to sync student accounts:', syncErr);
      }
      try {
        await ensureDefaultAndStudentBatches();
      } catch (batchErr) {
        console.error('Failed to sync batches:', batchErr);
      }
    }, 1500);

    try {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount === 0) {
        const defaultAdmin = new User({
          email: process.env.DEFAULT_ADMIN_EMAIL || 'admin@placex.com',
          password: process.env.DEFAULT_ADMIN_PASSWORD || 'admin123',
          name: 'System Administrator',
          role: 'admin'
        });
        await defaultAdmin.save();
        console.log('Default Administrator Created: admin@placex.com / admin123');
      }
    } catch (seedErr) {
      console.error('Failed to seed default admin:', seedErr);
    }
  })
  .catch((err) => console.log('Database Link Failure:', err));

app.listen(PORT, () => {
  console.log(`PlaceX Gateway active on port ${PORT}`);
});

export default app;
