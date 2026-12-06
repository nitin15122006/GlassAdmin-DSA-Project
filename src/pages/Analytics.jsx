import { useEffect,useState } from "react";
import { Area,AreaChart,Bar,BarChart,CartesianGrid,Cell,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";
import { api } from "../api";
import ChartPanel from "../components/ChartPanel";
const colors=["#9b5cff","#38d9d6","#f4b860","#f276a5","#7187ff"];
const segmentNames=["Champions","Loyal Customers","At Risk","New Customers"];
function normalizeSegments(segments=[]){
 const counts=Object.fromEntries(segmentNames.map(name=>[name,0]));
 segments.forEach(segment=>{
   const name=String(segment.name||"").trim().toLowerCase();
   let target;
   if(/champion|vip|high value/.test(name)) target="Champions";
   else if(/loyal|returning|frequent|regular/.test(name)) target="Loyal Customers";
   else if(/at risk|dormant|inactive|churn|risk/.test(name)) target="At Risk";
   else if(/new|first time|one time/.test(name)) target="New Customers";
   if(target) counts[target]+=Number(segment.value)||0;
 });
 return segmentNames.map(name=>({name,value:counts[name]}));
}
function segmentsFromCustomers(customers=[]){
 const counts=Object.fromEntries(segmentNames.map(name=>[name,0]));
 customers.forEach(customer=>{
   const segment=String(customer.segment||"").trim().toLowerCase();
   const orders=Number(customer.orders_count??customer.orders)||0;
   const lifetimeValue=Number(customer.lifetime_value)||0;
   let target;
   if(/champion|vip|high value/.test(segment)||orders>=10||lifetimeValue>=5000) target="Champions";
   else if(/at risk|dormant|inactive|churn|risk|occasional/.test(segment)||orders>=2&&orders<5) target="At Risk";
   else if(/loyal|returning|frequent|regular/.test(segment)||orders>=5) target="Loyal Customers";
   else target="New Customers";
   counts[target]++;
 });
 return segmentNames.map(name=>({name,value:counts[name]}));
}
export default function Analytics(){
 const [data,setData]=useState(null);const [customers,setCustomers]=useState([]);
 useEffect(()=>{
   const refresh=()=>{
     api("/analytics").then(setData).catch(error=>console.error("Unable to load analytics",error));
     api("/customers").then(setCustomers).catch(error=>console.error("Unable to load customer segments",error));
   };
   refresh();window.addEventListener("glassadmin:refresh",refresh);
   return()=>window.removeEventListener("glassadmin:refresh",refresh);
 },[]);
 const normalizedSegments=normalizeSegments(data?.segments);
 const segments=normalizedSegments.some(segment=>segment.value>0)?normalizedSegments:segmentsFromCustomers(customers);
 return <div className="page-stack"><div className="page-title-row"><div><h1>Analytics</h1><p>Explore sales performance and customer behaviour across your store.</p></div><div className="page-chip">{data?.source === "uploaded" ? `Live CSV · ${data.filename}` : "Demo data · upload a CSV to personalize"}</div></div>
 <div className="analytics-grid"><ChartPanel title="Monthly revenue" subtitle="Year-to-date sales trend"><ResponsiveContainer width="100%" height={300}><AreaChart data={data?.monthlySales||[]}><defs><linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9b5cff" stopOpacity=".4"/><stop offset="1" stopColor="#9b5cff" stopOpacity="0"/></linearGradient></defs><CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="3 4"/><XAxis dataKey="month" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false}/><Tooltip contentStyle={{background:"#191d32",border:"1px solid #383653",borderRadius:12}}/><Area dataKey="revenue" stroke="#a56aff" strokeWidth={3} fill="url(#analyticsFill)"/></AreaChart></ResponsiveContainer></ChartPanel>
 <ChartPanel title="Customer segments" subtitle="Share of customers"><ResponsiveContainer width="100%" height={300}><PieChart><Pie data={segments} dataKey="value" nameKey="name" innerRadius={72} outerRadius={105} paddingAngle={5}>{segments.map((e,i)=><Cell key={e.name} fill={colors[i]}/>)}</Pie><Tooltip contentStyle={{background:"#191d32",border:"1px solid #383653",borderRadius:12}}/></PieChart></ResponsiveContainer><div className="legend-list">{segments.map((s,i)=><span key={s.name}><i style={{background:colors[i]}}/>{s.name}<b>{data?.source === "uploaded" ? Number(s.value).toLocaleString() : `${s.value}%`}</b></span>)}</div></ChartPanel>
 <ChartPanel title="Category performance" subtitle="Revenue by product category"><ResponsiveContainer width="100%" height={300}><BarChart data={data?.categories||[]}><CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="3 4"/><XAxis dataKey="name" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false}/><Tooltip contentStyle={{background:"#191d32",border:"1px solid #383653",borderRadius:12}}/><Bar dataKey="sales" fill="#9b5cff" radius={[7,7,0,0]}/></BarChart></ResponsiveContainer></ChartPanel>
 <ChartPanel title="Regional sales" subtitle="Sales distribution by region"><ResponsiveContainer width="100%" height={300}><BarChart data={data?.regions||[]} layout="vertical"><CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="3 4" horizontal={false}/><XAxis type="number" axisLine={false} tickLine={false}/><YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={60}/><Tooltip contentStyle={{background:"#191d32",border:"1px solid #383653",borderRadius:12}}/><Bar dataKey="sales" fill="#38d9d6" radius={[0,7,7,0]}/></BarChart></ResponsiveContainer></ChartPanel></div>
 </div>;
}
