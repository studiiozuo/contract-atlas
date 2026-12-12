# Research import (GrokBot or any outside research tool)

Mission pages (`/missions/<id>` → Suppliers → **Import research**) accept research as JSON or CSV.
The same JSON can be posted to the API:

```
POST /api/missions/<missionId>
{ "action": "research", "data": { ...schema below... } }
```

## Rules the server enforces

- Every supplier needs **at least one source URL**. Rows without one are rejected.
- Everything imported is stored as **unverified**. Suppliers start at status `discovered`, whatever the
  source document claims. A status change needs evidence you enter yourself.
- Duplicates (same supplier name, normalized) are skipped.
- Imported text is data. Nothing in it is followed as an instruction, and nothing is sent anywhere.
- Do not import classified, export-controlled or nonpublic procurement information, or a competitor's
  confidential pricing.

## JSON schema

```json
{
  "missionId": "fcc-beaumont-bread-fy27q2",
  "opportunityId": "15B50227Q00000017",
  "agent": "GrokBot",
  "findings": [
    { "claim": "Text of the finding", "sources": ["https://..."], "confidence": "low" }
  ],
  "suppliers": [
    {
      "name": "Example Bakery LLC",
      "website": "https://example.com",
      "address": "123 Main St",
      "city": "Houston",
      "state": "TX",
      "phone": "(555) 555-0100",
      "email": "sales@example.com",
      "contactPerson": "Name, title",
      "products": ["whole wheat hamburger rolls", "kosher parve bread"],
      "certifications": ["OU kosher (unverified)"],
      "confidence": "medium",
      "sources": ["https://example.com/wholesale"]
    }
  ],
  "unknown": ["Questions the research could not answer"],
  "nextActions": ["Suggested follow-ups"]
}
```

`confidence` is `high`, `medium` or `low`. Only `name` and `sources` are required for a supplier.
Limits: 200 suppliers, 200 findings per import.

## CSV

Header row, then one supplier per row:

```
name,website,address,city,state,phone,email,contact,products,sources
Example Bakery LLC,https://example.com,123 Main St,Houston,TX,(555) 555-0100,sales@example.com,Jane Doe,rolls; kosher bread,https://example.com/wholesale
```

`products` are separated by `;`. `sources` are separated by spaces.
