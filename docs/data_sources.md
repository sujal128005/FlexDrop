# Data sources

Every outside number used in the deck, the docs or the model calibration. Checked on 20 December 2026.
Simulation outputs are **not** in this table: they come from `flexdrop pipeline` on synthetic orders.

## Swiggy (company disclosures, Q2 FY27 shareholder letter and KPI book, Jul-Sep 2026)

| Figure | Value |
| --- | --- |
| Food delivery GOV | ₹10,054 Cr (+17.7% YoY) |
| Food delivery monthly transacting users | 19.8 million |
| Food delivery Adjusted EBITDA | ₹341 Cr (3.4% of GOV) |
| Food delivery contribution margin | 7.7% of GOV |
| Platform frequency (orders per transacting user per month) | 4.53 (Q2 FY25), 4.10 (Q2 FY26), 4.01 (Q2 FY27) |
| Instamart GOV / AOV | ₹9,230 Cr / ₹708 |
| Stated cost lever | "higher order density and short-distance orders" |

FY26 annual food delivery: 714.3 million orders, average order value ₹484, GOV ₹34,593 Cr.

Source: Swiggy investor relations, https://www.swiggy.com/corporate/investor-relations/

## Delivery cost and delivery partners

| Figure | Value | Source |
| --- | --- | --- |
| Delivery cost per food delivery order | about ₹55-60 (fuel about 20%) | Elara Capital, May 2026, [BusinessToday](https://www.businesstoday.in/india/story/why-your-swiggy-zomato-order-may-get-costlier-now-heres-the-math-532426-2026-05-20) |
| Delivery partner earnings, industry reference | ₹102 per logged-in hour excluding tips (2025) | Zomato disclosure, [BusinessToday](https://www.businesstoday.in/latest/corporate/story/look-at-the-full-picture-deepinder-goyal-breaks-down-delivery-partner-earnings-with-hard-facts-509252-2026-01-02) |

## Students

| Figure | Value | Source |
| --- | --- | --- |
| Higher-education enrolment in India | 4.46 crore (2022-23), 4.50 crore (2023-24) | AISHE, Ministry of Education |
| Swiggy student programme | ages 18-25, launched May 2025 | Swiggy announcement |

## Existing Swiggy product closest to this idea: Eco Saver

Swiggy already offers an opt-in "Eco Saver" mode: wait longer, orders are batched, small discount.
A product designer's public case study reports batching moving from 10-15% to 25% of orders in a pilot,
and that discounts of ₹0, ₹5, ₹10 and ₹15 were tested
([portfolio](https://sanyams-portfolio.webflow.io/work/turning-a-pit-into-an-opportunity-with-eco-saver-delivery),
self-reported, not audited). FlexDrop is therefore **not** claiming that batching with consent is new.
The `static_offer` simulation policy (10 minutes, ₹5, everyone) stands in for a fixed offer; it is our
model of the public description, not Swiggy's implementation.

## Swiggy MCP

Tool names, arguments and result fields used by the client and sandbox follow
https://mcp.swiggy.com/builders/docs/ . The prototype does not call Swiggy's production servers in the demo.

## How the model is calibrated

`CostParams` in `src/flexdrop/config.py` is set so that solo (unbatched) delivery costs about the
published ₹55-60 per order on the campus scenario. The split between base fee, distance, time and
overhead is our assumption; Swiggy does not publish it.

## Primary research

About 100 students at the team's institute in Kurnool, interviewed face to face by the team.
Observations: students of the same campus ordering at similar times get different delivery partners;
partner assignment takes about 2 to 15 minutes, longer at peak hours; students want a real discount and fear that batching means
waiting longer. No percentages are claimed because the interviews were not recorded as a structured survey.
