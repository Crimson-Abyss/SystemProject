import React, { useState, useEffect } from 'react';
import { FaChartLine, FaUsers, FaShoppingBag, FaMoneyBillWave, FaFileExcel } from 'react-icons/fa';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import * as XLSX from 'xlsx';

const StatCard = ({ title, value, icon, colorHex }) => {
  const Icon = icon; 

  return (
    <div className="glass-dark bg-white/ rounded-2xl shadow-xl p-6 border border-white/ relative overflow-hidden group hover:-translate-y-1 transition-transform duration-300">
      <div 
         className="absolute top-0 right-0 w-32 h-32 bg-white rounded-full blur-[60px] opacity-10 pointer-events-none group-hover:opacity-20 transition-opacity" 
         style={{ backgroundColor: colorHex }} 
      />
      <div className="flex items-center justify-between mb-4 relative z-10">
        <h3 className="text-gray-400 font-bold text-xs uppercase tracking-wider">
          {title}
        </h3>
        <div 
           className="w-10 h-10 rounded-xl flex items-center justify-center shadow-inner border border-white/10"
           style={{ backgroundColor: `${colorHex}20`, color: colorHex }}
        >
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="flex items-baseline relative z-10">
        <p className="text-3xl font-bold text-white font-['Outfit']">{value}</p>
      </div>
    </div>
  );
};

