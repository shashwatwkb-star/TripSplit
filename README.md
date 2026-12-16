# TripSplit

**One trip request. Clear options. Costs and tradeoffs side by side.**

TripSplit is an open-source travel-planning prototype with two pages: a trip-comparison dashboard and an AI research agent. The agent takes a travel brief, researches current web sources through Gemini with Google Search grounding, and returns a cited shortlist. The dashboard demonstrates combined flight + stay estimates with visible tradeoffs and adds a route-network reference based on the supplied India Airports, Airlines & Tier 1/2/3 Year-Round Flights workbook (v2).

> **Prototype status:** The AI research page connects to Gemini when a server-side API key is configured. Dashboard prices and provider listings remain illustrative demo data. There are no live airline or hotel inventory integrations, account connections, or checkout.

## Run locally

No package install is required. Python 3.10+ is needed for the AI backend.

1. Copy `.env.example` to `.env` and add your Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). In Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

2. Start the app from this directory:

   ```bash
   python server.py
   ```

3. Open the [dashboard](http://127.0.0.1:4173/) or [AI trip agent](http://127.0.0.1:4173/agent.html).

Keep `.env` private. The API key stays on the server; never put it in browser JavaScript or commit it to GitHub. Requests submitted to the agent are sent to Google's Gemini API with Google Search grounding. TripSplit does not store the conversation on its server.

## What works

### Dashboard

- Edit the origin, destination, dates, and traveler count.
- Set a per-person budget and filter for nonstop flights or checked baggage.
- Sort the sample bundles by total cost, flight duration, or a balanced default.
- Compare bundles side by side and open cost breakdowns.
- View workbook-listed year-round route operators and schedule patterns for supported city pairs, including the separate North Goa (GOX) and South Goa (GOI) airports.
- Preview the provider handoff.

The route panel uses rows from `Year_Round_Flight_Routes` in the supplied workbook. It is directional reference data, not a live schedule, fare, or availability feed; a missing city pair in the workbook does not prove that no flights operate. Daily frequency values are omitted because their range separators are corrupted in the supplied file. Dashboard sample totals are calculated as **return flight estimate per traveler × traveler count + nightly stay estimate × nights**. Flight times, prices, and property listings are illustrative, not live inventory. Totals exclude meals, local transport, and fees not explicitly represented.

### AI trip agent

- Enter trip preferences as a prompt and add route, dates, travelers, and budget in the trip brief.
- Ask follow-up questions in the same conversation.
- Research with Gemini's Google Search grounding and show returned source citations.
- Receive recommendations that distinguish sourced details from unverified prices and availability.

The agent does not connect to airline or hotel inventory and must not be treated as a live fare or availability checker. It does not book or take payment.

## Architecture

```text
Browser: dashboard + AI trip agent
              │ same-origin /api/plan
              ▼
Python server: keeps Gemini key private
              │ Gemini Interactions API + Google Search grounding
              ▼
Gemini returns research text and source citations
```

The backend uses Python's standard library; Gemini is called through its REST API. The first provider adapter is Gemini. Other providers can be added behind the same server boundary later. ChatGPT, Claude, and Gemini are hosted model services; a true local model such as Ollama would need a separate adapter and a running local model server.

## Publish on GitHub Pages

GitHub Pages can publish the static frontend, but it cannot run the Python API or securely hold a Gemini key. To make the hosted agent work, host `server.py` separately on a Python web service that supports outgoing HTTPS requests.

1. In the backend host's environment settings, set `GEMINI_API_KEY`, `TRIPSPLIT_HOST=0.0.0.0`, and `TRIPSPLIT_ALLOWED_ORIGINS=https://shashwatwkb-star.github.io`.
2. In GitHub, add the non-secret repository Actions variable `TRIPSPLIT_API_BASE_URL` with the backend's HTTPS base URL and no trailing slash. Store the Gemini key only in the backend host's secret environment variables.
3. Commit and push the prototype files to `main`.
4. In the repository on GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. Do this before the first deployment run; the workflow needs Pages enabled for this repository.
5. Wait for **Publish TripSplit to GitHub Pages** to finish successfully in the **Actions** tab.
6. Visit `https://shashwatwkb-star.github.io/TripSplit/`.

If the workflow fails at **Configure GitHub Pages** with `Get Pages site failed` or a `Not Found` error, Pages has not been enabled for the repository yet. Set the source to **GitHub Actions** in Settings → Pages, return to the failed run in Actions, choose **Re-run jobs → Re-run all jobs**, and wait for the new run to complete.

The deployment workflow publishes only the frontend files. It does not publish `server.py`, `.env`, the README, license, or presentation files. Without a separately hosted backend, the dashboard still works on GitHub Pages, while the agent shows that the backend is unavailable. See [GitHub's Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Product direction

Validate whether a trip-level view helps self-bookers compare options, then add permitted provider data for a limited set of routes. The intended future experience is a small number of comparable flight + stay options with source, checked-at time, total estimate, fare and room rules, and clear handoff to the booking provider.

## Roadmap

- [x] Build dashboard trip input, demo bundles, filters, comparison, and cost breakdowns
- [x] Add a separate Gemini research-agent page with Google Search grounding support
- [x] Label sample data and explain excluded costs and agent limitations
- [x] Add sourced year-round route operators and seasonality reference to the dashboard
- [ ] Configure and deploy the backend with a Gemini API key
- [ ] Conduct interviews and usability sessions; revise the problem hypothesis
- [ ] Add permitted travel-provider integrations and source freshness tracking
- [ ] Publish a deployed demo and short walkthrough

## Contributing

Feedback, issues, and contributions are welcome. Please open an issue to discuss substantial changes before starting implementation. Be respectful and constructive in project discussions.

## License

TripSplit is distributed under the license in [`LICENSE`](LICENSE).
