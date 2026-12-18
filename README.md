# Rockyfix Job Tracker

[![Tests](https://github.com/RomanTsetnar/rockyfix-job-tracker/actions/workflows/tests.yml/badge.svg)](https://github.com/RomanTsetnar/rockyfix-job-tracker/actions/workflows/tests.yml)

A mobile web app I built to run my windshield repair business, [Rockyfix](https://rockyfixautoglass.com) in Colorado Springs. I use it on every job to look up a car, log the repair, attach before and after photos, and track payments from customers, insurance companies and the car dealers I invoice.

I'm a QA engineer by trade (SDET, Java/C#, Selenium, Playwright), so the repo also includes the test suite I wrote for it: **49 unit tests** for the business rules and **21 Playwright end-to-end tests** that run on mobile and desktop browsers in GitHub Actions on every push.

| Home | VIN validation | Sales report | Dealer invoices |
|---|---|---|---|
| ![Home](docs/home.png) | ![VIN check](docs/vin-check.png) | ![Sales](docs/sales.png) | ![Dealer invoices](docs/invoices.png) |

## What it does

- **Scan a plate or VIN.** Take a photo, and an AI vision model reads the license plate or VIN, returns structured JSON, and opens that car's repair history (or starts a new record).
- **VIN validation.** Checks length, the forbidden letters I, O and Q, and the ISO 3779 check digit, and decodes the model year from the 10th character.
- **Repair records.** Several chips or cracks per visit, crack length (warns over 24 inches, when it's a replacement rather than a repair), location on the glass, and before and after photos.
- **Payments.** Customer and insurance split, a running check that the parts add up to the total, insurance checks still to collect, and a **Square Payments API** integration that pulls recent card charges and links them to the job.
- **Dealer invoices from Square.** Reads the invoices I send to car dealers through the Square Invoices API (read only), shows what each dealer owes, flags overdue invoices with how many days late, filters unpaid, paid and all, and lets me choose which Square customers count as dealers. Dealer invoices are added to the sales reports and the Excel export.
- **Sales reports** by week and month, with collected vs. still owed and card vs. cash vs. insurance.
- **Customer review requests** by text, and an **Excel/CSV export** of all records.

## Tech

Plain JavaScript, HTML and CSS in a single page, no framework. It runs as a [Claude artifact](https://claude.ai), which supplies the cloud database, photo storage, the AI vision model and the Square connector. I built it with AI-assisted development (Claude) and tested it myself in the field.

Opened outside claude.ai (for example from this repo), the app runs without its database: you can use the screens and validation, but nothing saves. That is the mode the end-to-end tests run in.

## Testing

### Strategy

| Layer | Tool | What it covers |
|---|---|---|
| Unit | Node's built-in test runner | VIN check digit and year decoding, plate/VIN normalization, money formatting, repair summaries, payment math, sales report totals, Square invoice parsing (cents, split payments, overdue days), HTML escaping (XSS guard) |
| Sync check | Node test | Fails if the logic in `index.html` changes without `src/logic.js` being updated |
| End to end | Playwright | Home screen, search, new car form with live VIN validation, save without a database, sales report navigation, dealer invoices against a mocked Square API, no horizontal overflow on phones |
| Cross-browser | Playwright projects | Pixel 7 (Chrome), iPhone 14 (Safari/WebKit), desktop Chrome |
| CI | GitHub Actions | Runs everything on every push and pull request, and uploads the Playwright HTML report |

The business rules live inside the single-page app, so `src/logic.js` is a verbatim copy of those functions that can be tested in Node. `tests/unit/sync.test.js` keeps the copy honest.

Test design notes:
- Mocking an external API: the dealer invoice tests inject a fake claude.ai runtime before the page loads, so Square returns exactly the invoices the test needs (overdue, paid, non-dealer, draft) or an error such as an expired sign-in. One test also checks the app only ever calls Square's read-only tool.
- Boundary values: VIN lengths of 16, 17 and 18, a check digit of `X`, and model-year codes on both sides of the 2010 cycle, and an invoice due today (not yet late).
- Negative tests: one mistyped character, the letters I, O and Q, junk in money fields, overpayment and underpayment, and invoice links that are not real Square URLs.
- Real-world data: test VINs are valid published examples, and the sales report test uses a mix of card, cash, unpaid and pending-insurance jobs plus paid and part-paid dealer invoices.

### Run it

```bash
npm install
npm test                          # unit tests
npx playwright install chromium webkit
npm run test:e2e                  # end-to-end tests
```

## Project layout

```
index.html                 the app
src/logic.js               business rules, copied from index.html for unit testing
tests/unit/                unit tests and the sync check
tests/e2e/                 Playwright end-to-end tests
playwright.config.js       browsers, devices and the local web server
.github/workflows/         CI
```
