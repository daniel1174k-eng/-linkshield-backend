const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'linkshield-secret-key-2024';

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage (replace with database in production)
let users = [];
let links = [];

// Authentication middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
};

// Routes

// Health check
app.get('/', (req, res) => {
  res.json({ 
    message: 'Linkshield Backend API is running!',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// User Registration
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Check if user exists
    const existingUser = users.find(user => user.email === email);
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists with this email' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = {
      id: uuidv4(),
      name,
      email,
      password: hashedPassword,
      plan: 'pro',
      createdAt: new Date().toISOString(),
      credits: 100
    };

    users.push(user);

    // Generate token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'Account created successfully!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        plan: user.plan,
        credits: user.credits
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// User Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user
    const user = users.find(user => user.email === email);
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Check password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Generate token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        plan: user.plan,
        credits: user.credits
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user profile
app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = users.find(u => u.id === req.user.userId);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      plan: user.plan,
      credits: user.credits,
      createdAt: user.createdAt
    }
  });
});

// Create Link
app.post('/api/links', authenticateToken, (req, res) => {
  try {
    const { name, destination, slug, geoBlock, cloaking, password } = req.body;
    
    if (!name || !destination) {
      return res.status(400).json({ error: 'Name and destination URL are required' });
    }

    const user = users.find(u => u.id === req.user.userId);
    if (user.credits <= 0) {
      return res.status(400).json({ error: 'Insufficient credits' });
    }

    // Use credits
    user.credits--;

    const link = {
      id: uuidv4(),
      userId: req.user.userId,
      name,
      destination,
      slug: slug || Math.random().toString(36).substring(2, 10),
      shortUrl: `https://linkshield.bio/${slug || Math.random().toString(36).substring(2, 10)}`,
      geoBlock: geoBlock || { enabled: false, blockedCountries: [], redirect: '' },
      cloaking: cloaking || { enabled: false, redirect: '' },
      password: password || { enabled: false, value: '' },
      active: true,
      clicks: 0,
      uniqueClicks: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    links.push(link);

    res.status(201).json({
      message: 'Link created successfully!',
      link,
      remainingCredits: user.credits
    });
  } catch (error) {
    console.error('Create link error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user links
app.get('/api/links', authenticateToken, (req, res) => {
  try {
    const userLinks = links.filter(link => link.userId === req.user.userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    res.json(userLinks);
  } catch (error) {
    console.error('Get links error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update link
app.put('/api/links/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const linkIndex = links.findIndex(link => link.id === id && link.userId === req.user.userId);
    
    if (linkIndex === -1) {
      return res.status(404).json({ error: 'Link not found' });
    }

    links[linkIndex] = { 
      ...links[linkIndex], 
      ...req.body,
      updatedAt: new Date().toISOString()
    };
    
    res.json({ 
      message: 'Link updated successfully', 
      link: links[linkIndex] 
    });
  } catch (error) {
    console.error('Update link error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete link
app.delete('/api/links/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const linkIndex = links.findIndex(link => link.id === id && link.userId === req.user.userId);
    
    if (linkIndex === -1) {
      return res.status(404).json({ error: 'Link not found' });
    }

    // Return credit
    const user = users.find(u => u.id === req.user.userId);
    user.credits++;

    links.splice(linkIndex, 1);
    res.json({ 
      message: 'Link deleted successfully',
      remainingCredits: user.credits
    });
  } catch (error) {
    console.error('Delete link error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get dashboard stats
app.get('/api/dashboard/stats', authenticateToken, (req, res) => {
  try {
    const userLinks = links.filter(link => link.userId === req.user.userId);
    const totalLinks = userLinks.length;
    const activeLinks = userLinks.filter(link => link.active).length;
    const totalClicks = userLinks.reduce((sum, link) => sum + link.clicks, 0);
    const totalUniqueClicks = userLinks.reduce((sum, link) => sum + link.uniqueClicks, 0);

    const topLinks = userLinks
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 5)
      .map(link => ({
        id: link.id,
        name: link.name,
        clicks: link.clicks,
        uniqueClicks: link.uniqueClicks,
        shortUrl: link.shortUrl
      }));

    res.json({
      totalLinks,
      activeLinks,
      totalClicks,
      totalUniqueClicks,
      topLinks,
      conversionRate: totalClicks > 0 ? Math.round((totalUniqueClicks / totalClicks) * 100) : 0
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Track link click
app.get('/api/links/:slug/click', (req, res) => {
  try {
    const { slug } = req.params;
    const link = links.find(l => l.slug === slug && l.active);
    
    if (!link) {
      return res.status(404).json({ error: 'Link not found' });
    }

    // Track click
    link.clicks++;
    
    // Simple unique click tracking (in production, use better methods)
    const userAgent = req.headers['user-agent'];
    const ip = req.ip;
    const clickId = `${ip}-${userAgent}`;
    
    // This is a simplified version - in production you'd want more sophisticated tracking
    link.uniqueClicks = link.uniqueClicks || 0;
    link.uniqueClicks++;

    res.json({
      destination: link.destination,
      track: true
    });
  } catch (error) {
    console.error('Track click error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Redirect endpoint (for actual link redirection)
app.get('/r/:slug', (req, res) => {
  try {
    const { slug } = req.params;
    const link = links.find(l => l.slug === slug && l.active);
    
    if (!link) {
      return res.status(404).send(`
        <html>
          <head><title>Link Not Found</title></head>
          <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
            <h1>🔗 Link Not Found</h1>
            <p>This link doesn't exist or has been deactivated.</p>
            <a href="https://linkshield.bio">Create your own links with Linkshield</a>
          </body>
        </html>
      `);
    }

    // Track click
    link.clicks++;
    link.uniqueClicks = link.uniqueClicks || 0;
    link.uniqueClicks++;

    // Redirect to destination
    res.redirect(link.destination);
  } catch (error) {
    console.error('Redirect error:', error);
    res.status(500).send('Internal server error');
  }
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Error handler
app.use((error, req, res, next) => {
  console.error('Server error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Linkshield Backend Server running on port ${PORT}`);
  console.log(`📊 API: http://localhost:${PORT}/api`);
  console.log(`🔗 Health: http://localhost:${PORT}/`);
});
