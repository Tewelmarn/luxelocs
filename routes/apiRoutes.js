// routes/apiRoutes.js
const express = require('express');
const router  = express.Router();
const db      = require('../database/db');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { isAdmin } = require('../middleware/auth');

// ── Multer setup (image & video uploads) ─────────────────────
const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename:    (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e6);
    cb(null, unique + path.extname(file.originalname).toLowerCase());
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB (covers videos)
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp|gif|mp4|mov|webm/;
    const ext     = path.extname(file.originalname).toLowerCase().replace('.','');
    allowed.test(ext) ? cb(null, true) : cb(new Error('File type not allowed'));
  }
});

// ── Health check ─────────────────────────────────────────────
router.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'LuxeLocs API is running' });
});

// ════════════════════════════════════════════════════════════
// SERVICES
// ════════════════════════════════════════════════════════════

// GET all services
router.get('/services', (req, res) => {
  const rows = db.prepare('SELECT * FROM services ORDER BY category, id').all();
  res.json(rows);
});

// POST create service
router.post('/services', isAdmin, (req, res) => {
  const { category, name, price_min, price_max } = req.body;
  if (!category || !name || !price_min) {
    return res.status(400).json({ error: 'category, name and price_min are required' });
  }
  const result = db.prepare(
    'INSERT INTO services (category, name, price_min, price_max) VALUES (?, ?, ?, ?)'
  ).run(category, name, price_min, price_max || null);
  res.json({ id: result.lastInsertRowid, message: 'Service created' });
});

// PUT update service
router.put('/services/:id', isAdmin, (req, res) => {
  const { category, name, price_min, price_max } = req.body;
  db.prepare(
    'UPDATE services SET category=?, name=?, price_min=?, price_max=? WHERE id=?'
  ).run(category, name, price_min, price_max || null, req.params.id);
  res.json({ message: 'Service updated' });
});

// PATCH toggle service active/inactive
router.patch('/services/:id/toggle', isAdmin, (req, res) => {
  const svc = db.prepare('SELECT is_active FROM services WHERE id=?').get(req.params.id);
  if (!svc) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE services SET is_active=? WHERE id=?').run(svc.is_active ? 0 : 1, req.params.id);
  res.json({ message: 'Toggled', is_active: svc.is_active ? 0 : 1 });
});

// DELETE service
router.delete('/services/:id', isAdmin, (req, res) => {
  db.prepare('DELETE FROM services WHERE id=?').run(req.params.id);
  res.json({ message: 'Service deleted' });
});

// ════════════════════════════════════════════════════════════
// GALLERY SECTIONS
// ════════════════════════════════════════════════════════════

// GET all sections (with media count)
router.get('/gallery/sections', (req, res) => {
  const rows = db.prepare(`
    SELECT gs.*, COUNT(g.id) as media_count
    FROM gallery_sections gs
    LEFT JOIN gallery g ON g.section_id = gs.id
    GROUP BY gs.id
    ORDER BY gs.sort_order, gs.id
  `).all();
  res.json(rows);
});

// POST create section
router.post('/gallery/sections', isAdmin, (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Section name is required' });

  try {
    const result = db.prepare(
      'INSERT INTO gallery_sections (name, description) VALUES (?, ?)'
    ).run(name.trim(), description?.trim() || null);
    res.json({ id: result.lastInsertRowid, message: 'Section created' });
  } catch (e) {
    res.status(400).json({ error: 'A section with that name already exists' });
  }
});

// PUT rename section
router.put('/gallery/sections/:id', isAdmin, (req, res) => {
  const { name, description } = req.body;
  db.prepare(
    'UPDATE gallery_sections SET name=?, description=? WHERE id=?'
  ).run(name, description || null, req.params.id);
  res.json({ message: 'Section updated' });
});

