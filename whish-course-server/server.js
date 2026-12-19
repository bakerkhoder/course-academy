const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());

// Mock Database (Stores course purchases in memory for testing)
// Key: "user-test-123_course-video-sample-1", Value: { status: 'Paid' }
const purchasesDB = new Map();

// Sample video URL unlocked after payment
const SAMPLE_VIDEO_URL = "https://www.w3schools.com/html/mov_bbb.mp4";

// 1. Check if user has access to the video
app.get('/api/pays/check-access/:courseId', (req, res) => {
    const { courseId } = req.params;
    const { userId } = req.query;

    const record = purchasesDB.get(`${userId}_${courseId}`);
    const hasAccess = record && record.status === 'Paid';

    res.json({
        hasAccess,
        videoUrl: hasAccess ? SAMPLE_VIDEO_URL : null
    });
});

// 2. Initialize Whish Payment / Checkout
app.post('/api/pays/create-checkout', (req, res) => {
    const { userId, courseId, amount } = req.body;
    
    // For local testing: automatically mark the course as "Paid" when the button is clicked 
    // so you can instantly test the video unlocking behavior with your Whish accounts.
    purchasesDB.set(`${userId}_${courseId}`, { status: 'Paid', date: new Date().toISOString() });

    res.json({
        success: true,
        message: "Payment simulated successfully via Whish test account.",
        // Redirect back to frontend page
        paymentUrl: `http://localhost:5173/pays?unlocked=true&courseId=${courseId}`
    });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});