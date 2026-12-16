# OrderGate: how to test features 11 to 16 in Chrome

Website: http://localhost:3000. Every account uses the password `ordergate123`.

| Role | Email | What this role does in features 11–16 |
|---|---|---|
| Merchandiser | `somanur@ordergate.test` | Produces verdicts, issues quotations, records the buyer's answer, runs reports |
| Commercial Manager | `mehjabin@ordergate.test` | Produces verdicts, overrides them, changes alert settings, runs reports |
| Production Planner | `moshfiq@ordergate.test` | Confirms, extends, releases or loses capacity holds, runs reports |
| Industrial Engineer | `jubair@ordergate.test` | Records achieved values and updates line efficiency, runs reports |
| Administrator | `admin@ordergate.test` | Manages users only; none of features 11–16 |

To change role, press **Sign out** and sign in with the other email.

## Before you start

Reset the demo data so the results match this guide. **This erases whatever you have typed into the app.** Run it in a second terminal inside `Project_ordergate`:

```bash
npm run db:seed
```

Do the sections in order: each one uses what the one before created. The dates below assume you test around mid-December 2026.

**Two kinds of "won't work":** sometimes the browser shows a small popup on the field (the form is never sent), and sometimes the app shows a red **Not saved** message. Both mean the input was refused.

---

## 11. Produce the Feasibility and Price Verdict

**Plain meaning:** "Can we make this order in time, and is the buyer's price high enough?"
**Sign in:** Merchandiser. **Go to:** Enquiries → open an enquiry → **Verdict** tab.

| Step | What to do | What you should see |
|---|---|---|
| 1 | Open **ENQ-2027-0041** → Verdict → **Produce verdict** (before any price floor) | Refused: "Calculate the price floor first (Costing tab)." |
| 2 | **Costing** tab → **Calculate price floor**, then Verdict → **Produce verdict** | **Accept**: target $4.10 is above the floor (about $2.30) and the date is possible |
| 3 | Do the same for **ENQ-2027-0044** | **Decline**: price $14.50 is below the floor (about $22.11) and the date also fails |
| 4 | Edit 0041: **Target price / piece** `1.80`. Then Costing → **Recalculate**, Verdict → **Produce a new verdict** | **Counter with a revised price** |
| 5 | Edit 0041: price back to `4.10`, shipment date `2027-01-05`. Recalculate, new verdict | **Counter with a revised date** (suggests about 24 Feb 2027, because of fabric lead time) |
| 6 | Edit 0041: shipment date back to `2027-04-15`. Recalculate, new verdict | **Accept** again |

The floor uses the current exchange rate, so the dollar amounts can differ by a few cents.

## 12. Issue and Version Quotations

**Plain meaning:** "Send the buyer a price and reserve factory time for them."
**Sign in:** Merchandiser. **Go to:** ENQ-2027-0041 → **Quotations** tab.

| Price | Hold days | Result |
|---|---|---|
| `1.00` | `7` | Won't work: popup, price is below the floor |
| `4.10` | `0` | Won't work: popup, at least 1 day |
| `4.10` | `90` | Won't work: popup, at most 60 days |
| `4.10` | `7` | **Works:** "Issued ENQ-2027-0041-Q1 and held capacity" |
| `4.00` | `7` | **Works:** creates Q2; Q1 now shows as superseded |

- Under **Buyer response**, choose **Accepted** and press **Save response** → "Buyer response saved".
- Open ENQ-2027-0044 → Quotations → refused: "This verdict is Decline. A commercial manager must override it before it can be quoted."

## 13. Record Decision Overrides with Mandatory Reason

**Plain meaning:** "A manager may overrule the system, but must write why."
**Sign in:** Commercial Manager. **Go to:** ENQ-2027-0044 → **Verdict** tab → override box. New decision: **Accept**.

| Approved price | Reason | Result |
|---|---|---|
| `14.50` | `ok` | Won't work: popup, at least 10 characters |
| `14.50` | ten spaces | Won't work: "Write a reason of at least 10 characters." |
| `0` | `Strategic buyer, approved for this season` | Won't work: popup, price must be above zero |
| `14.50` | `Strategic buyer, approved for this season` | **Works:** "Override recorded" |