// DELETE section (cascades to all media inside)
router.delete('/gallery/sections/:id', isAdmin, (req, res) => {
  // Also delete files from disk
  const media = db.prepare('SELECT filename FROM gallery WHERE section_id=?').all(req.params.id);
  media.forEach(m => {
    const filePath = path.join(uploadDir, m.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  });
  db.prepare('DELETE FROM gallery_sections WHERE id=?').run(req.params.id);
  res.json({ message: 'Section and all media deleted' });
});

// ════════════════════════════════════════════════════════════
// GALLERY MEDIA
// ════════════════════════════════════════════════════════════

// GET all media in a section
router.get('/gallery/sections/:id/media', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM gallery WHERE section_id=? ORDER BY uploaded_at DESC'
  ).all(req.params.id);
  res.json(rows);
});

// GET all media (for public gallery page)
router.get('/gallery', (req, res) => {
  const rows = db.prepare(`
    SELECT g.*, gs.name as section_name
    FROM gallery g
    JOIN gallery_sections gs ON gs.id = g.section_id
    ORDER BY gs.sort_order, g.uploaded_at DESC
  `).all();
  res.json(rows);
});

// POST upload media to a section
router.post('/gallery/sections/:id/media', isAdmin, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const ext       = path.extname(req.file.filename).toLowerCase();
  const videoExts = ['.mp4', '.mov', '.webm'];
  const mediaType = videoExts.includes(ext) ? 'video' : 'image';

  const result = db.prepare(
    'INSERT INTO gallery (section_id, filename, media_type, caption) VALUES (?, ?, ?, ?)'
  ).run(req.params.id, req.file.filename, mediaType, req.body.caption || null);

  res.json({ id: result.lastInsertRowid, filename: req.file.filename, mediaType });
});

// DELETE media item
router.delete('/gallery/media/:id', isAdmin, (req, res) => {
  const item = db.prepare('SELECT filename FROM gallery WHERE id=?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Not found' });

  const filePath = path.join(uploadDir, item.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

  db.prepare('DELETE FROM gallery WHERE id=?').run(req.params.id);
  res.json({ message: 'Media deleted' });
});

// ════════════════════════════════════════════════════════════
// SITE CONTENT
// ════════════════════════════════════════════════════════════

// GET all content
router.get('/content', (req, res) => {
  const rows = db.prepare('SELECT * FROM site_content ORDER BY key').all();
  res.json(rows);
});

// PUT update multiple content items
router.put('/content', isAdmin, (req, res) => {
  const { updates } = req.body;
  if (!Array.isArray(updates)) return res.status(400).json({ error: 'Invalid payload' });

  const stmt = db.prepare('UPDATE site_content SET value=? WHERE key=?');
  const updateAll = db.transaction(() => {
    updates.forEach(({ key, value }) => stmt.run(value, key));
  });
  updateAll();
  res.json({ message: 'Content saved' });
});
// ════════════════════════════════════════════════════════════
// TESTIMONIALS
// ════════════════════════════════════════════════════════════

// GET all testimonials (public)
router.get('/testimonials', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM testimonials ORDER BY created_at DESC'
  ).all();
  res.json(rows);
});

// GET active testimonials only (for homepage)
router.get('/testimonials/active', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM testimonials WHERE is_active = 1 ORDER BY created_at DESC'
  ).all();
  res.json(rows);
});

// POST create testimonial
router.post('/testimonials', isAdmin, upload.single('file'), (req, res) => {
  const { client_name, text } = req.body;
  if (!client_name || !text) {
    return res.status(400).json({ error: 'client_name and text are required' });
  }

  let media_filename = null;
  let media_type     = null;

  if (req.file) {
    const ext       = path.extname(req.file.filename).toLowerCase();
    const videoExts = ['.mp4', '.mov', '.webm'];
    media_filename  = req.file.filename;
    media_type      = videoExts.includes(ext) ? 'video' : 'image';
  }

  const result = db.prepare(`
    INSERT INTO testimonials (client_name, text, media_filename, media_type)
    VALUES (?, ?, ?, ?)
  `).run(client_name, text, media_filename, media_type);

  res.json({ id: result.lastInsertRowid, message: 'Testimonial created' });
});

