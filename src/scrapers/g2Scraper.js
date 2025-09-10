const { createBrowser, randomDelay, isDateInRange, cleanText, extractRating, retryWithBackoff, autoScroll } = require('../utils/helpers');

/**
 * Search for a company on G2 and get the product URL
 */
async function findCompanyUrl(page, companyName) {
  try {
    const searchUrl = `https://www.g2.com/search?query=${encodeURIComponent(companyName)}`;
    await page.goto(searchUrl, { waitUntil: 'networkidle2' });
    await randomDelay();
    
    // Look for the first product result
    const productLink = await page.$eval(
      'a[href*="/products/"]',
      el => el.href
    );
    
    return productLink;
  } catch (error) {
    throw new Error(`Could not find company "${companyName}" on G2`);
  }
}

/**
 * Scrape reviews from G2 reviews page
 */
async function scrapeReviewsFromPage(page, startDate, endDate) {
  const reviews = [];
  
  try {
    // Wait for reviews to load
    await page.waitForSelector('[itemprop="review"]', { timeout: 10000 });
    
    // Auto-scroll to load more reviews
    await autoScroll(page);
    await randomDelay();
    
    // Extract review data
    const reviewElements = await page.$$('[itemprop="review"]');
    
    for (const reviewElement of reviewElements) {
      try {
        const reviewData = await reviewElement.evaluate((element) => {
          // Extract title
          const titleEl = element.querySelector('[itemprop="name"]') || 
                          element.querySelector('.fw-semibold') ||
                          element.querySelector('h3');
          const title = titleEl ? titleEl.textContent.trim() : 'No title';
          
          // Extract review text
          const reviewTextEl = element.querySelector('[itemprop="reviewBody"]') || 
                              element.querySelector('.formatted-text') ||
                              element.querySelector('p');
          const reviewText = reviewTextEl ? reviewTextEl.textContent.trim() : '';
          
          // Extract date
          const dateEl = element.querySelector('[itemprop="datePublished"]') ||
                        element.querySelector('time') ||
                        element.querySelector('.text-muted');
          let dateText = dateEl ? (dateEl.getAttribute('datetime') || dateEl.textContent) : '';
          
          // Extract rating
          const ratingEl = element.querySelector('[itemprop="ratingValue"]') ||
                          element.querySelector('.stars') ||
                          element.querySelector('[class*="star"]');
          const rating = ratingEl ? (ratingEl.getAttribute('content') || ratingEl.textContent) : '';
          
          // Extract reviewer name
          const reviewerEl = element.querySelector('[itemprop="author"]') ||
                           element.querySelector('.reviewer-name') ||
                           element.querySelector('[class*="name"]');
          const reviewer = reviewerEl ? reviewerEl.textContent.trim() : 'Anonymous';
          
          return {
            title,
            reviewText,
            dateText,
            rating,
            reviewer
          };
        });
        
        // Parse and validate date
        let reviewDate;
        try {
          // Handle various date formats
          const dateStr = reviewData.dateText.replace(/[^\d\-\/]/g, '').trim();
          reviewDate = new Date(dateStr);
          
          if (isNaN(reviewDate)) {
            // Try alternative parsing
            const match = reviewData.dateText.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
            if (match) {
              reviewDate = new Date(match[3], match[1] - 1, match[2]);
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
            rating: extractRating(reviewData.rating),
            source: 'G2'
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
    console.log(`Scraping G2 page ${currentPage}...`);
    
    const pageReviews = await scrapeReviewsFromPage(page, startDate, endDate);
    allReviews.push(...pageReviews);
    
    // Check if there's a next page
    try {
      const nextButton = await page.$('a[aria-label="Next"]');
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
 * Main function to scrape G2 reviews
 */
async function scrapeReviews(companyName, startDate, endDate) {
  let browser;
  let page;
  
  try {
    browser = await createBrowser();
    page = await browser.newPage();
    
    // Set user agent to avoid detection
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
    
    console.log(`Searching for "${companyName}" on G2...`);
    
    // Find company product page
    const productUrl = await retryWithBackoff(() => findCompanyUrl(page, companyName));
    console.log(`Found product page: ${productUrl}`);
    
    // Navigate to reviews page
    const reviewsUrl = productUrl.replace(/\/$/, '') + '/reviews';
    await page.goto(reviewsUrl, { waitUntil: 'networkidle2' });
    await randomDelay();
    
    // Scrape all reviews
    const reviews = await scrapeAllReviews(page, startDate, endDate);
    
    console.log(`Found ${reviews.length} G2 reviews in date range`);
    return reviews;
    
  } catch (error) {
    console.error('G2 scraping error:', error.message);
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