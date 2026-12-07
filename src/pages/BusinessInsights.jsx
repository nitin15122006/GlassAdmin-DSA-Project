import { useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Boxes, CreditCard, MapPin, Package, RefreshCw, ShoppingBag, Sparkles, Target, TrendingUp, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import ChartPanel from "../components/ChartPanel";

const chartColors = ["#9b5cff", "#38d9d6", "#f4b860", "#f276a5", "#7187ff", "#4bc58a"];
const amount = value => value === null || value === undefined ? "Insufficient data" : Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const quantity = value => value === null || value === undefined ? "Insufficient data" : Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });

function EmptyChart({ children = "Insufficient data for this analysis." }) {
  return <div className="business-empty">{children}</div>;
}

function MetricCard({ icon: Icon, label, value, note, tone = "purple" }) {
  return <article className="business-metric">
    <div className={`business-metric-icon ${tone}`}><Icon size={19}/></div>
    <p>{label}</p>
    <strong>{value}</strong>
    {note && <small>{note}</small>}
  </article>;
}

function Finding({ children, index }) {
  const icons = [Sparkles, TrendingUp, Package, MapPin, Users, CreditCard];
  const Icon = icons[index % icons.length];
  return <article className="business-finding">
    <span className="business-finding-icon"><Icon size={17}/></span>
    <p>{children}</p>
  </article>;
}

function ProductList({ title, products, rankingBasis }) {
  const metricLabel = rankingBasis === "unitsSold" ? "Units sold" : "Revenue";
  return <section className="panel business-list-panel">
    <div className="panel-heading"><div><h3>{title}</h3><p>Ranked by {metricLabel.toLowerCase()}</p></div></div>
    {products.length ? <div className="business-product-list">{products.map((product, index) => (
      <div className="business-product-row" key={`${title}-${product.name}`}>
        <span className="business-rank">{index + 1}</span>
        <div className="business-product-name"><b>{product.name}</b><small>{product.category || "Category unavailable"}</small></div>
        <strong>{rankingBasis === "unitsSold" ? quantity(product.unitsSold) : amount(product.revenue)}</strong>
      </div>
    ))}</div> : <EmptyChart>Insufficient product data for this comparison.</EmptyChart>}
  </section>;
}

function BreakdownPanel({ title, subtitle, items, measureKey, measureLabel }) {
  const maximum = Math.max(0, ...items.map(item => Number(item[measureKey]) || 0));
  return <section className="panel business-analysis-card">
    <div className="panel-heading"><div><h3>{title}</h3><p>{subtitle}</p></div></div>
    {items.length ? <div className="business-breakdown-list">{items.slice(0, 6).map(item => {
      const value = Number(item[measureKey]) || 0;
      return <div className="business-breakdown-row" key={item.name}>
        <div><span>{item.name}</span><b>{measureLabel === "Revenue" ? amount(value) : quantity(value)}{measureLabel === "Orders" && ` ${measureLabel.toLowerCase()}`}</b></div>
        <div className="business-breakdown-track"><span style={{ width: `${maximum ? value / maximum * 100 : 0}%` }}/></div>
      </div>;
    })}</div> : <EmptyChart/>}
  </section>;
}