// PUT update testimonial
router.put('/testimonials/:id', isAdmin, (req, res) => {
  const { client_name, text, is_active } = req.body;
  db.prepare(`
    UPDATE testimonials SET client_name=?, text=?, is_active=? WHERE id=?
  `).run(client_name, text, is_active ? 1 : 0, req.params.id);
  res.json({ message: 'Testimonial updated' });
});
// PATCH toggle testimonial visibility
router.patch('/testimonials/:id/toggle', isAdmin, (req, res) => {
  const item = db.prepare('SELECT is_active FROM testimonials WHERE id=?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE testimonials SET is_active=? WHERE id=?').run(item.is_active ? 0 : 1, req.params.id);
  res.json({ message: 'Toggled', is_active: item.is_active ? 0 : 1 });
});

// DELETE testimonial
router.delete('/testimonials/:id', isAdmin, (req, res) => {
  const item = db.prepare('SELECT media_filename FROM testimonials WHERE id=?').get(req.params.id);
  if (item?.media_filename) {
    const filePath = path.join(uploadDir, item.media_filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  db.prepare('DELETE FROM testimonials WHERE id=?').run(req.params.id);
  res.json({ message: 'Testimonial deleted' });
});

// ════════════════════════════════════════════════════════════
// ANNOUNCEMENTS
// ════════════════════════════════════════════════════════════

// GET all announcements (public)
router.get('/announcements', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM announcements ORDER BY created_at DESC'
  ).all();
  res.json(rows);
});

// POST create announcement
router.post('/announcements', isAdmin, upload.single('file'), (req, res) => {
  const { title, body } = req.body;
  if (!title) {
    return res.status(400).json({ error: 'title is required' });
  }

  let media_filename = null;
  let media_type     = null;

  if (req.file) {
    const ext       = path.extname(req.file.filename).toLowerCase();
    const videoExts = ['.mp4', '.mov', '.webm'];
    media_filename  = req.file.filename;
    media_type      = videoExts.includes(ext) ? 'video' : 'image';
  }

  const result = db.prepare(`
    INSERT INTO announcements (title, body, media_filename, media_type)
    VALUES (?, ?, ?, ?)
  `).run(title, body || null, media_filename, media_type);

  res.json({ id: result.lastInsertRowid, message: 'Announcement created' });
});

// PUT update announcement
router.put('/announcements/:id', isAdmin, (req, res) => {
  const { title, body } = req.body;
  db.prepare(`
    UPDATE announcements SET title=?, body=? WHERE id=?
  `).run(title, body || null, req.params.id);
  res.json({ message: 'Announcement updated' });
});

// DELETE announcement
router.delete('/announcements/:id', isAdmin, (req, res) => {
  const item = db.prepare('SELECT media_filename FROM announcements WHERE id=?').get(req.params.id);
  if (item?.media_filename) {
    const filePath = path.join(uploadDir, item.media_filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  db.prepare('DELETE FROM announcements WHERE id=?').run(req.params.id);
  res.json({ message: 'Announcement deleted' });
});

// POST upload hero background image
router.post('/content/hero-bg', isAdmin, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const ext       = path.extname(req.file.filename).toLowerCase();
  const allowed   = ['.jpg', '.jpeg', '.png', '.webp'];
  if (!allowed.includes(ext)) {
    fs.unlinkSync(path.join(uploadDir, req.file.filename));
    return res.status(400).json({ error: 'Only image files allowed for hero background' });
  }

  // Save filename to site_content
  db.prepare('UPDATE site_content SET value=? WHERE key=?').run(req.file.filename, 'hero_bg_image');
  db.prepare('UPDATE site_content SET value=? WHERE key=?').run('image', 'hero_bg_type');

  res.json({ filename: req.file.filename, message: 'Hero background updated' });
});

// ════════════════════════════════════════════════════════════
// PRODUCTS
// ════════════════════════════════════════════════════════════

// GET all active products (public)
router.get('/products', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM products ORDER BY category, id'
  ).all();
  res.json(rows);
});

// GET active products only (for public shop page)
router.get('/products/active', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM products WHERE is_active = 1 ORDER BY category, id'
  ).all();
  res.json(rows);
});