Then check:
- The page shows the change from Decline to Accept, with the reason.
- **Alerts** lists "Verdict overridden on ENQ-2027-0044".
- Sign in as Merchandiser: there is no override box, but 0044 can now be quoted.

## 14. Manage Capacity Holds, Confirmation and Expiry

**Plain meaning:** "Reserved factory time expires unless the order is confirmed."
**Sign in:** Production Planner. **Go to:** **Capacity holds**.

| What to do | Result |
|---|---|
| On 0041-Q2, days to extend `0`, or `45` | Won't work: popup, 1 to 30 days |
| Days to extend `5` → **Extend** | **Works:** "Hold extended by 5 days" |
| **Confirm order** on 0041-Q2 | **Works:** "Hold converted to committed capacity"; it moves to Confirmed orders |
| On 0043, **Mark lost** with the reason empty or `no` | Won't work: popup, the reason needs 3 or more characters |
| On 0043, reason `Buyer chose another supplier` → **Mark lost** | **Works:** the hold is released |
| Hold settings: `90` as default validity | Won't work: popup, at most 60 |
| Hold settings: `7` and `2` → **Save settings** | **Works:** "Hold settings saved" |

**Release hold** frees the time without marking the order lost. Sign in as Merchandiser to show that the holds are visible but these buttons are not.

## 15. Post-Commitment Variance Review and Efficiency Learning Loop

**Plain meaning:** "Compare what we planned with what really happened, and plan better next time."
**Sign in:** Industrial Engineer. **Go to:** **Variance review**.

- **ENQ-2027-0047** already has results and shows as **loss-making**. Open it to see the causes.
- Open **ENQ-2027-0042** and try these under "Record achieved values", on the first line:

| SMV | Efficiency % | Result |
|---|---|---|
| empty | empty | Won't work: "Enter the actual values for at least one line." |
| `9.5` | empty | Won't work: "enter efficiency as a percentage, for example 58." |
| `9.5` | `0.55` | Won't work: popup, write 55, not 0.55 |
| `9.5` | `150` | Won't work: popup, at most 100 |
| `9.5` | `55` | **Works:** "Actuals saved" |

Then, under "Update the line efficiency profile", press **Update LN-…** → "Line efficiency profile updated". Future feasibility checks use the new figure. A second change for the same line on the same date is refused.

## 16. Generate and Export Decision Reports and Send Automated Alerts

**Sign in:** Commercial Manager.

### Reports (Decision reports)

1. Choose **Enquiry pipeline**, **Win and loss**, **Capacity utilisation** and **Margin variance** in turn, pressing **Generate report** each time.
2. Press **Download CSV** and open the file.
3. A From date later than the To date is not an error: the app swaps them.
4. **Export to Google Sheets** appears only after Google is connected. Until then the page says "Google Sheets is not connected."

### Alerts

1. Press **Check now** → "N conditions need attention". Expect alerts such as an exchange-rate movement, a hold about to expire and the override from section 13. The exact number depends on today's rate and date.
2. Press **Check now** again: the same event is not listed twice.
3. Press **Mark followed up** on one alert: it moves to Resolved.
4. Under **Alert settings**:

| Unanswered after (days) | Rate movement (%) | Result |
|---|---|---|
| `0` | `2` | Won't work: popup, at least 1 |
| `3` | `80` | Won't work: popup, at most 50 |
| `3` | `1.5` | **Works:** "Alert settings saved" |

Only the Commercial Manager sees Alert settings. Without Gmail connected, alerts appear in the app only. With it connected, they are also emailed to `ALERT_EMAIL_TO`.

## Showing that roles are enforced

Sign in as Administrator: the menu has no Capacity holds, Variance review, Decision reports or Alerts. Typing http://localhost:3000/reports shows an error instead of the report.

## A one-minute summary for your audience

1. **11** decides: accept, decline, or counter with a new price or date.
2. **12** quotes the buyer and reserves factory time.
3. **13** lets a manager overrule, with a written reason on record.
4. **14** confirms the reservation or lets it go.
5. **15** compares plan with reality and improves the next estimate.
6. **16** reports the results and warns people before something is missed.
