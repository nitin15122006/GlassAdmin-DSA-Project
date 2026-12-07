import test from "node:test";
import assert from "node:assert/strict";
import { buildBusinessInsights } from "./businessInsights.js";

test("aggregates alternate column names and repeated order lines", () => {
  const result = buildBusinessInsights({
    rows: [
      { "Transaction Date": "2025-01-03", "Order No": "A-1", "Buyer Email": "a@example.com", "Item Name": "Phone", Department: "Electronics", Qty: "2", "Unit Price": "50", "Payment Type": "Card", State: "West" },
      { "Transaction Date": "2025-01-03", "Order No": "A-1", "Buyer Email": "a@example.com", "Item Name": "Case", Department: "Accessories", Qty: "1", "Unit Price": "10", "Payment Type": "Card", State: "West" },
      { "Transaction Date": "2025-02-01", "Order No": "B-1", "Buyer Email": "b@example.com", "Item Name": "Phone", Department: "Electronics", Qty: "1", "Unit Price": "50", "Payment Type": "UPI", State: "South" }
    ]
  });

  assert.equal(result.kpis.totalRevenue, 160);
  assert.equal(result.kpis.totalOrders, 2);
  assert.equal(result.kpis.totalCustomers, 2);
  assert.equal(result.kpis.averageOrderValue, 80);
  assert.equal(result.kpis.totalProducts, 2);
  assert.equal(result.kpis.bestSellingProduct, "Phone");
  assert.equal(result.kpis.highestRevenueCategory, "Electronics");
  assert.equal(result.kpis.salesGrowthPercentage, ((50 - 110) / 110) * 100);
  assert.equal(result.paymentMethods.length, 2);
  assert.ok(result.recommendations.some(item => item.title === "Investigate the recent sales decline"));
});

test("calculates revenue from quantity and unit price aliases", () => {
  const result = buildBusinessInsights({
    rows: [{ Date: "2025-05-01", "Receipt ID": "R-1", Customer: "C-1", Product: "Item", Qty: 3, Rate: 12 }]
  });

  assert.equal(result.kpis.totalRevenue, 36);
  assert.equal(result.kpis.averageOrderValue, 36);
  assert.equal(result.dataGaps.some(gap => gap.startsWith("Monthly trend")), false);
  assert.ok(result.dataGaps.some(gap => gap.startsWith("Category comparison")));
});

test("reports missing measures as unavailable instead of fabricated zeros", () => {
  const result = buildBusinessInsights({ rows: [{ Status: "Complete" }] });

  assert.equal(result.kpis.totalRevenue, null);
  assert.equal(result.kpis.totalCustomers, null);
  assert.equal(result.kpis.averageOrderValue, null);
  assert.deepEqual(result.monthlySales, []);
  assert.ok(result.dataGaps.some(gap => gap.startsWith("Revenue analysis")));
  assert.ok(result.dataGaps.some(gap => gap.startsWith("Customer analysis")));
});

test("calculates RFM segments only when customer, date, and revenue data are available", () => {
  const rows = [
    { Date: "2025-01-01", "Order ID": "1", "Customer ID": "A", Revenue: 10 },
    { Date: "2025-01-02", "Order ID": "2", "Customer ID": "B", Revenue: 20 },
    { Date: "2025-01-03", "Order ID": "3", "Customer ID": "C", Revenue: 30 },
    { Date: "2025-01-04", "Order ID": "4", "Customer ID": "D", Revenue: 40 }
  ];
  const result = buildBusinessInsights({ rows });

  assert.equal(result.rfm.available, true);
  assert.equal(result.rfm.segments.reduce((sum, segment) => sum + segment.value, 0), 4);
});