// POST create product
router.post('/products', isAdmin, upload.single('file'), (req, res) => {
  const { category, name, description, price } = req.body;
  if (!category || !name || !price) {
    return res.status(400).json({ error: 'category, name and price are required' });
  }

  let image_filename = null;
  if (req.file) image_filename = req.file.filename;

  const result = db.prepare(`
    INSERT INTO products (category, name, description, price, image_filename)
    VALUES (?, ?, ?, ?, ?)
  `).run(category, name, description || null, price, image_filename);

  res.json({ id: result.lastInsertRowid, message: 'Product created' });
});

// PUT update product (with optional image replacement)
router.put('/products/:id', isAdmin, upload.single('file'), (req, res) => {
  const { category, name, description, price } = req.body;
  const product = db.prepare('SELECT image_filename FROM products WHERE id=?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Not found' });

  let image_filename = product.image_filename;

  if (req.file) {
    // Delete old image if it exists
    if (product.image_filename) {
      const oldPath = path.join(uploadDir, product.image_filename);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    image_filename = req.file.filename;
  }

  db.prepare(`
    UPDATE products SET category=?, name=?, description=?, price=?, image_filename=? WHERE id=?
  `).run(category, name, description || null, price, image_filename, req.params.id);
  res.json({ message: 'Product updated' });
});

// PATCH toggle product active/inactive
router.patch('/products/:id/toggle', isAdmin, (req, res) => {
  const product = db.prepare('SELECT is_active FROM products WHERE id=?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE products SET is_active=? WHERE id=?').run(product.is_active ? 0 : 1, req.params.id);
  res.json({ message: 'Toggled', is_active: product.is_active ? 0 : 1 });
});
// PATCH toggle product in_stock
router.patch('/products/:id/stock', isAdmin, (req, res) => {
  const product = db.prepare('SELECT in_stock FROM products WHERE id=?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE products SET in_stock=? WHERE id=?').run(product.in_stock ? 0 : 1, req.params.id);
  res.json({ message: 'Toggled', in_stock: product.in_stock ? 0 : 1 });
});
// DELETE product
router.delete('/products/:id', isAdmin, (req, res) => {
  const item = db.prepare('SELECT image_filename FROM products WHERE id=?').get(req.params.id);
  if (item?.image_filename) {
    const filePath = path.join(uploadDir, item.image_filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
  res.json({ message: 'Product deleted' });
});
// ════════════════════════════════════════════════════════════
// BOOKINGS
// ════════════════════════════════════════════════════════════

// GET all bookings (admin)
router.get('/bookings', isAdmin, (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM bookings ORDER BY created_at DESC'
  ).all();
  res.json(rows);
});

// POST create booking (public)
router.post('/bookings', (req, res) => {
  const { client_name, whatsapp, service, location_type, location_detail, preferred_date, preferred_time } = req.body;

  if (!client_name || !whatsapp || !service || !location_type || !preferred_date || !preferred_time) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  if (location_type === 'House Call' && !location_detail) {
    return res.status(400).json({ error: 'Please provide your location for house call service.' });
  }

  const result = db.prepare(`
    INSERT INTO bookings (client_name, whatsapp, service, location_type, location_detail, preferred_date, preferred_time)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(client_name, whatsapp, service, location_type, location_detail || null, preferred_date, preferred_time);

  res.json({ id: result.lastInsertRowid, message: 'Booking submitted!' });
});

// PATCH update booking status
router.patch('/bookings/:id/status', isAdmin, (req, res) => {
  const { status } = req.body;
  const allowed = ['pending', 'confirmed', 'completed', 'cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  db.prepare('UPDATE bookings SET status=? WHERE id=?').run(status, req.params.id);
  res.json({ message: 'Status updated' });
});

// DELETE booking
router.delete('/bookings/:id', isAdmin, (req, res) => {
  db.prepare('DELETE FROM bookings WHERE id=?').run(req.params.id);
  res.json({ message: 'Booking deleted' });
});
module.exports = router;