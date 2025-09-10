const { createBrowser, randomDelay, isDateInRange, cleanText, extractRating, retryWithBackoff, autoScroll } = require('../utils/helpers');

/**
 * Search for a company on Capterra and get the product URL
 */
async function findCompanyUrl(page, companyName) {
  try {
    const searchUrl = `https://www.capterra.com/search/?query=${encodeURIComponent(companyName)}`;
    await page.goto(searchUrl, { waitUntil: 'networkidle2' });
    await randomDelay();
    
    // Look for the first product result
    const productLink = await page.$eval(
      'a[href*="/p/"]',
      el => el.href
    );
    
    return productLink;
  } catch (error) {
    throw new Error(`Could not find company "${companyName}" on Capterra`);
  }
}

/**
 * Scrape reviews from Capterra reviews page
 */
async function scrapeReviewsFromPage(page, startDate, endDate) {
  const reviews = [];
  
  try {
    // Wait for reviews to load
    await page.waitForSelector('[data-testid="review-card"]', { timeout: 10000 });
    
    // Auto-scroll to load more reviews
    await autoScroll(page);
    await randomDelay();
    
    // Extract review data
    const reviewElements = await page.$$('[data-testid="review-card"]');
    
    for (const reviewElement of reviewElements) {
      try {
        const reviewData = await reviewElement.evaluate((element) => {
          // Extract title
          const titleEl = element.querySelector('[data-testid="review-title"]') || 
                          element.querySelector('h3') ||
                          element.querySelector('.review-title');
          const title = titleEl ? titleEl.textContent.trim() : 'No title';
          
          // Extract review text
          const reviewTextEl = element.querySelector('[data-testid="review-content"]') || 
                              element.querySelector('.review-content') ||
                              element.querySelector('p');
          const reviewText = reviewTextEl ? reviewTextEl.textContent.trim() : '';
          
          // Extract date
          const dateEl = element.querySelector('[data-testid="review-date"]') ||
                        element.querySelector('.review-date') ||
                        element.querySelector('time');
          let dateText = dateEl ? (dateEl.getAttribute('datetime') || dateEl.textContent) : '';
          
          // Extract rating
          const ratingEl = element.querySelector('[data-testid="review-rating"]') ||
                          element.querySelector('.rating') ||
                          element.querySelector('[aria-label*="star"]');
          const rating = ratingEl ? (ratingEl.getAttribute('aria-label') || ratingEl.textContent) : '';
          
          // Extract reviewer name
          const reviewerEl = element.querySelector('[data-testid="reviewer-name"]') ||
                           element.querySelector('.reviewer-name') ||
                           element.querySelector('[class*="name"]');
          const reviewer = reviewerEl ? reviewerEl.textContent.trim() : 'Anonymous';
          
          // Extract reviewer role/company
          const roleEl = element.querySelector('[data-testid="reviewer-role"]') ||
                        element.querySelector('.reviewer-role');
          const role = roleEl ? roleEl.textContent.trim() : '';
          
          return {
            title,
            reviewText,
            dateText,
            rating,
            reviewer,
            role
          };
        });
        
        // Parse and validate date
        let reviewDate;
        try {
          // Handle various date formats
          const dateStr = reviewData.dateText.replace(/[^\d\-\/]/g, '').trim();
          reviewDate = new Date(dateStr);
          
          if (isNaN(reviewDate)) {
            // Try alternative parsing for formats like "2 months ago"
            const now = new Date();
            if (reviewData.dateText.includes('month')) {
              const months = parseInt(reviewData.dateText.match(/\d+/)?.[0] || '0');
              reviewDate = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
            } else if (reviewData.dateText.includes('year')) {
              const years = parseInt(reviewData.dateText.match(/\d+/)?.[0] || '0');
              reviewDate = new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
            }
          }
        } catch (e) {
          console.warn('Could not parse date:', reviewData.dateText);
          continue; // Skip this review if date can't be parsed
        }
        
        // Check if review is within date range
        if (isDateInRange(reviewDate, startDate, endDate)) {
          reviews.push({
            title: cleanText(reviewData.title),
            description: cleanText(reviewData.reviewText),
            date: reviewDate.toISOString().split('T')[0],
            reviewer: cleanText(reviewData.reviewer),
            reviewerRole: cleanText(reviewData.role),
            rating: extractRating(reviewData.rating),
            source: 'Capterra'
          });
        }
        
      } catch (error) {
        console.warn('Error processing review element:', error.message);
        continue;
      }
    }
    
    return reviews;
  } catch (error) {
    console.error('Error scraping reviews from page:', error.message);
    return reviews;
  }
}

/**
 * Handle pagination and scrape all reviews
 */
async function scrapeAllReviews(page, startDate, endDate) {
  const allReviews = [];
  let currentPage = 1;
  const maxPages = 10; // Limit to prevent infinite loops
  
  while (currentPage <= maxPages) {
    console.log(`Scraping Capterra page ${currentPage}...`);
    
    const pageReviews = await scrapeReviewsFromPage(page, startDate, endDate);
    allReviews.push(...pageReviews);
    
    // Check if there's a next page
    try {
      const nextButton = await page.$('[aria-label="Next page"]');
      if (!nextButton) {
        console.log('No more pages found');
        break;
      }
      
      await nextButton.click();
      await page.waitForNavigation({ waitUntil: 'networkidle2' });
      await randomDelay(2000, 4000);
      currentPage++;
      
    } catch (error) {
      console.log('Pagination ended or error occurred:', error.message);
      break;
    }
  }
  
  return allReviews;
}

/**
 * Main function to scrape Capterra reviews
 */
async function scrapeReviews(companyName, startDate, endDate) {
  let browser;
  let page;
  
  try {
    browser = await createBrowser();
    page = await browser.newPage();
    
    // Set user agent to avoid detection
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
    
    console.log(`Searching for "${companyName}" on Capterra...`);
    
    // Find company product page
    const productUrl = await retryWithBackoff(() => findCompanyUrl(page, companyName));
    console.log(`Found product page: ${productUrl}`);
    
    // Navigate to reviews page (Capterra reviews are usually on the main product page)
    await page.goto(productUrl, { waitUntil: 'networkidle2' });
    await randomDelay();
    
    // Check if there's a dedicated reviews section or tab
    try {
      const reviewsTab = await page.$('a[href*="reviews"], button[data-testid*="reviews"]');
      if (reviewsTab) {
        await reviewsTab.click();
        await page.waitForNavigation({ waitUntil: 'networkidle2' });
        await randomDelay();
      }
    } catch (e) {
      // Reviews might be on the same page
    }
    
    // Scrape all reviews
    const reviews = await scrapeAllReviews(page, startDate, endDate);
    
    console.log(`Found ${reviews.length} Capterra reviews in date range`);
    return reviews;
    
  } catch (error) {
    console.error('Capterra scraping error:', error.message);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

module.exports = {
  scrapeReviews
};