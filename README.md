# Review Scraper

A Node.js command-line tool to scrape product reviews from G2, Capterra, and Trustpilot for a specific company within a given date range.

## Features

- Scrape reviews from G2, Capterra, and Trustpilot
- Filter reviews by date range
- Export results to JSON format
- Handle pagination automatically
- Robust error handling and retry mechanisms
- Clean and structured output

## Prerequisites

- Node.js (v14 or higher)
- npm (comes with Node.js)

## Installation

1. Clone or download the project
2. Navigate to the project directory
3. Install dependencies:

```bash
npm install
```

## Usage

The script accepts the following command-line arguments:

```bash
node src/index.js -c <company-name> -s <start-date> -e <end-date> -p <platform> [-o <output-file>]
```

### Required Parameters

- `-c, --company <company>`: Company name to search for
- `-s, --start <start>`: Start date in YYYY-MM-DD format
- `-e, --end <end>`: End date in YYYY-MM-DD format  
- `-p, --platform <platform>`: Platform to scrape (g2, capterra, or trustpilot)

### Optional Parameters

- `-o, --output <output>`: Output file path (default: ./output/reviews.json)

## Examples

### Scrape G2 reviews for Slack from the last 6 months:
```bash
node src/index.js -c "Slack" -s "2024-03-01" -e "2024-09-01" -p "g2"
```

### Scrape Capterra reviews for HubSpot:
```bash
node src/index.js -c "HubSpot" -s "2024-01-01" -e "2024-12-31" -p "capterra" -o "./hubspot_reviews.json"
```

### Scrape Trustpilot reviews for Shopify:
```bash
node src/index.js -c "Shopify" -s "2024-06-01" -e "2024-09-11" -p "trustpilot"
```

## Output Format

The script generates a JSON file with the following structure:

```json
{
  "company": "Company Name",
  "platform": "g2",
  "dateRange": {
    "start": "2024-01-01",
    "end": "2024-09-11"
  },
  "totalReviews": 25,
  "reviews": [
    {
      "title": "Great software for team collaboration",
      "description": "We've been using this software for 6 months and it has significantly improved our team productivity...",
      "date": "2024-08-15",
      "reviewer": "John Smith",
      "rating": 4.5,
      "source": "G2"
    }
  ]
}
```

## Supported Platforms

### G2.com
- Scrapes product reviews with ratings, titles, descriptions, and dates
- Handles pagination automatically
- Extracts reviewer information

### Capterra.com  
- Scrapes software reviews with detailed information
- Includes reviewer role and company information
- Supports date filtering

### Trustpilot.com (Bonus Feature)
- Scrapes business reviews and ratings
- Includes reviewer location information
- Handles relative dates ("2 days ago", etc.)

## Project Structure

```
pulse-review-scraper/
├── src/
│   ├── scrapers/
│   │   ├── g2Scraper.js          # G2 scraping logic
│   │   ├── capterraScraper.js    # Capterra scraping logic
│   │   └── trustpilotScraper.js  # Trustpilot scraping logic (bonus)
│   ├── utils/
│   │   └── helpers.js            # Utility functions
│   └── index.js                  # Main entry point
├── output/                       # Default output directory
├── package.json
└── README.md
```

## Technical Details

### Dependencies
- **Puppeteer**: Controls headless Chrome for web scraping
- **Cheerio**: Server-side HTML manipulation (jQuery-like)
- **Axios**: HTTP client for API requests
- **fs-extra**: Enhanced file system operations
- **Commander**: Command-line argument parsing

### Features
- **Smart Date Parsing**: Handles various date formats and relative dates
- **Retry Logic**: Automatically retries failed requests with exponential backoff
- **Rate Limiting**: Includes delays to avoid being blocked
- **Error Handling**: Graceful handling of missing elements and network errors
- **Pagination**: Automatically handles multiple pages of reviews

## Limitations

- Web scraping is subject to changes in website structure
- Rate limiting may slow down the scraping process
- Some platforms may block automated requests
- Date parsing may not work for all international date formats

## Error Handling

The script includes comprehensive error handling:
- Invalid date formats
- Company not found on platform
- Network connectivity issues
- Missing DOM elements
- Pagination errors

## Development Notes

### Adding New Platforms

To add support for a new review platform:

1. Create a new scraper file in `src/scrapers/`
2. Implement the `scrapeReviews(companyName, startDate, endDate)` function
3. Add the platform option to the main `index.js` file
4. Update this README with usage instructions

### Testing

Test the scraper with well-known companies that have many reviews:
- Slack, HubSpot, Salesforce (for G2)
- Zoom, Microsoft Teams (for Capterra)  
- Amazon, Apple, Google (for Trustpilot)

## Test the script 

# Test with G2
npm run test:g2

# Test with Capterra
npm run test:capterra

# Test with Trustpilot (bonus points)
npm run test:trustpilot

## Troubleshooting

### Common Issues

1. **"Company not found"**: Try using the exact company name as it appears on the platform
2. **No reviews found**: Check if the date range includes reviews, some companies may not have recent reviews
3. **Scraping fails**: The website structure may have changed, or you may be rate-limited

### Debug Mode

To enable verbose logging, modify the console.log statements in the scraper files or add a debug flag.

## Legal Considerations

- This tool is for educational and research purposes
- Ensure compliance with website Terms of Service
- Consider rate limiting and respectful scraping practices
- Some platforms may require API access for commercial use

## License

This project is provided as-is for educational purposes.