// In production this would be a database (e.g. Aurora RDS).
// Using in-memory data here to keep the focus on architecture.
const PRODUCTS = [
  { id: '1', name: 'Mechanical Keyboard Pro', category: 'electronics', price: 149.99, stock: 50, rating: 4.7, tags: ['keyboard', 'mechanical', 'gaming'] },
  { id: '2', name: 'Ergonomic Mouse', category: 'electronics', price: 79.99, stock: 120, rating: 4.5, tags: ['mouse', 'ergonomic', 'wireless'] },
  { id: '3', name: 'USB-C Hub 7-in-1', category: 'electronics', price: 49.99, stock: 200, rating: 4.3, tags: ['hub', 'usb-c', 'accessories'] },
  { id: '4', name: 'Standing Desk Mat', category: 'furniture', price: 39.99, stock: 75, rating: 4.6, tags: ['mat', 'standing', 'ergonomic'] },
  { id: '5', name: '4K Monitor 27"', category: 'electronics', price: 399.99, stock: 30, rating: 4.8, tags: ['monitor', '4k', 'display'] },
  { id: '6', name: 'Noise Cancelling Headphones', category: 'electronics', price: 249.99, stock: 60, rating: 4.9, tags: ['headphones', 'noise-cancelling', 'wireless'] },
  { id: '7', name: 'Laptop Stand Adjustable', category: 'furniture', price: 59.99, stock: 90, rating: 4.4, tags: ['stand', 'laptop', 'ergonomic'] },
  { id: '8', name: 'Webcam 1080p', category: 'electronics', price: 89.99, stock: 45, rating: 4.2, tags: ['webcam', '1080p', 'streaming'] }
];

function search({ query = '', category = '', minPrice, maxPrice, page = 1, limit = 10 }) {
  let results = [...PRODUCTS];

  if (query) {
    const q = query.toLowerCase();
    results = results.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.tags.some(t => t.includes(q))
    );
  }

  if (category) {
    results = results.filter(p => p.category === category.toLowerCase());
  }

  if (minPrice !== undefined) {
    results = results.filter(p => p.price >= parseFloat(minPrice));
  }

  if (maxPrice !== undefined) {
    results = results.filter(p => p.price <= parseFloat(maxPrice));
  }

  const total = results.length;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const items = results.slice(offset, offset + parseInt(limit));

  return {
    items,
    pagination: {
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      pages: Math.ceil(total / parseInt(limit))
    }
  };
}

function getById(id) {
  return PRODUCTS.find(p => p.id === id) || null;
}

module.exports = { search, getById };