export default function BusinessInsights() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(await api("/business-insights"));
    } catch (requestError) {
      setError(requestError.message || "Unable to load business insights.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    window.addEventListener("glassadmin:refresh", load);
    return () => window.removeEventListener("glassadmin:refresh", load);
  }, []);

  const kpis = data?.kpis;
  const growth = kpis?.salesGrowthPercentage;
  const monthComparison = data?.monthlySales?.length > 1
    ? data.monthlySales.slice(-2)
    : [];
  const paymentTotal = (data?.paymentMethods || []).reduce((sum, item) => sum + item.orders, 0);

  return <div className="page-stack business-insights-page">
    <div className="page-title-row business-title">
      <div>
        <h1>Business Insights</h1>
        <p>AI-Powered Business Intelligence &amp; Decision Support</p>
      </div>
      <div className="business-title-actions">
        <span className="page-chip"><Activity size={15}/>{data?.source === "uploaded" ? `Live data · ${data.filename}` : data?.source === "database" ? "Connected database" : "Demo data"}</span>
        <button className="secondary-btn" onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button>
      </div>
    </div>

    {error && <div className="error-box business-error"><AlertTriangle size={17}/><span>{error}</span><button className="secondary-btn" onClick={load}>Try again</button></div>}
    {loading && <div className="panel business-loading"><span className="business-spinner"/><div><b>Calculating business insights</b><p>Analyzing the active dataset…</p></div></div>}

    {!loading && !error && data && <>
      <section className="business-section">
        <div className="business-section-heading">
          <div className="business-section-icon purple"><BarChart3 size={19}/></div>
          <div><span>01 · DESCRIPTIVE ANALYTICS</span><h2>What happened?</h2><p>Measured performance from the currently active dataset.</p></div>
        </div>
        <div className="business-metric-grid">
          <MetricCard icon={Activity} label="Total Revenue" value={amount(kpis.totalRevenue)} note={data.currencyNote} tone="purple"/>
          <MetricCard icon={ShoppingBag} label="Total Orders" value={quantity(kpis.totalOrders)} note="Distinct order IDs where available" tone="mint"/>
          <MetricCard icon={Users} label="Total Customers" value={quantity(kpis.totalCustomers)} note="Unique customer identifiers" tone="blue"/>
          <MetricCard icon={TrendingUp} label="Average Order Value" value={amount(kpis.averageOrderValue)} note="Revenue divided by recorded orders" tone="amber"/>
          <MetricCard icon={Boxes} label="Total Products" value={quantity(kpis.totalProducts)} note="Distinct products or catalog items" tone="pink"/>
          <MetricCard icon={growth !== null && growth < 0 ? ArrowDownRight : ArrowUpRight} label="Sales Growth" value={growth === null ? "Insufficient data" : `${growth > 0 ? "+" : ""}${growth.toFixed(1)}%`} note="Latest month with data vs previous month" tone={growth < 0 ? "amber" : "mint"}/>
          <MetricCard icon={Package} label="Best-Selling Product" value={kpis.bestSellingProduct || "Insufficient data"} note={data.products.rankingBasis === "unitsSold" ? "Ranked by units sold" : "Ranked by revenue"} tone="blue"/>
          <MetricCard icon={Target} label="Highest Revenue Category" value={kpis.highestRevenueCategory || "Insufficient data"} note="Based on recorded category revenue" tone="purple"/>
        </div>

        <div className="business-findings-grid">
          {(data.findings || []).slice(0, 3).map((finding, index) => <Finding key={finding} index={index}>{finding}</Finding>)}
          {!data.findings?.length && <EmptyChart>No descriptive findings can be calculated from the available columns.</EmptyChart>}
        </div>

        <div className="business-chart-grid">
          <ChartPanel title="Monthly sales trend" subtitle="Revenue grouped by transaction month">
            {data.monthlySales.length ? <ResponsiveContainer width="100%" height={260}><LineChart data={data.monthlySales} margin={{ left: 4, right: 12 }}>
              <CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="3 4"/>
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#a5abc3", fontSize: 10 }}/>
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8f96b1", fontSize: 10 }}/>
              <Tooltip contentStyle={{ background: "#191d32", border: "1px solid #383653", borderRadius: 12 }}/>
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#a56aff" strokeWidth={3} dot={{ r: 3 }}/>
            </LineChart></ResponsiveContainer> : <EmptyChart/>}
          </ChartPanel>
          <ChartPanel title="Revenue by category" subtitle="Categories with a recognized revenue value">
            {data.revenueByCategory.length ? <ResponsiveContainer width="100%" height={260}><BarChart data={data.revenueByCategory.slice(0, 8)} layout="vertical" margin={{ left: 7, right: 10 }}>
              <CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="3 4" horizontal={false}/>
              <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "#8f96b1", fontSize: 10 }}/>
              <YAxis type="category" dataKey="name" width={95} axisLine={false} tickLine={false} tick={{ fill: "#a5abc3", fontSize: 10 }}/>
              <Tooltip contentStyle={{ background: "#191d32", border: "1px solid #383653", borderRadius: 12 }}/>
              <Bar dataKey="sales" name="Revenue" fill="#9b5cff" radius={[0, 7, 7, 0]}/>
            </BarChart></ResponsiveContainer> : <EmptyChart/>}
          </ChartPanel>
          <ChartPanel title="Sales by region" subtitle="Revenue grouped by region, state, or city">
            {data.salesByRegion.length ? <ResponsiveContainer width="100%" height={260}><BarChart data={data.salesByRegion.slice(0, 8)} margin={{ left: 4, right: 12 }}>
              <CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="3 4"/>
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#a5abc3", fontSize: 10 }}/>
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8f96b1", fontSize: 10 }}/>
              <Tooltip contentStyle={{ background: "#191d32", border: "1px solid #383653", borderRadius: 12 }}/>
              <Bar dataKey="sales" name="Revenue" fill="#38d9d6" radius={[7, 7, 0, 0]}/>
            </BarChart></ResponsiveContainer> : <EmptyChart/>}
          </ChartPanel>
          <ChartPanel title="Payment method distribution" subtitle="Share of orders by recorded payment method">
            {data.paymentMethods.length ? <div className="business-payment-chart">
              <ResponsiveContainer width="100%" height={220}><PieChart>
                <Pie data={data.paymentMethods} dataKey="orders" nameKey="name" innerRadius={58} outerRadius={83} paddingAngle={4}>
                  {data.paymentMethods.map((item, index) => <Cell key={item.name} fill={chartColors[index % chartColors.length]}/>)}
                </Pie>
                <Tooltip contentStyle={{ background: "#191d32", border: "1px solid #383653", borderRadius: 12 }}/>
              </PieChart></ResponsiveContainer>
              <div className="business-payment-legend">{data.paymentMethods.map((item, index) => <span key={item.name}><i style={{ background: chartColors[index % chartColors.length] }}/>{item.name}<b>{item.orders} · {paymentTotal ? (item.orders / paymentTotal * 100).toFixed(1) : 0}%</b></span>)}</div>
            </div> : <EmptyChart/>}
          </ChartPanel>
        </div>
        {data.dataGaps.length > 0 && <div className="business-data-gaps"><b>Data coverage</b><ul>{data.dataGaps.map(gap => <li key={gap}>{gap}</li>)}</ul></div>}
      </section>

      <section className="business-section">
        <div className="business-section-heading">
          <div className="business-section-icon aqua"><Activity size={19}/></div>
          <div><span>02 · DIAGNOSTIC ANALYTICS</span><h2>Why did it happen?</h2><p>Observed changes and comparisons. These findings show patterns, not proof of cause.</p></div>
        </div>
        {monthComparison.length === 2 ? <div className="business-comparison">
          <div><span>Previous observed month · {monthComparison[0].month}</span><strong>{amount(monthComparison[0].revenue)}</strong></div>
          <div className="business-comparison-change">{growth === null ? "Insufficient data" : <>{growth < 0 ? <ArrowDownRight size={17}/> : <ArrowUpRight size={17}/>} {growth > 0 ? "+" : ""}{growth.toFixed(1)}%</>}</div>
          <div><span>Latest observed month · {monthComparison[1].month}</span><strong>{amount(monthComparison[1].revenue)}</strong></div>
        </div> : <div className="business-data-gaps">Insufficient data for month-over-month comparison. Include valid dates and revenue for at least two months.</div>}

        <div className="business-diagnostic-grid">
          <ProductList title="Top 5 products" products={data.products.topFive} rankingBasis={data.products.rankingBasis}/>
          <ProductList title="Bottom 5 products" products={data.products.bottomFive} rankingBasis={data.products.rankingBasis}/>
          <BreakdownPanel title="Category comparison" subtitle="Recorded revenue by category" items={data.revenueByCategory} measureKey="sales" measureLabel="Revenue"/>
          <BreakdownPanel title="Regional performance" subtitle="Recorded revenue by region" items={data.salesByRegion} measureKey="sales" measureLabel="Revenue"/>
          <BreakdownPanel title="Payment method comparison" subtitle="Order count by recorded payment method" items={data.paymentMethods} measureKey="orders" measureLabel="Orders"/>
          <section className="panel business-analysis-card">
            <div className="panel-heading"><div><h3>New vs repeat customers</h3><p>Based on distinct recorded orders per customer</p></div></div>
            {data.customerAnalysis.available ? <>
              <div className="business-customer-stats"><div><small>New / one order</small><b>{quantity(data.customerAnalysis.newCustomers)}</b></div><div><small>Repeat / multiple orders</small><b>{quantity(data.customerAnalysis.repeatCustomers)}</b></div></div>
              <div className="business-rate-track"><span style={{ width: `${data.customerAnalysis.repeatRate || 0}%` }}/></div>
              <p className="business-rate-caption">{data.customerAnalysis.repeatRate.toFixed(1)}% repeat-customer rate</p>
            </> : <EmptyChart>{data.customerAnalysis.message}</EmptyChart>}
          </section>
          <section className="panel business-analysis-card">
            <div className="panel-heading"><div><h3>RFM customer segmentation</h3><p>Recency, frequency, and monetary value</p></div></div>
            {data.rfm.available ? <>
              <p className="business-rfm-basis">{data.rfm.basis}</p>
              <div className="business-rfm-list">{data.rfm.segments.filter(segment => segment.value).map((segment, index) => <span key={segment.name}><i style={{ background: chartColors[index % chartColors.length] }}/>{segment.name}<b>{segment.value}</b></span>)}</div>
            </> : <EmptyChart>{data.rfm.message}</EmptyChart>}
          </section>
        </div>
        <div className="business-findings-grid">
          {(data.findings || []).map((finding, index) => <Finding key={`diagnostic-${finding}`} index={index}>{finding}</Finding>)}
          {!data.findings?.length && <EmptyChart>Insufficient data to generate diagnostic findings.</EmptyChart>}
        </div>
      </section>

      <section className="business-section">
        <div className="business-section-heading">
          <div className="business-section-icon amber"><Target size={19}/></div>
          <div><span>03 · PRESCRIPTIVE ANALYTICS</span><h2>What should we do next?</h2><p>Recommendations are only shown when a measured condition supports them.</p></div>
        </div>
        {data.recommendations.length ? <div className="business-recommendations">
          {data.recommendations.map((recommendation, index) => <article className="panel business-recommendation" key={`${recommendation.title}-${index}`}>
            <div className="business-recommendation-top"><span className="business-recommendation-icon"><Sparkles size={18}/></span><span className={`business-priority priority-${recommendation.priority.toLowerCase()}`}>{recommendation.priority} priority</span></div>
            <h3>{recommendation.title}</h3>
            <p>{recommendation.explanation}</p>
            <div className="business-evidence"><b>Supporting data</b><span>{recommendation.evidence}</span></div>
            <div className="business-action"><b>Suggested action</b><span>{recommendation.action}</span></div>
          </article>)}
        </div> : <div className="panel business-no-recommendations"><Sparkles size={19}/><p>No recommendation conditions were triggered by the available data.</p></div>}
      </section>
      <p className="business-footnote">All findings are calculated from the active dataset. Values retain the dataset’s numeric units; currency is not inferred.</p>
    </>}
  </div>;
}
