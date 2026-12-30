import http from 'node:http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import pool from './config/db.js';
import { runMigrations } from './utils/runMigrations.js';
import { verifyEmailTransporter } from './utils/emailService.js';
import { startFlashReminderScheduler } from './jobs/flashReminders.js';
import { startFinderLeadReminderScheduler } from './jobs/finderLeadReminders.js';
import { startInstallmentScheduler } from './jobs/installmentJobs.js';
import { startCreditScheduler } from './jobs/creditJobs.js';
import { startAnnouncementEmailScheduler } from './jobs/announcementEmails.js';
import { startEventFeedbackEmailScheduler } from './jobs/eventFeedbackEmails.js';
import { startMembershipScheduler } from './jobs/membershipJobs.js';
import { startRetentionScheduler } from './jobs/retentionJobs.js';
import { startSundayCheckinReminderScheduler } from './jobs/sundayCheckinReminders.js';

export { pool };

// Routes
import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import eventsRoutes from './routes/events.js';
import productsRoutes from './routes/products.js';
import productCategoriesRoutes from './routes/productCategories.js';
import flashSalesRoutes from './routes/flashSales.js';
import ordersRoutes from './routes/orders.js';
import paymentsRoutes from './routes/payments.js';
import paystackWebhookRoutes from './routes/paystackWebhook.js';
import testimonialsRoutes from './routes/testimonials.js';
import galleryRoutes from './routes/gallery.js';
import equipmentRoutes from './routes/equipment.js';
import partnershipsRoutes from './routes/partnerships.js';
import sponsorshipTiersRoutes from './routes/sponsorshipTiers.js';
import analyticsRoutes from './routes/analytics.js';
import adminRoutes from './routes/admin.js';
import settingsRoutes from './routes/settings.js';
import uploadRoutes from './routes/upload.js';
import medalsRoutes from './routes/medals.js';
import scanRoutes from './routes/scan.js';
import signupsRoutes from './routes/signups.js';
import finderRoutes from './routes/finder.js';
import captainsRoutes from './routes/captains.js';
import zonesRoutes from './routes/zones.js';
import walletRoutes from './routes/wallet.js';
import pageVideosRoutes from './routes/pageVideos.js';
import siteImagesRoutes from './routes/siteImages.js';
import programsRoutes from './routes/programs.js';
import attendanceRoutes from './routes/attendance.js';
import checkinsRoutes from './routes/checkins.js';
import announcementsRoutes from './routes/announcements.js';
import coachApplicationsRoutes from './routes/coachApplications.js';
import coachInvitationsRoutes from './routes/coachInvitations.js';
import coachesRoutes from './routes/coaches.js';
import membershipRoutes from './routes/membership.js';
import pointsRoutes from './routes/points.js';
import policiesRoutes from './routes/policies.js';
import privacyRoutes from './routes/privacy.js';
import memberCaptainRoutes from './routes/memberCaptain.js';
import { startPointsScheduler } from './jobs/pointsJobs.js';
import { attachGroupWebSocketServer } from './utils/groupWsHub.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

const corsOrigins = [
  process.env.FRONTEND_URL_DEV,
  process.env.FRONTEND_URL,
  'http://localhost:3000',
]
  .filter((origin): origin is string => Boolean(origin))
  .map((origin) => origin.replace(/\/$/, ''));

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (no Origin) and configured frontends.
      if (!origin || corsOrigins.includes(origin.replace(/\/$/, ''))) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  })
);
// Paystack webhook needs the raw body for HMAC verification (must be before express.json).
app.use(
  '/api/payments/paystack/webhook',
  express.raw({ type: 'application/json' }),
  paystackWebhookRoutes
);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/medals', medalsRoutes);
app.use('/api/scan', scanRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/product-categories', productCategoriesRoutes);
app.use('/api/flash-sales', flashSalesRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/partnerships', partnershipsRoutes);
app.use('/api/sponsorship-tiers', sponsorshipTiersRoutes);
app.use('/api/testimonials', testimonialsRoutes);
app.use('/api/gallery', upload.single('file'), galleryRoutes);
app.use('/api/upload', upload.single('file'), uploadRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/signups', signupsRoutes);
app.use('/api/finder', finderRoutes);
app.use('/api/captains', captainsRoutes);
app.use('/api/zones', zonesRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/page-videos', pageVideosRoutes);
app.use('/api/site-images', siteImagesRoutes);
app.use('/api/programs', programsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/checkins', checkinsRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/coach-applications', coachApplicationsRoutes);
app.use('/api/coach-invitations', coachInvitationsRoutes);
app.use('/api/coaches', coachesRoutes);
app.use('/api/membership', membershipRoutes);
app.use('/api/points', pointsRoutes);
app.use('/api/policies', policiesRoutes);
app.use('/api/me/privacy', privacyRoutes);
app.use('/api/me/captain', memberCaptainRoutes);

// Start server
const startServer = async () => {
  try {
    const client = await pool.connect();
    console.log('✓ Connected to PostgreSQL database');
    client.release();

    await runMigrations();

    verifyEmailTransporter().catch((err) => {
      console.warn('Email transporter check skipped:', err?.message || err);
    });

    const httpServer = http.createServer(app);
    attachGroupWebSocketServer(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`✓ Server running on http://localhost:${PORT}`);
      console.log(`✓ API base: http://localhost:${PORT}/api`);
      console.log(`✓ Group WebSocket: ws://localhost:${PORT}/ws/groups`);
      startFlashReminderScheduler();
      startFinderLeadReminderScheduler();
      startInstallmentScheduler();
      startCreditScheduler();
      startAnnouncementEmailScheduler();
      startEventFeedbackEmailScheduler();
      startMembershipScheduler();
      startRetentionScheduler();
      startPointsScheduler();
      startSundayCheckinReminderScheduler();
    });
  } catch (error) {
    console.error('✗ Failed to connect to database:', error);
    process.exit(1);
  }
};

startServer();

export default app;
