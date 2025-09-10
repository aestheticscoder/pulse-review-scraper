const puppeteer = require('puppeteer');

/**
 * Create a new browser instance with optimized settings
 */
async function createBrowser() {
  return await puppeteer.launch({
    headless: 'new', // Use new headless mode
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1920,1080'
    ]
  });
}

/**
 * Wait for a random amount of time to avoid being detected as a bot
 */
function randomDelay(min = 1000, max = 3000) {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Parse date string to Date object
 */
function parseDate(dateString) {
  const date = new Date(dateString);
  if (isNaN(date)) {
    throw new Error(`Invalid date: ${dateString}`);
  }
  return date;
}

/**
 * Check if a review date falls within the specified range
 */
function isDateInRange(reviewDate, startDate, endDate) {
  const date = new Date(reviewDate);
  return date >= startDate && date <= endDate;
}

/**
 * Clean and normalize text content
 */
function cleanText(text) {
  if (!text) return '';
  
  return text
    .replace(/\s+/g, ' ') // Replace multiple spaces with single space
    .replace(/[\n\r\t]/g, ' ') // Replace newlines and tabs with space
    .trim(); // Remove leading/trailing spaces
}

/**
 * Extract rating from various formats (5/5, 4.5 stars, etc.)
 */
function extractRating(ratingText) {
  if (!ratingText) return null;
  
  // Match patterns like "4.5", "4/5", "4 out of 5", etc.
  const patterns = [
    /(\d+\.?\d*)\s*\/\s*5/,  // "4.5/5"
    /(\d+\.?\d*)\s*out\s*of\s*5/i,  // "4 out of 5"
    /(\d+\.?\d*)\s*stars?/i,  // "4.5 stars"
    /(\d+\.?\d*)/  // Just the number
  ];
  
  for (const pattern of patterns) {
    const match = ratingText.match(pattern);
    if (match) {
      const rating = parseFloat(match[1]);
      return rating <= 5 ? rating : rating / 2; // Normalize 10-point scales
    }
  }
  
  return null;
}

/**
 * Generate a unique filename based on company and timestamp
 */
function generateFilename(company, platform) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const cleanCompany = company.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
  return `${cleanCompany}_${platform}_${timestamp}.json`;
}

/**
 * Retry function execution with exponential backoff
 */
async function retryWithBackoff(fn, maxRetries = 3, initialDelay = 1000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxRetries) {
        throw error;
      }
      
      const delay = initialDelay * Math.pow(2, attempt - 1);
      console.log(`Attempt ${attempt} failed, retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

/**
 * Scroll page to load dynamic content
 */
async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 100;
      const timer = setInterval(() => {
        const scrollHeight = document.body.scrollHeight;
        window.scrollBy(0, distance);
        totalHeight += distance;

        if (totalHeight >= scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 100);
    });
  });
}

module.exports = {
  createBrowser,
  randomDelay,
  parseDate,
  isDateInRange,
  cleanText,
  extractRating,
  generateFilename,
  retryWithBackoff,
  autoScroll
};