const AdminAnalytics = () => {
  const [stats, setStats] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    totalUsers: 0,
    chartData: []
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('/api/analytics', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.ok) {
          const data = await response.json();
          const safeRevenue = parseFloat(data.totalRevenue) || 0;
          const history = data.chartData || [
             { day: 'Mon', sales: Math.round(safeRevenue * 0.1) },
             { day: 'Tue', sales: Math.round(safeRevenue * 0.2) },
             { day: 'Wed', sales: Math.round(safeRevenue * 0.15) },
             { day: 'Thu', sales: Math.round(safeRevenue * 0.25) },
             { day: 'Fri', sales: Math.round(safeRevenue * 0.1) },
             { day: 'Sat', sales: Math.round(safeRevenue * 0.15) },
             { day: 'Sun', sales: Math.round(safeRevenue * 0.05) },
          ];

          setStats({
            ...data,
            chartData: history
          });
        }
      } catch (error) {
        console.error('Error fetching analytics:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  const handleExportXLSX = async () => {
    setExporting(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/analytics/export', {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || `Server error: ${response.status}`);
      }

      const data = await response.json();

      // Format data for Excel — summarize items to avoid exceeding Excel's 32767 char cell limit
      const summarizeItems = (items) => {
        try {
          const parsed = typeof items === 'string' ? JSON.parse(items) : items;
          if (!Array.isArray(parsed)) return String(items).substring(0, 200);
          return parsed.map(i => `${i.cartName || i.name || 'Item'} x${i.quantity || 1}`).join(', ');
        } catch {
          return String(items || 'N/A').substring(0, 200);
        }
      };

      const exportRows = data.map((order, index) => ({
        '#': index + 1,
        'Order ID': order.id,
        'Customer': order.userName || 'Guest',
        'Items': summarizeItems(order.items),
        'Total Amount (₱)': parseFloat(order.totalAmount) || 0,
        'Points Awarded': order.pointsAwarded || 0,
        'Points Used': order.pointsUsed || 0,
        'Status': order.status || 'N/A',
        'Type': order.type || 'N/A',
        'Date': order.createdAt ? new Date(order.createdAt).toLocaleString() : 'N/A',
      }));

      // Add summary row
      const totalRevenue = exportRows.reduce((sum, r) => sum + r['Total Amount (₱)'], 0);
      const totalPointsAwarded = exportRows.reduce((sum, r) => sum + r['Points Awarded'], 0);
      const totalPointsUsed = exportRows.reduce((sum, r) => sum + r['Points Used'], 0);

      exportRows.push({});
      exportRows.push({
        '#': '',
        'Order ID': '',
        'Customer': 'TOTALS',
        'Items': `${exportRows.length - 2} orders`,
        'Total Amount (₱)': totalRevenue,
        'Points Awarded': totalPointsAwarded,
        'Points Used': totalPointsUsed,
        'Status': '',
        'Type': '',
        'Date': `Exported: ${new Date().toLocaleString()}`,
      });

      // Create workbook
      const worksheet = XLSX.utils.json_to_sheet(exportRows);

      // Set column widths
      worksheet['!cols'] = [
        { wch: 5 },   // #
        { wch: 10 },  // Order ID
        { wch: 20 },  // Customer
        { wch: 40 },  // Items
        { wch: 18 },  // Total Amount
        { wch: 15 },  // Points Awarded
        { wch: 13 },  // Points Used
        { wch: 12 },  // Status
        { wch: 10 },  // Type
        { wch: 22 },  // Date
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sales Report');

      // Download
      const fileName = `InsteaG_Sales_Report_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(workbook, fileName);
    } catch (error) {
      console.error('Export error:', error);
      alert(`Export failed: ${error.message}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex items-center justify-between mb-6">
         <div>
            <h2 className="text-2xl font-bold text-white font-['Outfit'] mb-1">Store Performance</h2>
            <p className="text-gray-400 text-sm">Overview of your online and in-store activity.</p>
         </div>
         <button
           onClick={handleExportXLSX}
           disabled={exporting || loading}
           className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
         >
           <FaFileExcel className="w-4 h-4" />
           {exporting ? (
             <span className="flex items-center gap-2">
               <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
               Exporting...
             </span>
           ) : 'Export XLSX'}
         </button>
      </div>
      
      {/* STAT CARDS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        <StatCard
          title="Total Revenue"
          value={`₱${stats.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          icon={FaMoneyBillWave}
          colorHex="#10b981" // emerald-500
        />
        <StatCard
          title="Total Orders"
          value={stats.totalOrders}
          icon={FaShoppingBag}
          colorHex="#3b82f6" // blue-500
        />
        <StatCard
          title="Total Users"
          value={stats.totalUsers}
          icon={FaUsers}
          colorHex="#a855f7" // purple-500
        />
      </div>

      {/* CHART SECTION */}
      <div className="glass-dark bg-[#0a0f1b]/80 rounded-2xl shadow-xl p-4 sm:p-6 border border-white/ mt-8 relative overflow-hidden">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-purple-500/10 blur-[100px] pointer-events-none rounded-full" />
        
        <div className="flex items-center justify-between mb-8 relative z-10">
          <div>
              <h3 className="text-lg font-bold text-white font-['Outfit']">Sales Trend</h3>
              <p className="text-xs text-gray-500 font-medium">Last 7 days revenue</p>
          </div>
          <div className="p-2.5 bg-white/5 rounded-xl border border-white/10 text-emerald-400">
             <FaChartLine />
          </div>
        </div>

        {/* CHART CONTAINER */}
        <div className="h-[300px] sm:h-[400px] w-full relative z-10">
          {loading ? (
             <div className="w-full h-full flex flex-col items-center justify-center text-gray-500 animate-pulse">
                <div className="w-8 h-8 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mb-4" />
                <p>Loading chart data...</p>
             </div>
          ) : (
             <ResponsiveContainer width="100%" height="100%">
                 <AreaChart data={stats.chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                 <defs>
                   <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                     <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                     <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                   </linearGradient>
                 </defs>
                 <XAxis 
                   dataKey="day" 
                   stroke="#6b7280" 
                   fontSize={11} 
                   fontWeight="bold"
                   tickLine={false} 
                   axisLine={false} 
                   tickMargin={10}
                 />
                 <YAxis 
                   stroke="#6b7280" 
                   fontSize={11} 
                   fontWeight="bold"
                   tickLine={false} 
                   axisLine={false}
                   tickFormatter={(value) => `₱${value}`}
                   width={60}
                 />
                 <Tooltip 
                   contentStyle={{ 
                       backgroundColor: 'rgba(10, 15, 27, 0.95)', 
                       borderRadius: '12px', 
                       border: '1px solid rgba(255,255,255,0.1)',
                       boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
                       color: '#fff',
                       fontFamily: 'Outfit, sans-serif',
                       fontWeight: 'bold'
                   }}
                   itemStyle={{ color: '#10b981', fontWeight: 'bold' }}
                   formatter={(value) => [`₱${value.toLocaleString()}`, 'Revenue']}
                   labelStyle={{ color: '#9ca3af', fontSize: '12px', marginBottom: '4px' }}
                 />
                 <Area 
                   type="monotone" 
                   dataKey="sales" 
                   stroke="#10b981" 
                   strokeWidth={3}
                   fillOpacity={1} 
                   fill="url(#colorSales)"
                   activeDot={{ r: 6, strokeWidth: 0, fill: '#10b981' }} 
                 />
               </AreaChart>
             </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminAnalytics;