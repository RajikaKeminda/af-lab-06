const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const { posts, uuidv4 } = require('../data/store');
const { authenticate, authenticateView } = require('../middleware/auth');

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../public/uploads'));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed.'));
  }
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

// =====================
// VIEW ROUTES
// =====================

// GET / - home page with all posts (paginated)
router.get('/', authenticateView, (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = 5;
  const sortedPosts = [...posts].reverse();
  const total = sortedPosts.length;
  const totalPages = Math.ceil(total / limit);
  const pagePosts = sortedPosts.slice((page - 1) * limit, page * limit);

  res.render('index', {
    user: req.user,
    posts: pagePosts,
    currentPage: page,
    totalPages,
    total,
  });
});

// GET /posts/new - render create post form
router.get('/posts/new', authenticateView, (req, res) => {
  res.render('post-form', { user: req.user, post: null, error: null });
});

// POST /posts - create a post (with optional image)
router.post('/posts', authenticateView, upload.single('image'), (req, res) => {
  const { title, content } = req.body;

  if (!title || !content) {
    return res.render('post-form', { user: req.user, post: null, error: 'Title and content are required.' });
  }

  const newPost = {
    id: uuidv4(),
    title,
    content,
    image: req.file ? `/uploads/${req.file.filename}` : null,
    author: req.user.username,
    authorId: req.user.id,
    likes: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  posts.push(newPost);
  res.redirect('/');
});

// GET /posts/:id - view single post
router.get('/posts/:id', authenticateView, (req, res) => {
  const post = posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).render('404', { user: req.user });
  res.render('post-detail', { user: req.user, post });
});

// GET /posts/:id/edit - render edit form
router.get('/posts/:id/edit', authenticateView, (req, res) => {
  const post = posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).render('404', { user: req.user });
  if (post.authorId !== req.user.id) return res.status(403).send('Forbidden');
  res.render('post-form', { user: req.user, post, error: null });
});

// POST /posts/:id/update - update post (method override via _method)
router.post('/posts/:id/update', authenticateView, upload.single('image'), (req, res) => {
  const post = posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).send('Post not found.');
  if (post.authorId !== req.user.id) return res.status(403).send('Forbidden');

  const { title, content } = req.body;
  if (!title || !content) {
    return res.render('post-form', { user: req.user, post, error: 'Title and content are required.' });
  }

  post.title = title;
  post.content = content;
  if (req.file) {
    post.image = `/uploads/${req.file.filename}`;
  }
  post.updatedAt = new Date().toISOString();

  res.redirect(`/posts/${post.id}`);
});

// POST /posts/:id/delete - delete post
router.post('/posts/:id/delete', authenticateView, (req, res) => {
  const index = posts.findIndex(p => p.id === req.params.id);
  if (index === -1) return res.status(404).send('Post not found.');
  if (posts[index].authorId !== req.user.id) return res.status(403).send('Forbidden');

  posts.splice(index, 1);
  res.redirect('/');
});

// POST /posts/:id/like - toggle like
router.post('/posts/:id/like', authenticateView, (req, res) => {
  const post = posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).send('Post not found.');

  const likeIndex = post.likes.indexOf(req.user.id);
  if (likeIndex === -1) {
    post.likes.push(req.user.id);
  } else {
    post.likes.splice(likeIndex, 1);
  }

  const referer = req.headers.referer || '/';
  res.redirect(referer);
});

// =====================
// API ROUTES
// =====================

// GET /api/posts - get all posts (paginated)
router.get('/api/posts', authenticate, (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const sortedPosts = [...posts].reverse();
  const total = sortedPosts.length;
  const totalPages = Math.ceil(total / limit);
  const pagePosts = sortedPosts.slice((page - 1) * limit, page * limit);

  res.json({
    posts: pagePosts,
    pagination: { page, limit, total, totalPages },
  });
});

// GET /api/posts/:id - get single post
router.get('/api/posts/:id', authenticate, (req, res) => {
  const post = posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  res.json(post);
});

// POST /api/posts - create a post
router.post('/api/posts', authenticate, upload.single('image'), (req, res) => {
  const { title, content } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required.' });
  }

  const newPost = {
    id: uuidv4(),
    title,
    content,
    image: req.file ? `/uploads/${req.file.filename}` : null,
    author: req.user.username,
    authorId: req.user.id,
    likes: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  posts.push(newPost);
  res.status(201).json({ message: 'Post created successfully.', post: newPost });
});

// PUT /api/posts/:id - update a post
router.put('/api/posts/:id', authenticate, upload.single('image'), (req, res) => {
  const post = posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.authorId !== req.user.id) return res.status(403).json({ error: 'Forbidden.' });

  const { title, content } = req.body;
  if (title) post.title = title;
  if (content) post.content = content;
  if (req.file) post.image = `/uploads/${req.file.filename}`;
  post.updatedAt = new Date().toISOString();

  res.json({ message: 'Post updated successfully.', post });
});

// DELETE /api/posts/:id - delete a post
router.delete('/api/posts/:id', authenticate, (req, res) => {
  const index = posts.findIndex(p => p.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Post not found.' });
  if (posts[index].authorId !== req.user.id) return res.status(403).json({ error: 'Forbidden.' });

  const deleted = posts.splice(index, 1);
  res.json({ message: 'Post deleted successfully.', post: deleted[0] });
});

// POST /api/posts/:id/like - toggle like
router.post('/api/posts/:id/like', authenticate, (req, res) => {
  const post = posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const likeIndex = post.likes.indexOf(req.user.id);
  let action;
  if (likeIndex === -1) {
    post.likes.push(req.user.id);
    action = 'liked';
  } else {
    post.likes.splice(likeIndex, 1);
    action = 'unliked';
  }

  res.json({ message: `Post ${action}.`, likes: post.likes.length });
});

module.exports = router;
