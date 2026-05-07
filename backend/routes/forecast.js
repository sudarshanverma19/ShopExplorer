const express = require('express');
const axios = require('axios');
const multer = require('multer');
const FormData = require('form-data');
const router = express.Router();

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:5000';

// Multer config — store uploaded files in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'application/csv'
    ];
    if (allowed.includes(file.mimetype) || file.originalname.match(/\.(xlsx|xls|csv)$/i)) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel (.xlsx, .xls) and CSV files are allowed'), false);
    }
  }
});

// Upload Excel/CSV and get forecasts
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Build form data to forward to ML service
    const formData = new FormData();
    formData.append('file', req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype
    });

    if (req.body.forecastDays) {
      formData.append('forecastDays', req.body.forecastDays);
    }
    if (req.body.currentStock) {
      formData.append('currentStock', req.body.currentStock);
    }

    const response = await axios.post(
      `${ML_SERVICE_URL}/api/forecast/upload`,
      formData,
      {
        headers: formData.getHeaders(),
        timeout: 120000, // 2 min for large files
        maxContentLength: 50 * 1024 * 1024
      }
    );

    res.json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    console.error('ML service error (upload):', error.message);
    res.status(503).json({ error: 'ML forecasting service is unavailable', details: error.message });
  }
});

// Download Excel template
router.get('/template', async (req, res) => {
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/api/forecast/template`, {
      responseType: 'arraybuffer',
      timeout: 10000
    });

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="BrowseCart_Transaction_Template.xlsx"'
    });
    res.send(Buffer.from(response.data));
  } catch (error) {
    console.error('ML service error (template):', error.message);
    res.status(503).json({ error: 'ML forecasting service is unavailable' });
  }
});

// Health check
router.get('/health', async (req, res) => {
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/api/forecast/health`, { timeout: 5000 });
    res.json(response.data);
  } catch (error) {
    res.status(503).json({ status: 'unavailable', error: 'ML service is not running' });
  }
});

module.exports = router;
