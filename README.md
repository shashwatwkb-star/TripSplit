# TripSplit

**One trip request. Clear options. Costs and tradeoffs side by side.**

TripSplit is an open-source travel-planning project in development. It aims to help travelers compare flight and accommodation options across providers and understand the estimated cost and tradeoffs of a trip before they book.

> **Status:** Early concept. The working application is not available yet; this repository currently contains the project README and license.

## The problem

Planning a trip can mean searching across multiple booking providers and comparing prices, travel times, baggage rules, cancellation terms, and location details. These options are difficult to evaluate together, and a low headline price may not represent the best overall fit.

## The proposed solution

TripSplit will take a traveler’s destination, dates, budget, and preferences, then assemble a small set of comparable trip options. Each option is intended to show:

- An estimated combined cost for flights and accommodation
- The details that matter to the traveler, such as travel time, layovers, baggage, location, and cancellation terms
- The main tradeoffs between options
- Sources and links so the traveler can verify details and book with the provider

TripSplit is intended to support the traveler’s decision. The traveler will review options and complete bookings and payments themselves.

## Planned MVP

The first version will focus on a limited set of options for one sample trip. It will aim to:

1. Collect destination, dates, budget, and a few preferences.
2. Compare a limited set of flight and accommodation options.
3. Present two or three trip combinations with estimated total costs and clear tradeoffs.
4. Link to the underlying sources and label sample, estimated, or live data accurately.

The MVP will not place bookings or payments.

## Data and pricing

Travel prices, availability, and policies can change. TripSplit will identify its data sources and distinguish sample or estimated prices from live prices. Travelers should verify current details with the provider before booking.

## Project roadmap

- [ ] Define the sample trip and comparison criteria
- [ ] Build the trip request and results experience
- [ ] Add cost breakdowns and tradeoff explanations
- [ ] Add source links and clear data freshness labels
- [ ] Publish a working demo and short walkthrough

## Contributing

Feedback, issues, and contributions are welcome. Please open an issue to discuss substantial changes before starting implementation. Be respectful and constructive in project discussions.

## License

TripSplit is distributed under the license in [`LICENSE`](LICENSE).
