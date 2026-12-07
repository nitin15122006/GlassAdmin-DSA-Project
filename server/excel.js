import ExcelJS from "exceljs";

function cellValue(cell) {
  const value = cell.value;
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("result" in value) return value.result ?? "";
    if ("text" in value) return value.text;
    if ("richText" in value) return value.richText.map(part => part.text || "").join("");
  }
  return value;
}

export async function parseExcel(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount < 2) throw new Error("Excel file must contain a header row and at least one data row.");
  const headerRow = worksheet.getRow(1);
  const headers = Array.from({ length: worksheet.columnCount }, (_, index) =>
    String(cellValue(headerRow.getCell(index + 1))).replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")
  );
  if (!headers.some(Boolean)) throw new Error("The first worksheet must contain column headers in its first row.");
  const rows = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    const record = {};
    headers.forEach((header, index) => {
      if (header) record[header] = cellValue(row.getCell(index + 1));
    });
    if (Object.values(record).some(value => value !== "" && value !== null && value !== undefined)) rows.push(record);
  }
  if (!rows.length) throw new Error("Excel file must contain a header row and at least one data row.");
  return rows;
}
