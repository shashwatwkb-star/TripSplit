# TripSplit

**One trip request. Clear options. Costs and tradeoffs side by side.**

TripSplit is an open-source travel-planning prototype. It explores a focused job: comparing the **combined flight + stay estimate** for a trip, with the important tradeoffs visible in one shortlist. It is designed to help travelers decide where to book; it does not book or take payment.

> **Prototype status:** The current browser prototype uses clearly labeled sample listings and illustrative prices. It has no live travel-provider integrations, live inventory, account connections, or checkout.

## Run the prototype

No package install or build step is required.

1. Clone or download this repository.
2. Open `index.html` in a modern browser.

For a local web server, run this in the project directory:

```bash
python -m http.server 4173
```

Then visit [http://localhost:4173](http://localhost:4173).

## Publish on GitHub Pages

The repository includes a GitHub Actions workflow that publishes the static app whenever `main` is updated.

1. Commit and push the prototype files to the `main` branch.
2. In the repository on GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
3. Open the **Actions** tab and wait for **Publish TripSplit to GitHub Pages** to finish successfully.
4. Open the site URL shown in the deployment job. For this repository, it should be `https://shashwatwkb-star.github.io/TripSplit/` once Pages is enabled and the workflow completes.

The workflow publishes only `index.html`, `styles.css`, and `app.js`; it does not publish the repository README, license, or presentation files to the website.

## What works in this prototype

- Edit the origin, destination, dates, and traveler count.
- Set a per-person budget and filter for nonstop flights or checked baggage.
- Sort the example bundles by total cost, flight duration, or a balanced default.
- Compare two trip bundles side by side.
- Open a cost breakdown showing flight and stay calculations.
- Preview the provider handoff and see what is not connected yet.
- Share a short summary where the browser supports sharing or clipboard access.

The sample totals are calculated as **return flight price per traveler × traveler count + nightly stay price × nights**. They exclude meals, local transport, and fees that are not explicitly represented. Dates and prices are illustrative; the prototype does not fetch or verify provider inventory.

## The problem

Planning a trip can mean searching across multiple booking providers and comparing prices, travel times, baggage rules, cancellation terms, and location details. These options are difficult to evaluate together, and a low headline price may not represent the best overall fit.

## The proposed solution

TripSplit will take a traveler’s destination, dates, budget, and preferences, then assemble a small set of comparable trip options. Each option is intended to show:

- An estimated combined cost for flights and accommodation
- The details that matter to the traveler, such as travel time, layovers, baggage, location, and cancellation terms
- The main tradeoffs between options
- Sources and links so the traveler can verify details and book with the provider

TripSplit is intended to support the traveler’s decision. The traveler will review options and complete bookings and payments themselves.

## Product direction

The next version should validate whether a trip-level view actually helps self-bookers compare options. It can then add permitted provider sources for a limited set of trips. The intended flow is:

1. Collect destination, dates, budget, and a few preferences.
2. Compare a limited set of flight and accommodation options.
3. Present two or three trip combinations with estimated total costs and clear tradeoffs.
4. Show source, checked-at time, fare/room rules, and label sample, estimated, or live data accurately.

The prototype does not place bookings or payments. A future version should continue to hand off booking to the provider for the traveler to review and complete.

## Data and pricing

Travel prices, availability, and policies can change. TripSplit will identify its data sources and distinguish sample or estimated prices from live prices. Travelers should verify current details with the provider before booking.

## Project roadmap

- [x] Define a sample trip and comparison criteria
- [x] Build the trip request and results experience with demo data
- [x] Add cost breakdowns and tradeoff explanations
- [x] Label sample data and explain excluded costs
- [ ] Conduct interviews and usability sessions; revise the problem hypothesis
- [ ] Add permitted provider integrations and source freshness tracking
- [ ] Publish a deployed demo and short walkthrough

## Contributing

Feedback, issues, and contributions are welcome. Please open an issue to discuss substantial changes before starting implementation. Be respectful and constructive in project discussions.

## License

TripSplit is distributed under the license in [`LICENSE`](LICENSE).
