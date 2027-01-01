const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const app = express();
const http = require('http');
const { Server } = require('socket.io');
const server = http.createServer(app);

const allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://localhost:8000',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3000',
    'https://hotelbhopalinn.tenontenstays.com',
    'http://hotelbhopalinn.tenontenstays.com',
    'https://hotelbhopalinn.com',
    'http://hotelbhopalinn.com',
    'https://www.hotelbhopalinn.com',
    'http://www.hotelbhopalinn.com'
];

if (process.env.FRONTEND_URL && !allowedOrigins.includes(process.env.FRONTEND_URL)) {
    allowedOrigins.push(process.env.FRONTEND_URL);
}

const checkCorsOrigin = (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
        return callback(null, true);
    }
    callback(null, true);
};

const io = new Server(server, {
    cors: {
        origin: checkCorsOrigin,
        methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        credentials: true
    }
});

const PORT = process.env.PORT || 8000;

// Middleware
app.use(cors({
    origin: checkCorsOrigin,
    credentials: true
}));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
    maxAge: '7d',
    etag: true,
    lastModified: true
}));

// Socket setup
io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);
    socket.on('disconnect', () => {
        console.log('Client disconnected');
    });
});

// Make io accessible to routes
app.set('socketio', io);

// Ensure uploads directory exists
if (!fs.existsSync('./uploads')) {
    fs.mkdirSync('./uploads');
}

// MongoDB Connection
const MONGO_URI = process.env.MONGO_URI;

mongoose.connect(MONGO_URI)
    .then(() => {
        console.log('MongoDB Connected');
        // The starter articles are about the real hotel, so the demo copy starts without them
        if (process.env.DEMO_MODE !== 'on') require('./utils/staffAccess').openRequestedAccess();
        if (process.env.DEMO_MODE !== 'on') require('./utils/blogSeed')().then(() => require('./utils/blogPhotoSwap')()).catch((e) => console.error('[blog] seed failed', e.message));
    })
    .catch(err => console.log('MongoDB Connection Error:', err));

// Routes
const heroRoutes = require('./routes/heroRoutes');
const roomRoutes = require('./routes/roomRoutes');
const banquetRoutes = require('./routes/banquetRoutes');
const galleryRoutes = require('./routes/galleryRoutes');
const enquiryRoutes = require('./routes/enquiryRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const offerRoutes = require('./routes/offerRoutes');
const newsletterRoutes = require('./routes/newsletterRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const financeRoutes = require('./routes/financeRoutes');
const authRoutes = require('./routes/authRoutes');
const reelRoutes = require('./routes/reelRoutes');
const menuRoutes = require('./routes/menuRoutes');
const postRoutes = require('./routes/postRoutes');
const amendmentRoutes = require('./routes/amendmentRoutes');
const stockRoutes = require('./routes/stockRoutes');
const mailRoutes = require('./routes/mailRoutes');
const guestReviewRoutes = require('./routes/guestReviewRoutes');
const paytmRoutes = require('./routes/paytmRoutes');
const roomServiceRoutes = require('./routes/roomServiceRoutes');
const pricingRoutes = require('./routes/pricingRoutes');

app.use(require('./middleware/demoMode'));
app.use('/api/img', require('./routes/imageRoutes'));
app.use('/api/hero-images', heroRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/banquet', banquetRoutes);
app.use('/api/event-gallery', galleryRoutes);
app.use('/api/enquiries', enquiryRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/reels', reelRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api/mail', mailRoutes);
app.use('/api/guest-reviews', guestReviewRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/amendments', amendmentRoutes);
app.use('/api/paytm', paytmRoutes);
app.use('/api/room-service', roomServiceRoutes);
app.use('/api/pricing', pricingRoutes);
app.use('/api/team', require('./routes/teamRoutes'));
app.use('/api/ops', require('./routes/opsRoutes'));
app.use('/api/blog', require('./routes/blogRoutes'));
app.use('/api/stats', require('./routes/statsRoutes'));
app.use('/api/staff-access', require('./routes/staffAccessRoutes'));
// Ready-made HTML for /blog pages and the blog sitemap (nginx sends those addresses here)
app.use('/seo', require('./routes/blogSeoRoutes'));

// Serve frontend static build if available
const frontendDistPath = path.join(__dirname, '../frontend/dist');
const localDistPath = path.join(__dirname, 'dist');

if (fs.existsSync(frontendDistPath)) {
    app.use(express.static(frontendDistPath));
    app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
        res.sendFile(path.join(frontendDistPath, 'index.html'));
    });
} else if (fs.existsSync(localDistPath)) {
    app.use(express.static(localDistPath));
    app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
        res.sendFile(path.join(localDistPath, 'index.html'));
    });
} else {
    app.get('/', (req, res) => {
        res.send('Hotel Site API is running...');
    });
}

server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    // Auto checkout: 10 AM on checkout day (9 PM for same-day stays), every 5 minutes. AUTO_CHECKOUT=off disables it.
    if (process.env.AUTO_CHECKOUT !== 'off') require('./utils/autoCheckout').startAutoCheckout(app);
    // Hotel inbox reader (OTA bookings + reviews). MAIL_SYNC=off disables it.
    if (process.env.MAIL_SYNC !== 'off') require('./utils/mailSync').startMailSync(app);
    // Paytm payments pull every 30 minutes (needs PAYTM_MID + PAYTM_MERCHANT_KEY). PAYTM_SYNC=off disables it.
    if (process.env.PAYTM_SYNC !== 'off' && process.env.DEMO_MODE !== 'on') require('./utils/paytm').startPaytmSync(app);
    // Smart pricing: read platform prices daily at 6 AM India time. SMART_PRICING=off disables it.
    if (process.env.SMART_PRICING !== 'off' && process.env.DEMO_MODE !== 'on') require('./utils/smartPricing').startSmartPricing(app);
    // Demo copy: fill with sample data and reset nightly (DEMO_MODE=on only)
    if (process.env.DEMO_MODE === 'on') require('./utils/demoSeed').startDemo(PORT);
});

