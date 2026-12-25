# PropFirm RuleGuard

An independent **prop-firm rule monitoring and trading-risk planning workspace**. Start with the official documentation, select your actual account model and phase, confirm the exact account constraints, then calculate a hypothetical position size with Entry, SL and TP.

> This is an educational calculator, not a trading signal, personalized financial recommendation, broker integration, compliance certificate or guarantee of a payout/pass. Rule changes, contractual add-ons, commissions, market gaps, FX conversion, margin and execution can change the real outcome.

## What's included

- 29 model/phase profiles for FundingPips, FundedNext, Blueberry Funded, FTMO and The5ers. Some contain only a subset of known core rules, and others are source-watch placeholders. All profiles are explicitly **partial**.
- 24 registered official public documentation URLs, with source-level status, dated editorial notes and candidate model/rule URL discovery.
- Daily GitHub Actions source fingerprint monitoring, with unverified percentage candidates and rule-topic mentions. An unexplained change or failed fetch stays flagged; it never automatically overwrites reviewed numeric rules.
- Custom/manual mode for any prop firm, including models not yet catalogued.
- Account-phase risk planning using actual equity, current firm limits, existing risk, cash reserve, planned trades, max permitted lots and trade-idea exposure.
- Long/short entry, SL, TP, tick size/value, lot step, broker minimum, round-trip costs and slippage.
- Conservative lot rounding, projected SL loss and TP reward, reward/risk, cost-adjusted break-even, daily headroom and planned loss budget.
- Best-day consistency arithmetic and optional challenge-profit target scenarios.

## Run locally

Requirements: Python 3.10+ and a modern browser. Node.js 18+ for tests. No package install, account login, API key or private data is needed.

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. The browser reads the JSON catalog; do not simply double-click index.html because local file fetches are restricted. Select a firm/model/phase or use the fictional example. Read the source links and use actual account details before ticking the confirmation box.

```sh
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
```

## Automatic monitoring on GitHub

1. Push this directory (including hidden .github/workflows) to your repository's default branch.
2. In GitHub Settings → Actions → General, make sure Actions are enabled and the workflow can write contents as needed. If organization policy forbids updates, use a manually reviewed update or enable this under your policy.
3. Open Actions → **Test and monitor prop firm rules** → Run workflow. A workflow on the default branch will also run daily at 02:17 UTC (07:47 IST).
4. Check the workflow summary and data/monitor.json. The dashboard displays this JSON on its next load. A first successful scan establishes an **unreviewed baseline**, not verification; failed access is reported as unavailable. GitHub scheduling may be delayed or disabled for inactive public repositories.
5. For website hosting, optional: enable GitHub Pages's branch-based publishing from the root of your default branch if your repository visibility and plan allow it; otherwise keep the app local. A Pages deployment on bot-authored commits may require additional hosting configuration.

The monitor respects robots.txt, avoids authentication and cross-host redirects, rate-limits requests and stores fingerprints, candidate numeric percentages, rule-topic mentions and links rather than full articles. Candidate signals are heuristic, can include unrelated example numbers, and are never calculator inputs. It cannot see private dashboards, JavaScript-only or blocked documentation or every model globally. Dynamic page content can cause false positives; a fingerprint may miss changes not represented in extractable HTML. Never equate “unchanged” with complete coverage or current legal terms.

### Review an update

Inspect the official page, compare the applicable contract and all plan versions, update data/catalog.json and its source links, date, notes and rule values. Then acknowledge the exact observed hash (shown in monitor.json):

```sh
python3 scripts/monitor.py --approve SOURCE_ID --expected-hash OBSERVED_SHA256
```

Commit the catalog and monitor state together. This only acknowledges a specific document fingerprint; each profile can still be partial. Review unresolved candidate URLs from overview pages; add only verified official documentation to the source list. Never set missing numbers to zero: null means unknown, zero is an explicitly confirmed absence of a daily limit or zero minimum days as applicable.

## How the calculator works

All cash values and tick value must be in the account's currency. The effective equity floors must be supplied from the actual dashboard (or computed from the actual version-specific terms). A profile's descriptive figures are **not** automatically treated as your live floors.

```
Daily headroom = current equity − current daily equity floor
Total headroom = current equity − current total equity floor
Spendable headroom = max(0, min(daily, total) − other further open losses − safety reserve)
Personal risk = initial account size × chosen risk percentage / 100
Trade-idea capacity = confirmed idea cash cap − existing exposure on that idea
Trade risk cap = min(personal risk, spendable headroom/planned trades, remaining idea capacity)
Stop cost per lot = ceil(|entry−SL|/tick size) × tick value
                    + modeled slippage cost + round-trip costs
Maximum lots = floor(min(trade risk cap/stop cost per lot, maximum permitted lots)/lot step) × lot step
```

If no daily or idea cap applies, explicitly confirm that from your agreement rather than leaving an applicable cap blank. A positive reserve is required. If the permitted size is below minimum lot, the tool returns zero. For sell trades, SL must be above entry and TP below. The calculator does not account for nonlinear contracts, variable tick values, overnight funding unless included in costs, or recall fees; use only where the linear tick-value approximation is appropriate. Live margin and order restrictions must be confirmed independently. Stop losses can fill worse than estimated. For trailing accounts, floors may rise during an open position; static snapshot headroom is not a guarantee.

Per-idea cap is also distinct from aggregate account exposure. Several related trades may count as a single idea. Check news, timing, lot caps, EA, copy-trading, IP, minimum days, consistency, restricted strategies, and payout rules manually.

## Sources & extensibility

The date-stamped starter catalog draws from official sources, including:
- [FTMO Trading Objectives](https://ftmo.com/en/trading-objectives/)
- [FundingPips 2 Step Pro](https://help.fundingpips.com/hc/en-us/articles/34502027344017-2-Step-Pro)
- [FundedNext help center: Stellar 2-Step](https://help.fundednext.com/en/articles/17255124-stellar-2-step-challenge)
- [Blueberry Funded Prime](https://help.blueberryfunded.com/en/articles/12136509-what-is-the-prime-challenge)
- [Blueberry Funded Instant Elite](https://help.blueberryfunded.com/en/articles/11874076-instant-elite-complete-guide)
- [The5ers program overview](https://the5ers.com/challenge-programs-bootcamp-high-stakes-hyper-growth-explained/)

All official links are in data/catalog.json, with distinct profiles for different phases and purchase-date variations noted where known. Add additional firms such as FundedSquad, Shark Funded, Pipstone Capital and FundedTraderMarket by registering their actual official model documentation and reviewing each rule individually. The custom calculator is usable even while their catalog coverage is pending.

## Project layout

- index.html, style.css, app.mjs — responsive browser interface
- engine.mjs — pure, testable risk math
- data/catalog.json — reviewed partial rule profiles and official source registry
- data/monitor.json — generated monitoring state, initially empty
- scripts/monitor.py — public rule-page monitoring and manual hash acknowledgement
- tests/ — calculation/monitor tests
- .github/workflows/check.yml — CI and scheduled source monitoring

No credentials are requested or stored, no trade is placed, and inputs remain in the browser tab. The website itself makes only same-origin JSON requests; the separate monitoring script contacts configured documentation on its own runner.
