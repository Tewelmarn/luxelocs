const express = require('express');
const path    = require('path');
const router  = express.Router();

router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'views', 'index.html'));
});

router.get('/services', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'views', 'services.html'));
});

router.get('/gallery', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'views', 'gallery.html'));
});

router.get('/book', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'views', 'book.html'));
});

router.get('/contact', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'views', 'contact.html'));
});

router.get('/shop', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'views', 'shop.html'));
});

module.exports = router;