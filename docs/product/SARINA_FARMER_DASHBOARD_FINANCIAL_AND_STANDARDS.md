# Farmer dashboard: financial summary and standards guide

## Financial summary card

The farmer home map view mounts `FarmFinancialSummary` for the currently selected farm.

Data sources are read-only:
- `marketplace_produce_offers`: farm-to-product association, published offer quantities, and order-item attribution.
- `marketplace_products`: current stock and reserved stock for the farm's published offers.
- `marketplace_orders` + `marketplace_order_items`: quantities and line totals for confirmed, processing, shipped, and delivered orders attributed to the farm's offers. Fully refunded and failed orders are excluded; partially refunded items remain in sold quantity but are excluded from revenue.
- `crop_activities`: recorded fertilizer and pesticide activity costs.
- `service_contracts` + `contract_invoices` + `contract_settlement_allocations`: open invoices for human-expert, hybrid, and field-service contracts, reduced by paid expert-fee/result-share allocations.

The summary does not create or infer transactions. Missing values are shown as unavailable. Currency groups are kept separate; no exchange rate conversion is invented. Gross profit is an estimate from recorded sales less open specialist invoices and recorded fertilizer/pesticide costs only. Other operating costs are not included.

A narrowly scoped RLS SELECT policy, `farmers_read_own_crop_activities`, lets a farmer read crop activities only when the activity belongs to a farm owned by their authenticated SARINA profile. Existing expert access remains unchanged.

## Standards and health-permit guide

`StandardsGuide` appears inside the farmer's Organizations section. It distinguishes fresh/raw produce from processed or packaged food and presents an educational preparation checklist, not a permit decision or guarantee. Health code and سیب سلامت requirements must be confirmed with the competent Food and Drug Administration / medical-university authority for the specific product and activity. The National Standards Organization is a separate authority.
