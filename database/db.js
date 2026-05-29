const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

// Path to the SQLite database file
const dbPath = path.join(__dirname, 'luxelocs.db');

// Connect to (or create) the database
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

// Read and run the schema file to create tables
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// ── Migrations: add new columns/tables to existing database ──

// Add section_id to gallery if it doesn't exist yet
const galleryColumns = db.pragma('table_info(gallery)');
const hasSectionId   = galleryColumns.some(col => col.name === 'section_id');
if (!hasSectionId) {
  db.exec(`
    ALTER TABLE gallery ADD COLUMN section_id INTEGER REFERENCES gallery_sections(id) ON DELETE CASCADE;
    ALTER TABLE gallery ADD COLUMN media_type TEXT NOT NULL DEFAULT 'image';
  `);
  console.log('✅ Gallery table migrated — section_id and media_type added');
}

// Create testimonials table if it doesn't exist
const testimonialTableExists = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' AND name='testimonials'"
).get();
if (!testimonialTableExists) {
  db.exec(`
    CREATE TABLE testimonials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_name TEXT NOT NULL,
      text TEXT NOT NULL,
      media_filename TEXT,
      media_type TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);
  console.log('✅ Testimonials table created');
}

// Create announcements table if it doesn't exist
const announcementTableExists = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' AND name='announcements'"
).get();
if (!announcementTableExists) {
  db.exec(`
    CREATE TABLE announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT,
      media_filename TEXT,
      media_type TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);
  console.log('✅ Announcements table created');
}

// ── Migrate: add hero background content keys if missing ────
const heroBgType = db.prepare("SELECT * FROM site_content WHERE key = 'hero_bg_type'").get();
if (!heroBgType) {
  db.prepare("INSERT INTO site_content (key, value) VALUES (?, ?)").run('hero_bg_type', 'gradient');
  db.prepare("INSERT INTO site_content (key, value) VALUES (?, ?)").run('hero_bg_image', '');
  console.log('✅ Hero background content keys added');
}

// ── Seed default admin account ──────────────────────────────
const existingAdmin = db.prepare('SELECT * FROM admin WHERE username = ?').get('admin');
if (!existingAdmin) {
  const hashedPassword = bcrypt.hashSync('luxelocs2024', 10);
  db.prepare('INSERT INTO admin (username, password) VALUES (?, ?)').run('admin', hashedPassword);
  console.log('✅ Default admin created → username: admin | password: luxelocs2024');
}

// ── Seed default services ────────────────────────────────────
const existingServices = db.prepare('SELECT * FROM services').all();
if (existingServices.length === 0) {
  const insert = db.prepare(`
    INSERT INTO services (category, name, price_min, price_max)
    VALUES (?, ?, ?, ?)
  `);

  const services = [
    // Permanent Dreadlocks
    ['Permanent Dreadlocks', 'Loc Installation',   400, 450],
    ['Permanent Dreadlocks', 'Starter Loc',        100, 150],
    ['Permanent Dreadlocks', 'Loc Maintenance',    100, 150],

    // Temporary Dreadlocks
    ['Temporary Dreadlocks', 'Dreadlock Straight', 150, null],
    ['Temporary Dreadlocks', 'Dreadlock Short',    150, null],
    ['Temporary Dreadlocks', 'Gypsy Riverlock',    150, null],
    ['Temporary Dreadlocks', 'Goddess Loc',        150, null],

    // Braids
    ['Braids', 'Knotless Braids', 180, null],
    ['Braids', 'Goddess Braids',  180, null],
    ['Braids', 'Fulani Braids',   180, null],
    ['Braids', 'Crochet Braid',   180, null],

    // Weave-On
    ['Weave-On', 'Weave-On Straight', 150, null],
    ['Weave-On', 'Weave-On Curl',     150, null],
    ['Weave-On', 'Weave-On Short',    150, null],

    // Twists
    ['Twists', 'Mini-Twists',   180, null],
    ['Twists', 'Medium-Twists', 180, null],
    ['Twists', 'Jumbo-Twists',  180, null],

    // Customize Home-made Wigs
    ['Customize Home-made Wigs', 'Long Wigs (Straight & Curly)', 120, null],
    ['Customize Home-made Wigs', 'Short Wigs',                   120, null],
  ];

  services.forEach(s => insert.run(...s));
  console.log('✅ Default services seeded');
}

// ── Seed house call zones ─────────────────────────────────────
const existingZones = db.prepare('SELECT * FROM house_call_zones').all();
if (existingZones.length === 0) {
  const insertZone = db.prepare(`
    INSERT INTO house_call_zones (zone_name, price)
    VALUES (?, ?)
  `);

  const zones = [
    ['Within Lae City',                          20],
    ['Munum, Nadzap, Markham Bridge',            30],
    ['Erap, 40-Mile, Gabensis, Situm',           50],
    ['Mutzing, Zenag',                           70],
    ['Waterise, Ramu, Bulolo',                  120],
  ];

  zones.forEach(z => insertZone.run(...z));
  console.log('✅ House call zones seeded');
}

// ── Seed default site content ────────────────────────────────
const existingContent = db.prepare("SELECT * FROM site_content WHERE key = 'hero_tagline'").get();
if (!existingContent) {
  const insertContent = db.prepare('INSERT INTO site_content (key, value) VALUES (?, ?)');

  insertContent.run('hero_tagline',   'Luxury Locs. Timeless Style. Confident You.');
  insertContent.run('hero_subtitle',  'Professional dreadlock services in Lae, PNG.');
  insertContent.run('about_text',     'LuxeLocs is a home-based studio at 4-Mile, Lae, specialising in premium dreadlock installations and maintenance.');
  insertContent.run('business_hours', 'Monday – Saturday: 9:00 AM – 6:00 PM | Sunday: By appointment only');
  insertContent.run('location',       '4-Mile, Lae, Papua New Guinea');
  insertContent.run('hero_bg_type',  'gradient'); // 'gradient' or 'image'
  insertContent.run('hero_bg_image', '');          // filename of uploaded image

  console.log('✅ Default site content seeded');
}
// ── Migrate: create products table if missing ────────────────
const productsTableExists = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' AND name='products'"
).get();
if (!productsTableExists) {
  db.exec(`
    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      price INTEGER NOT NULL,
      image_filename TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);
  console.log('✅ Products table created');
}
// ── Migrate: add in_stock column to products if missing ──────
const productColumns = db.pragma('table_info(products)');
const hasInStock = productColumns.some(col => col.name === 'in_stock');
if (!hasInStock) {
  db.exec('ALTER TABLE products ADD COLUMN in_stock INTEGER DEFAULT 1');
  console.log('✅ Products table migrated — in_stock column added');
}
// ── Migrate: create bookings table if missing ────────────────
const bookingsTableExists = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' AND name='bookings'"
).get();
if (!bookingsTableExists) {
  db.exec(`
    CREATE TABLE bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_name TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      service TEXT NOT NULL,
      location_type TEXT NOT NULL,
      location_detail TEXT,
      preferred_date TEXT NOT NULL,
      preferred_time TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);
  console.log('✅ Bookings table created');
}
module.exports = db;