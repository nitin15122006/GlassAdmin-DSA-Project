const fields = {
  date: ["orderdate", "date", "purchasedate", "transactiondate", "createdat", "invoicedate", "txndate", "timestamp", "orderdatetime", "purchasetimestamp"],
  orderId: ["orderid", "orderno", "ordernumber", "ordercode", "transactionid", "invoiceno", "invoicenumber", "receiptid", "billno", "purchaseid"],
  revenue: ["sales", "revenue", "amount", "total", "totalamount", "salesamount", "salesrevenue", "totalrevenue", "ordervalue", "orderamount", "netsales", "gmv", "subtotal", "grandtotal", "transactionamount", "netamount"],
  quantity: ["quantity", "qty", "units", "unitssold", "productquantity", "itemquantity", "unitsordered", "noofunits", "count"],
  unitPrice: ["price", "unitprice", "unitcost", "sellingprice", "productprice", "rate"],
  customer: ["customerid", "customeremail", "buyeremail", "clientemail", "email", "customername", "customer", "clientid", "clientname", "userid", "buyerid", "buyername", "buyer", "householdkey"],
  product: ["productid", "productname", "product", "itemid", "itemname", "item", "sku", "skuname", "producttitle"],
  category: ["productcategory", "category", "department", "producttype", "itemcategory"],
  region: ["region", "state", "city", "location", "area", "zone", "province", "country"],
  payment: ["paymentmethod", "payment", "method", "paymenttype", "paymode", "modeofpayment"],
  segment: ["customersegment", "segment", "customertype", "customergroup", "loyaltysegment"]
};

const segmentNames = ["Champions", "Loyal Customers", "At Risk", "New Customers", "Developing Customers"];
const normalizeKey = value => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const cleanLabel = value => String(value ?? "").trim();

function rowReader(row) {
  const values = new Map();
  Object.entries(row || {}).forEach(([key, value]) => {
    const normalized = normalizeKey(key);
    if (normalized && value !== undefined && value !== null && String(value).trim() !== "" && !values.has(normalized)) {
      values.set(normalized, value);
    }
  });
  return aliases => {
    for (const alias of aliases) {
      const value = values.get(alias);
      if (value !== undefined) return value;
    }
    return null;
  };
}

function parseNumber(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const normalized = String(value).trim().replace(/[,$₹£€\s]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === "number" && value > 20000 && value < 100000) {
    return new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10);
  }
  const parsed = new Date(value);
  return value && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : null;
}

