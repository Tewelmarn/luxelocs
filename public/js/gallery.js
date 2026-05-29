// Fetch gallery images from API and render them
async function loadGallery() {
  try {
    const res  = await fetch('/api/gallery');
    const data = await res.json();

    const grid  = document.getElementById('galleryGrid');
    const empty = document.getElementById('galleryEmpty');

    if (!data.images || data.images.length === 0) {
      empty.style.display = 'block';
      return;
    }

    empty.style.display = 'none';

    data.images.forEach(img => {
      const item = document.createElement('div');
      item.className = 'gallery-item';
      item.innerHTML = `
        <img src="/uploads/${img.filename}" alt="${img.caption || 'LuxeLocs Gallery'}"/>
        <div class="gallery-item-overlay">
          <span class="gallery-item-caption">${img.caption || ''}</span>
        </div>
      `;
      item.addEventListener('click', () => openLightbox(img));
      grid.appendChild(item);
    });

  } catch (err) {
    console.log('Gallery not loaded yet:', err.message);
  }
}

// Lightbox
function openLightbox(img) {
  const lightbox = document.getElementById('lightbox');
  document.getElementById('lightboxImg').src    = `/uploads/${img.filename}`;
  document.getElementById('lightboxCaption').textContent = img.caption || '';
  lightbox.classList.add('active');
}

document.getElementById('lightboxClose')?.addEventListener('click', () => {
  document.getElementById('lightbox').classList.remove('active');
});

document.getElementById('lightbox')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    e.currentTarget.classList.remove('active');
  }
});

loadGallery();