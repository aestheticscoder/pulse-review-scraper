const { createBrowser, randomDelay, isDateInRange, cleanText, extractRating, retryWithBackoff, autoScroll } = require('../utils/helpers');

/**
 * Search for a company on Trustpilot and get the company URL
 */
async function findCompanyUrl(page, companyName) {
  try {
    const searchUrl = `https://www.trustpilot.com/search?query=${encodeURIComponent(companyName)}`;
    await page.goto(searchUrl, { waitUntil: 'networkidle2' });
    await randomDelay();
    
    // Look for the first business result
    const businessLink = await page.$eval(
      'a[data-business-unit-linking-event="true"]',
      el => el.href
    );
    
    return businessLink;
  } catch (error) {
    throw new Error(`Could not find company "${companyName}" on Trustpilot`);
  }
}

/**
 * Scrape reviews from Trustpilot reviews page
 */
async function scrapeReviewsFromPage(page, startDate, endDate) {
  const reviews = [];
  
  try {
    // Wait for reviews to load
    await page.waitForSelector('[data-service-review-card-paper]', { timeout: 10000 });
    
    // Auto-scroll to load more reviews
    await autoScroll(page);
    await randomDelay();
    
    // Extract review data
    const reviewElements = await page.$$('[data-service-review-card-paper]');
    
    for (const reviewElement of reviewElements) {
      try {
        const reviewData = await reviewElement.evaluate((element) => {
          // Extract title
          const titleEl = element.querySelector('[data-service-review-title-typography="true"]') || 
                          element.querySelector('h2') ||
                          element.querySelector('[class*="title"]');
          const title = titleEl ? titleEl.textContent.trim() : 'No title';
          
          // Extract review text
          const reviewTextEl = element.querySelector('[data-service-review-text-typography="true"]') || 
                              element.querySelector('[class*="review-content"]') ||
                              element.querySelector('p');
          const reviewText = reviewTextEl ? reviewTextEl.textContent.trim() : '';
          
          // Extract date
          const dateEl = element.querySelector('[data-service-review-date-time-ago]') ||
                        element.querySelector('time');
          let dateText = dateEl ? (dateEl.getAttribute('datetime') || dateEl.textContent) : '';
          
          // Extract rating (stars)
          const ratingEl = element.querySelector('[data-service-review-rating]');
          let rating = '';
          if (ratingEl) {
            const ariaLabel = ratingEl.getAttribute('aria-label');
            if (ariaLabel) {
              const match = ariaLabel.match(/(\d+)\s*out\s*of\s*5/i);
              if (match) rating = match[1];
            }
          }
          
          // Extract reviewer name
          const reviewerEl = element.querySelector('[data-consumer-name-typography="true"]') ||
                           element.querySelector('[class*="consumer-name"]');
          const reviewer = reviewerEl ? reviewerEl.textContent.trim() : 'Anonymous';
          
          // Extract reviewer location
          const locationEl = element.querySelector('[data-consumer-country-typography="true"]');
          const location = locationEl ? locationEl.textContent.trim() : '';
          
          return {
            title,
            reviewText,
            dateText,
            rating,
            reviewer,
            location
          };
        });
        
        // Parse and validate date
        let reviewDate;
        try {
          // Handle various date formats
          if (reviewData.dateText.includes('ago')) {
            const now = new Date();
            if (reviewData.dateText.includes('day')) {
              const days = parseInt(reviewData.dateText.match(/\d+/)?.[0] || '0');
              reviewDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
            } else if (reviewData.dateText.includes('month')) {
              const months = parseInt(reviewData.dateText.match(/\d+/)?.[0] || '0');
              reviewDate = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
            } else if (reviewData.dateText.includes('year')) {
              const years = parseInt(reviewData.dateText.match(/\d+/)?.[0] || '0');
              reviewDate = new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
            }
          } else {
            reviewDate = new Date(reviewData.dateText);
          }
          
          if (isNaN(reviewDate)) {
            throw new Error('Invalid date');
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
            reviewerLocation: cleanText(reviewData.location),
            rating: parseFloat(reviewData.rating) || null,
            source: 'Trustpilot'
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
    console.log(`Scraping Trustpilot page ${currentPage}...`);
    
    const pageReviews = await scrapeReviewsFromPage(page, startDate, endDate);
    allReviews.push(...pageReviews);
    
    // Check if there's a next page
    try {
      const nextButton = await page.$('a[data-pagination-button-next-link]');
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
 * Main function to scrape Trustpilot reviews
 */
async function scrapeReviews(companyName, startDate, endDate) {
  let browser;
  let page;
  
  try {
    browser = await createBrowser();
    page = await browser.newPage();
    
    // Set user agent to avoid detection
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
    
    console.log(`Searching for "${companyName}" on Trustpilot...`);
    
    // Find company page
    const companyUrl = await retryWithBackoff(() => findCompanyUrl(page, companyName));
    console.log(`Found company page: ${companyUrl}`);
    
    // Navigate to company reviews page
    await page.goto(companyUrl, { waitUntil: 'networkidle2' });
    await randomDelay();
    
    // Scrape all reviews
    const reviews = await scrapeAllReviews(page, startDate, endDate);
    
    console.log(`Found ${reviews.length} Trustpilot reviews in date range`);
    return reviews;
    
  } catch (error) {
    console.error('Trustpilot scraping error:', error.message);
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