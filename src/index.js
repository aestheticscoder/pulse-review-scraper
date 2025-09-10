#!/usr/bin/env node

const { program } = require('commander');
const fs = require('fs-extra');
const path = require('path');
const g2Scraper = require('./scrapers/g2Scraper');
const capterraScraper = require('./scrapers/capterraScraper');
const trustpilotScraper = require('./scrapers/trustpilotScraper');

// Setup command line arguments
program
  .version('1.0.0')
  .description('Scrape product reviews from various platforms')
  .requiredOption('-c, --company <company>', 'Company name')
  .requiredOption('-s, --start <start>', 'Start date (YYYY-MM-DD)')
  .requiredOption('-e, --end <end>', 'End date (YYYY-MM-DD)')
  .requiredOption('-p, --platform <platform>', 'Platform (g2, capterra, trustpilot)')
  .option('-o, --output <output>', 'Output file path', './output/reviews.json')
  .parse();

const options = program.opts();

async function main() {
  try {
    console.log('🚀 Starting review scraper...');
    console.log(`Company: ${options.company}`);
    console.log(`Date range: ${options.start} to ${options.end}`);
    console.log(`Platform: ${options.platform}`);
    
    // Validate dates
    const startDate = new Date(options.start);
    const endDate = new Date(options.end);
    
    if (isNaN(startDate) || isNaN(endDate)) {
      throw new Error('Invalid date format. Use YYYY-MM-DD');
    }
    
    if (startDate > endDate) {
      throw new Error('Start date must be before end date');
    }
    
    let reviews = [];
    
    // Choose scraper based on platform
    switch (options.platform.toLowerCase()) {
      case 'g2':
        reviews = await g2Scraper.scrapeReviews(options.company, startDate, endDate);
        break;
      case 'capterra':
        reviews = await capterraScraper.scrapeReviews(options.company, startDate, endDate);
        break;
      case 'trustpilot':
        reviews = await trustpilotScraper.scrapeReviews(options.company, startDate, endDate);
        break;
      default:
        throw new Error('Unsupported platform. Use: g2, capterra, or trustpilot');
    }
    
    // Ensure output directory exists
    await fs.ensureDir(path.dirname(options.output));
    
    // Save results to JSON file
    await fs.writeJson(options.output, {
      company: options.company,
      platform: options.platform,
      dateRange: {
        start: options.start,
        end: options.end
      },
      totalReviews: reviews.length,
      reviews: reviews
    }, { spaces: 2 });
    
    console.log(`✅ Successfully scraped ${reviews.length} reviews`);
    console.log(`📄 Output saved to: ${options.output}`);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

// Run the main function
main();