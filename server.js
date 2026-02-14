require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const File = require('./models/File'); // your file schema

const app = express();

// ----------------------
// 1️⃣ Middleware
app.use(express.json()); // must be before routes

// ----------------------
// 2️⃣ Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// ----------------------
// 3️⃣ MongoDB connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
// ----------------------
// 4️⃣ Routes

// POST /upload (only one, with validation & DB save)
app.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

    // Validate file type
    const allowedTypes = ['image/png', 'image/jpeg', 'application/pdf'];
    if (!allowedTypes.includes(req.file.mimetype)) {
      return res.status(400).json({ message: 'Invalid file type' });
    }

    // Validate file size (max 5MB)
    const MAX_SIZE = 5 * 1024 * 1024;
    if (req.file.size > MAX_SIZE) {
      return res.status(400).json({ message: 'File too large' });
    }

    console.log(req.file);

    // Save metadata using schema fields
    const file = new File({
      fileName: req.file.originalname,
      filePath: req.file.path,
      fileSize: req.file.size,
      fileType: req.file.mimetype.split('/')[1]
    });

    await file.save();

    res.status(200).json({
      message: 'File uploaded successfully',
      file: {
        id: file._id,
        name: file.fileName,
        size: file.fileSize,
        type: file.fileType,
        url: `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`
      }
    });
  } catch (err) {
    console.error("FULL ERROR:", err);
    res.status(500).json({ error: err.message });
  }
});
// <<< ADD GET /files ROUTE HERE >>> after POST /upload
app.get('/files', async (req, res) => {
  try {
    const { type, minSize, maxSize, sortBy = 'uploadDate', order = 'desc', page = 1, limit = 10 } = req.query;

    const filter = {};
    if (type) filter.fileType = type;
    if (minSize) filter.fileSize = { ...filter.fileSize, $gte: parseInt(minSize) };
    if (maxSize) filter.fileSize = { ...filter.fileSize, $lte: parseInt(maxSize) };

    const sortOrder = order === 'asc' ? 1 : -1;

    const total = await File.countDocuments(filter);
    const files = await File.find(filter)
      .sort({ [sortBy]: sortOrder })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    // ✅ Add direct URL to each file
    const filesWithUrl = files.map(file => ({
      id: file._id,
      name: file.fileName,
      size: file.fileSize,
      type: file.fileType,
      url: `${req.protocol}://${req.get('host')}/uploads/${path.basename(file.filePath)}`,
      uploadDate: file.uploadDate // if you have this field
    }));

    res.json({
      totalRecords: total,
      totalPages: Math.ceil(total / limit),
      page: parseInt(page),
      files: filesWithUrl
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});
// <<< ADD GET /files/:id ROUTE HERE >>> after GET /files
app.get('/files/:id', async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ message: 'File not found' });
    res.json(file);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.use((req, res, next) => {
  console.log(`Unmatched request: ${req.method} ${req.url}`);
  next();
});
app.use('/uploads', express.static('uploads'));
// ----------------------
// 5️⃣ Error handling for unknown routes
app.use((req, res) => res.status(404).json({ message: 'Route not found' }));

// ----------------------
// 6️⃣ Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));