function currencyNumber(value) {
  return value === null || value === undefined ? "Insufficient data" : Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function countLabel(value, singular, plural = `${singular}s`) {
  return `${Number(value).toLocaleString("en-IN")} ${value === 1 ? singular : plural}`;
}

function quantileScores(customers, valueKey, reverse = false) {
  const sorted = [...customers].sort((a, b) => a[valueKey] - b[valueKey]);
  const scoreById = new Map();
  sorted.forEach((customer, index) => {
    const ascendingScore = Math.min(5, Math.floor(index * 5 / sorted.length) + 1);
    scoreById.set(customer.id, reverse ? 6 - ascendingScore : ascendingScore);
  });
  return scoreById;
}

function classifyRfm(recency, frequency, monetary) {
  if (recency >= 4 && frequency >= 4 && monetary >= 4) return "Champions";
  if (recency <= 2 && frequency >= 3) return "At Risk";
  if (frequency >= 4 && recency >= 3) return "Loyal Customers";
  if (frequency <= 2 && recency >= 4) return "New Customers";
  return "Developing Customers";
}

export function buildBusinessInsights({ rows = [], filename = null, source = "uploaded", catalogProducts = [], customers: suppliedCustomers = [] } = {}) {
  const records = (Array.isArray(rows) ? rows : []).map((row, index) => {
    const read = rowReader(row);
    const rawRevenue = read(fields.revenue);
    const quantity = parseNumber(read(fields.quantity));
    const unitPrice = parseNumber(read(fields.unitPrice));
    const explicitRevenue = parseNumber(rawRevenue);
    const revenue = explicitRevenue !== null ? explicitRevenue : quantity !== null && unitPrice !== null ? quantity * unitPrice : null;
    return {
      index,
      orderId: cleanLabel(read(fields.orderId)),
      date: parseDate(read(fields.date)),
      revenue,
      quantity,
      customer: cleanLabel(read(fields.customer)),
      customerSegment: cleanLabel(read(fields.segment)),
      product: cleanLabel(read(fields.product)),
      category: cleanLabel(read(fields.category)),
      region: cleanLabel(read(fields.region)),
      payment: cleanLabel(read(fields.payment))
    };
  });

  const orders = new Map();
  const products = new Map();
  const categories = new Map();
  const regions = new Map();
  const monthly = new Map();
  const categoryMonthly = new Map();
  const customerMap = new Map();
  let revenueRecords = 0;
  let quantityRecords = 0;

  records.forEach(record => {
    const orderKey = record.orderId || `row-${record.index}`;
    if (!orders.has(orderKey)) {
      orders.set(orderKey, { id: orderKey, revenue: 0, hasRevenue: false, customer: "", date: null, region: "", payment: "" });
    }
    const order = orders.get(orderKey);
    if (record.revenue !== null) {
      order.revenue += record.revenue;
      order.hasRevenue = true;
      revenueRecords++;
    }
    if (!order.customer && record.customer) order.customer = record.customer;
    if (!order.date && record.date) order.date = record.date;
    if (!order.region && record.region) order.region = record.region;
    if (!order.payment && record.payment) order.payment = record.payment;

    if (record.product) {
      if (!products.has(record.product)) {
        products.set(record.product, { name: record.product, revenue: 0, hasRevenue: false, unitsSold: 0, hasQuantity: false, orders: new Set(), category: record.category });
      }
      const product = products.get(record.product);
      if (record.revenue !== null) {
        product.revenue += record.revenue;
        product.hasRevenue = true;
      }
      if (record.quantity !== null) {
        product.unitsSold += record.quantity;
        product.hasQuantity = true;
      }
      product.orders.add(orderKey);
      if (!product.category && record.category) product.category = record.category;
    }

    if (record.category && record.revenue !== null) {
      categories.set(record.category, (categories.get(record.category) || 0) + record.revenue);
      if (record.date) {
        if (!categoryMonthly.has(record.category)) categoryMonthly.set(record.category, new Map());
        const monthValues = categoryMonthly.get(record.category);
        const month = record.date.slice(0, 7);
        monthValues.set(month, (monthValues.get(month) || 0) + record.revenue);
      }
    }
    if (record.region && record.revenue !== null) regions.set(record.region, (regions.get(record.region) || 0) + record.revenue);
    if (record.date && record.revenue !== null) {
      const month = record.date.slice(0, 7);
      if (!monthly.has(month)) monthly.set(month, { revenue: 0, orders: new Set() });
      const monthData = monthly.get(month);
      monthData.revenue += record.revenue;
      monthData.orders.add(orderKey);
    }

    if (record.customer) {
      if (!customerMap.has(record.customer)) {
        customerMap.set(record.customer, { id: record.customer, orders: new Set(), revenue: 0, lastDate: null, segment: record.customerSegment });
      }
      const customer = customerMap.get(record.customer);
      customer.orders.add(orderKey);
      if (record.revenue !== null) customer.revenue += record.revenue;
      if (record.date && (!customer.lastDate || record.date > customer.lastDate)) customer.lastDate = record.date;
      if (record.customerSegment) customer.segment = record.customerSegment;
    }
    if (record.quantity !== null) quantityRecords++;
  });

  const totalRevenue = revenueRecords ? [...orders.values()].reduce((sum, order) => sum + (order.hasRevenue ? order.revenue : 0), 0) : null;
  const totalOrders = orders.size || null;
  const averageOrderValue = totalRevenue !== null && totalOrders && revenueRecords === records.length ? totalRevenue / totalOrders : null;
  const catalogCount = Array.isArray(catalogProducts) && catalogProducts.length ? catalogProducts.length : null;
  const totalProducts = products.size || catalogCount;
  const monthlySales = [...monthly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, value]) => ({ month, revenue: value.revenue, orders: value.orders.size }));
  const revenueByCategory = [...categories.entries()].map(([name, sales]) => ({ name, sales })).sort((a, b) => b.sales - a.sales);
  const salesByRegion = [...regions.entries()].map(([name, sales]) => ({ name, sales })).sort((a, b) => b.sales - a.sales);
  const productRows = [...products.values()].map(product => ({
    name: product.name,
    category: product.category || null,
    revenue: product.hasRevenue ? product.revenue : null,
    unitsSold: product.hasQuantity ? product.unitsSold : null,
    orders: product.orders.size
  }));
  const rankingKey = quantityRecords ? "unitsSold" : "revenue";
  const rankedProducts = productRows.filter(product => product[rankingKey] !== null).sort((a, b) => b[rankingKey] - a[rankingKey]);
  const bestProduct = rankedProducts[0] || null;
  const bestCategory = revenueByCategory[0] || null;
  const orderedMonths = monthlySales;
  const previousMonth = orderedMonths.length > 1 ? orderedMonths[orderedMonths.length - 2] : null;
  const latestMonth = orderedMonths.length ? orderedMonths[orderedMonths.length - 1] : null;
  const salesGrowthPercentage = previousMonth && previousMonth.revenue !== 0
    ? ((latestMonth.revenue - previousMonth.revenue) / Math.abs(previousMonth.revenue)) * 100
    : null;

  const paymentMap = new Map();
  orders.forEach(order => {
    if (!order.payment) return;
    if (!paymentMap.has(order.payment)) paymentMap.set(order.payment, { name: order.payment, orders: 0, revenue: 0 });
    const payment = paymentMap.get(order.payment);
    payment.orders++;
    if (order.hasRevenue) payment.revenue += order.revenue;
  });
  const paymentMethods = [...paymentMap.values()].sort((a, b) => b.orders - a.orders);

  const customerRows = [...customerMap.values()];
  const suppliedFrequencyRows = (Array.isArray(suppliedCustomers) ? suppliedCustomers : [])
    .map(customer => ({ frequency: parseNumber(customer.orders_count ?? customer.orders) }))
    .filter(customer => customer.frequency !== null);
  const customerFrequencies = suppliedFrequencyRows.length
    ? suppliedFrequencyRows.map(customer => customer.frequency)
    : customerRows.map(customer => customer.orders.size);
  const customerAnalysis = customerFrequencies.length ? (() => {
    const repeatCustomers = customerFrequencies.filter(frequency => frequency > 1).length;
    const newCustomers = customerFrequencies.length - repeatCustomers;
    return {
      available: true,
      total: customerFrequencies.length,
      newCustomers,
      repeatCustomers,
      repeatRate: customerFrequencies.length ? (repeatCustomers / customerFrequencies.length) * 100 : null
    };
  })() : { available: false, message: "Insufficient data for this analysis." };

  const datedCustomers = customerRows.filter(customer => customer.lastDate && customer.orders.size);
  let rfm = { available: false, message: "Insufficient data for this analysis." };
  if (datedCustomers.length >= 4 && totalRevenue !== null && revenueRecords === records.length && records.some(record => record.customer && record.date && record.revenue !== null)) {
    const latestDate = datedCustomers.reduce((latest, customer) => customer.lastDate > latest ? customer.lastDate : latest, datedCustomers[0].lastDate);
    const customersWithRfm = datedCustomers.map(customer => ({
      ...customer,
      recency: Math.round((new Date(`${latestDate}T00:00:00Z`) - new Date(`${customer.lastDate}T00:00:00Z`)) / 86400000),
      frequency: customer.orders.size,
      monetary: customer.revenue
    }));
    const recencyScores = quantileScores(customersWithRfm, "recency", true);
    const frequencyScores = quantileScores(customersWithRfm, "frequency");
    const monetaryScores = quantileScores(customersWithRfm, "monetary");
    const counts = Object.fromEntries(segmentNames.map(name => [name, 0]));
    customersWithRfm.forEach(customer => {
      const segment = classifyRfm(recencyScores.get(customer.id), frequencyScores.get(customer.id), monetaryScores.get(customer.id));
      counts[segment]++;
    });
    rfm = { available: true, basis: "Recency relative to the latest dataset date, distinct order frequency, and customer revenue", segments: Object.entries(counts).map(([name, value]) => ({ name, value })) };
  }

  const findings = [];
  if (totalRevenue !== null) findings.push(`The dataset contains ${currencyNumber(totalRevenue)} in recorded revenue across ${countLabel(totalOrders, "order")}.`);
  if (bestCategory) findings.push(`${bestCategory.name} is the highest-revenue category at ${currencyNumber(bestCategory.sales)}.`);
  if (previousMonth && latestMonth && salesGrowthPercentage !== null) {
    const direction = salesGrowthPercentage > 0 ? "increased" : salesGrowthPercentage < 0 ? "decreased" : "was unchanged";
    findings.push(`Sales ${direction} ${Math.abs(salesGrowthPercentage).toFixed(1)}% in the latest observed month (${latestMonth.month}) compared with the previous observed month (${previousMonth.month}).`);
    const categoryChanges = [...categoryMonthly.entries()].map(([name, values]) => ({
      name,
      change: (values.get(latestMonth.month) || 0) - (values.get(previousMonth.month) || 0)
    })).sort((a, b) => a.change - b.change);
    if (salesGrowthPercentage < 0 && categoryChanges[0]?.change < 0) {
      findings.push(`${categoryChanges[0].name} had the largest calculated category revenue decline between those months (${currencyNumber(Math.abs(categoryChanges[0].change))}); this is a measured co-occurrence, not proof of cause.`);
    }
  }
  if (rankedProducts.length) {
    findings.push(`${bestProduct.name} leads by ${rankingKey === "unitsSold" ? "units sold" : "recorded revenue"}${rankingKey === "unitsSold" ? ` (${bestProduct.unitsSold.toLocaleString("en-IN")} units)` : ` (${currencyNumber(bestProduct.revenue)})`}.`);
    if (rankedProducts.length > 1) findings.push(`${rankedProducts[rankedProducts.length - 1].name} has the lowest recorded ${rankingKey === "unitsSold" ? "unit sales" : "revenue"} among ${rankedProducts.length} identified products.`);
  }
  if (salesByRegion.length > 1) findings.push(`${salesByRegion[0].name} is the highest-revenue region; ${salesByRegion[salesByRegion.length - 1].name} is the lowest in this dataset.`);
  if (customerAnalysis.available) findings.push(`${customerAnalysis.repeatCustomers} of ${customerAnalysis.total} identified customers placed more than one recorded order (${customerAnalysis.repeatRate.toFixed(1)}%).`);
  if (paymentMethods.length > 1) findings.push(`${paymentMethods[0].name} is the most frequently recorded payment method (${paymentMethods[0].orders} orders).`);

  const recommendations = [];
  if (salesGrowthPercentage !== null && salesGrowthPercentage < 0) {
    recommendations.push({
      title: "Investigate the recent sales decline",
      explanation: "Revenue in the latest available month is lower than the preceding month.",
      evidence: `${previousMonth.month}: ${currencyNumber(previousMonth.revenue)}; ${latestMonth.month}: ${currencyNumber(latestMonth.revenue)} (${salesGrowthPercentage.toFixed(1)}%).`,
      priority: salesGrowthPercentage <= -15 ? "High" : "Medium",
      action: "Review product, category, region, and channel performance for these periods before selecting a targeted campaign."
    });
  }
  if (customerAnalysis.available && customerAnalysis.repeatCustomers < customerAnalysis.newCustomers) {
    recommendations.push({
      title: "Strengthen customer retention",
      explanation: "Fewer identified customers are repeat buyers than one-time buyers.",
      evidence: `${customerAnalysis.repeatCustomers} repeat customers versus ${customerAnalysis.newCustomers} customers with one recorded order.`,
      priority: "Medium",
      action: "Test a post-purchase follow-up or loyalty offer, then compare repeat purchase rates in a later period."
    });
  }
  if (quantityRecords && rankedProducts.length > 1) {
    const averageUnits = rankedProducts.reduce((sum, product) => sum + (product.unitsSold || 0), 0) / rankedProducts.length;
    if (bestProduct.unitsSold > averageUnits) {
      recommendations.push({
        title: "Review stock coverage for the leading product",
        explanation: "The leading product has unit sales above the average across identified products.",
        evidence: `${bestProduct.name}: ${bestProduct.unitsSold.toLocaleString("en-IN")} units versus a ${averageUnits.toFixed(1)}-unit product average.`,
        priority: "Medium",
        action: "Check current stock and supplier lead time before adjusting replenishment."
      });
    }
  }
  if (salesByRegion.length > 1 && totalRevenue > 0) {
    const averageRegionRevenue = totalRevenue / salesByRegion.length;
    const lowestRegion = salesByRegion[salesByRegion.length - 1];
    if (lowestRegion.sales < averageRegionRevenue * 0.5) {
      recommendations.push({
        title: "Investigate the lowest-revenue region",
        explanation: "One region contributes less than half of the average revenue per observed region.",
        evidence: `${lowestRegion.name}: ${currencyNumber(lowestRegion.sales)} versus average regional revenue of ${currencyNumber(averageRegionRevenue)}.`,
        priority: "Low",
        action: "Check regional availability, delivery coverage, and marketing reach before running a localized test."
      });
    }
  }
  const recentMonths = monthlySales.slice(-3);
  if (recentMonths.length === 3 && categories.size > 1) {
    const equalShare = 1 / categories.size;
    const underperformingCategory = [...categoryMonthly.entries()].map(([name, values]) => {
      const shares = recentMonths.map(month => month.revenue > 0 ? (values.get(month.month) || 0) / month.revenue : null);
      return { name, shares };
    }).find(category => category.shares.every(share => share !== null && share < equalShare * 0.5));
    if (underperformingCategory) {
      recommendations.push({
        title: "Review the low-contribution category",
        explanation: "This category remained below half of an equal-share benchmark across the latest three observed months.",
        evidence: `${underperformingCategory.name} share by month: ${underperformingCategory.shares.map((share, index) => `${recentMonths[index].month} ${(share * 100).toFixed(1)}%`).join(", ")}.`,
        priority: "Low",
        action: "Review its assortment, pricing, availability, and customer demand before changing the category strategy."
      });
    }
  }
  if (averageOrderValue !== null && orders.size >= 3) {
    const orderValues = [...orders.values()].filter(order => order.hasRevenue).map(order => order.revenue).sort((a, b) => a - b);
    const medianOrderValue = orderValues.length % 2
      ? orderValues[Math.floor(orderValues.length / 2)]
      : (orderValues[orderValues.length / 2 - 1] + orderValues[orderValues.length / 2]) / 2;
    if (averageOrderValue < medianOrderValue) {
      recommendations.push({
        title: "Test bundles to improve order value",
        explanation: "Average order value is below the median order value in this dataset.",
        evidence: `AOV: ${currencyNumber(averageOrderValue)}; median order value: ${currencyNumber(medianOrderValue)}.`,
        priority: "Low",
        action: "Pilot complementary-product bundles and compare their order values with the current baseline."
      });
    }
  }
  const dataGaps = [];
  if (totalRevenue === null) dataGaps.push("Revenue analysis: include a sales/amount column, or both quantity and unit price.");
  else if (revenueRecords < records.length) dataGaps.push(`Revenue analysis is partial: ${records.length - revenueRecords} of ${records.length} rows have no usable sales amount or price and quantity.`);
  if (records.length && records.every(record => !record.orderId)) dataGaps.push("Order count uses row count because no order identifier was detected.");
  if (!monthlySales.length) dataGaps.push("Monthly trend and growth: include a recognizable date column and revenue values.");
  if (!productRows.length) dataGaps.push("Product comparisons: include a product or item column.");
  if (!revenueByCategory.length) dataGaps.push("Category comparison: include a category column and revenue values.");
  if (!salesByRegion.length) dataGaps.push("Regional analysis: include a region, state, or city column and revenue values.");
  if (!paymentMethods.length) dataGaps.push("Payment analysis: include a payment method column.");
  if (!customerAnalysis.available) dataGaps.push("Customer analysis: include a customer ID, email, or customer name.");

  return {
    source,
    filename,
    currencyNote: "Amounts use the numeric values supplied by the dataset; no currency is inferred.",
    kpis: {
      totalRevenue,
      totalOrders,
      totalCustomers: (Array.isArray(suppliedCustomers) && suppliedCustomers.length) || customerMap.size || null,
      averageOrderValue,
      totalProducts,
      salesGrowthPercentage,
      bestSellingProduct: bestProduct?.name || null,
      highestRevenueCategory: bestCategory?.name || null
    },
    monthlySales,
    revenueByCategory,
    salesByRegion,
    paymentMethods,
    products: {
      rankingBasis: quantityRecords ? "unitsSold" : "revenue",
      topFive: rankedProducts.slice(0, 5),
      bottomFive: [...rankedProducts].reverse().slice(0, 5)
    },
    customerAnalysis,
    rfm,
    findings,
    recommendations,
    dataGaps
  };
}
