import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseExcel } from "./excel.js";
import { buildBusinessInsights } from "./businessInsights.js";

test("parses an Excel worksheet into normalized rows for analytics", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Orders");
  sheet.addRow(["Order Date", "Order No", "Buyer Email", "Product", "Department", "Qty", "Unit Price", "Sales"]);
  sheet.addRow([new Date("2025-03-01T00:00:00Z"), "X-1", "x@example.com", "Gadget", "Technology", 2, 4.5, null]);
  sheet.getCell("H2").value = { formula: "F2*G2", result: 9 };

  const rows = await parseExcel(Buffer.from(await workbook.xlsx.writeBuffer()));
  const result = buildBusinessInsights({ rows });

  assert.equal(rows[0].order_date, "2025-03-01");
  assert.equal(result.kpis.totalRevenue, 9);
  assert.equal(result.kpis.totalOrders, 1);
  assert.equal(result.revenueByCategory[0].name, "Technology");
});

test("rejects Excel workbooks without a data row", async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Empty").addRow(["Order Date", "Sales"]);
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

  await assert.rejects(() => parseExcel(buffer), /header row and at least one data row/);
});
