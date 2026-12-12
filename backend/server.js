
require('dotenv').config();

console.log('App ID loaded:', !!process.env.ADZUNA_APP_ID);
console.log('App Key loaded:', !!process.env.ADZUNA_APP_KEY);

const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;


console.log("Database URL configured:", !!process.env.DATABASE_URL);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
app.use(cors());
app.use(express.json());

// Check whether the backend is running
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'SkillGap backend is running!' });
});

// Search jobs using Adzuna
app.get('/api/jobs', async (req, res) => {
  try {
    const { what, where = 'India' } = req.query;

    if (!what || !what.trim()) {
      return res.status(400).json({
        error: 'Please provide a job title using ?what=java developer',
      });
    }

    const appId = process.env.ADZUNA_APP_ID;
    const appKey = process.env.ADZUNA_APP_KEY;

    if (!appId || !appKey) {
      return res.status(500).json({
        error: 'Adzuna credentials are missing from backend/.env',
      });
    }

    const params = new URLSearchParams({
      app_id: appId,
      app_key: appKey,
      what: what.trim(),
      results_per_page: '10',
      'content-type': 'application/json',
    });

    // Adzuna's India jobs endpoint
    const url =
      `https://api.adzuna.com/v1/api/jobs/in/search/1?${params.toString()}`;

    const response = await fetch(url);

    if (!response.ok) {
      const details = await response.text();
      console.error('Adzuna error:', response.status, details);

      return res.status(response.status).json({
        error: 'Adzuna API request failed',
        status: response.status,
        details: details.slice(0, 500),
      });
    }

    const data = await response.json();

    const jobs = (data.results || []).map((job) => ({
      title: job.title,
      company: job.company?.display_name || 'Not specified',
      location: job.location?.display_name || 'Not specified',
      description: job.description || '',
      salaryMin: job.salary_min ?? null,
      salaryMax: job.salary_max ?? null,
      url: job.redirect_url || '',
      created: job.created || null,
    }));

    res.json({
      totalResults: data.count ?? jobs.length,
      jobs,
    });
  } catch (error) {
    console.error('Job search error:', error.message);
    res.status(500).json({ error: 'Unable to search jobs right now.' });
  }
});
app.get('/api/db-health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS current_time');
    res.json({
      status: 'OK',
      database: 'Connected',
      time: result.rows[0].current_time,
    });
  } catch (error) {
    console.error('Database connection error:', error.message);
    res.status(500).json({
      status: 'ERROR',
      database: 'Disconnected',
    });
  }
});
// Test whether all SkillGap tables exist
app.get('/api/db-tables-health', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'profiles',
          'tasks',
          'analysis_results'
        )
      ORDER BY table_name;
    `);

    res.json({
      status: 'OK',
      tablesFound: result.rows.length,
      tables: result.rows.map((row) => row.table_name),
    });
  } catch (error) {
    console.error('Table check error:', error.message);

    res.status(500).json({
      status: 'ERROR',
      message: 'Unable to check database tables',
    });
  }
});


  


const Parser = require('rss-parser');
const parser = new Parser();
const newsCache = new Map();
const CACHE_DURATION = 15 * 60 * 1000;

const NEWS_CATEGORIES = {
  technology: 'technology AI software',
  hiring: 'technology jobs hiring',
  layoffs: 'technology company layoffs',
  skills: 'programming developer skills',
};


app.get('/api/news', async (req, res) => {
  try {
    const category = String(
      req.query.category || 'technology'
    ).toLowerCase();

    const query = NEWS_CATEGORIES[category];

    if (!query) {
      return res.status(400).json({
        error: 'Invalid category',
        availableCategories: Object.keys(NEWS_CATEGORIES),
      });
    }

    const cached = newsCache.get(category);

    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      return res.json({
        category,
        totalResults: cached.articles.length,
        articles: cached.articles,
        cached: true,
      });
    }

    const params = new URLSearchParams({
      q: query,
      hl: 'en-IN',
      gl: 'IN',
      ceid: 'IN:en',
    });

    const feedUrl =
      `https://news.google.com/rss/search?${params.toString()}`;

    const feed = await parser.parseURL(feedUrl);

    const articles = (feed.items || [])
      .filter((item) => item.title && item.link)
      .slice(0, 10)
      .map((item, index) => ({
        id: item.guid || item.link || String(index),
        title: item.title,
        url: item.link,
        source: item.creator || item.source?.title || 'Google News',
        author: item.creator || 'Unknown',
        publishedAt: item.isoDate || item.pubDate || null,
        points: 0,
      }));

    newsCache.set(category, {
      articles,
      timestamp: Date.now(),
    });

    res.json({
      category,
      totalResults: articles.length,
      articles,
      cached: false,
    });

  } catch (error) {
    console.error('Google News RSS error:', error.message);

    res.status(502).json({
      error: 'Unable to fetch news right now. Please try again later.',
    });
  }
});



app.listen(PORT, '0.0.0.0', () => {
  console.log(`SkillGap backend running on port ${PORT}`);
});

