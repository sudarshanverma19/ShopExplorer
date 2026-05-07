import React, { useEffect, useState } from 'react';
import {
  BarChart3, TrendingUp, AlertTriangle, Package, ShoppingCart, ArrowLeft,
  Activity, PieChart, RefreshCw, ChevronDown, ChevronUp
} from 'lucide-react';
import {
  getInventorySummary, getAlerts, getTransactionTrends, getTopItems,
  InventorySummary, AlertsResponse, DailyTrend, TopItem
} from '../services/analyticsService';

interface AnalyticsDashboardProps {
  onBack: () => void;
}

const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ onBack }) => {
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [alerts, setAlerts] = useState<AlertsResponse | null>(null);
  const [trends, setTrends] = useState<DailyTrend[]>([]);
  const [topItems, setTopItems] = useState<TopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'alerts' | 'trends' | 'topItems'>('overview');
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryData, alertsData, trendsData, topItemsData] = await Promise.all([
        getInventorySummary(),
        getAlerts(),
        getTransactionTrends(30),
        getTopItems(10, 30)
      ]);
      setSummary(summaryData);
      setAlerts(alertsData);
      setTrends(trendsData);
      setTopItems(topItemsData);
    } catch (err: any) {
      setError(err.message || 'Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="animate-spin mx-auto mb-4 text-blue-500" size={40} />
          <p className="text-gray-600 text-lg">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertTriangle className="mx-auto mb-4 text-red-500" size={48} />
          <h2 className="text-xl font-bold text-gray-800 mb-2">Failed to load analytics</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <button onClick={loadData} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const maxTrendQty = Math.max(...trends.map(t => t.totalQuantity), 1);
  const maxTrendAmt = Math.max(...trends.map(t => t.totalAmount), 1);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={onBack} className="p-2 hover:bg-gray-100 rounded-lg transition">
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <BarChart3 className="text-blue-600" size={28} />
                Inventory Analytics
              </h1>
              <p className="text-sm text-gray-500">Real-time inventory insights and monitoring</p>
            </div>
          </div>
          <button onClick={loadData} className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium transition">
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Tab Navigation */}
        <div className="flex gap-1 bg-white rounded-xl p-1 shadow-sm mb-6">
          {[
            { key: 'overview', label: 'Overview', icon: PieChart },
            { key: 'alerts', label: `Alerts ${alerts ? `(${alerts.totalAlerts})` : ''}`, icon: AlertTriangle },
            { key: 'trends', label: 'Trends', icon: TrendingUp },
            { key: 'topItems', label: 'Top Items', icon: ShoppingCart }
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition ${
                activeTab === tab.key
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <tab.icon size={16} /> {tab.label}
            </button>
          ))}
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && summary && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: 'Total Shops', value: summary.overview.totalShops, icon: Package, color: 'blue' },
                { label: 'Total Items', value: summary.overview.totalUniqueItems, icon: ShoppingCart, color: 'green' },
                { label: 'Total Stock', value: summary.overview.totalQuantity.toLocaleString(), icon: BarChart3, color: 'purple' },
                { label: 'Out of Stock', value: summary.overview.outOfStockItems, icon: AlertTriangle, color: 'red' },
                { label: 'Health Score', value: `${summary.overview.overallHealthScore}%`, icon: Activity, color: 'emerald' }
              ].map((kpi, i) => (
                <div key={i} className="bg-white rounded-xl p-5 shadow-sm border">
                  <div className={`inline-flex p-2 rounded-lg bg-${kpi.color}-50 mb-3`}>
                    <kpi.icon size={20} className={`text-${kpi.color}-600`} />
                  </div>
                  <p className="text-2xl font-bold text-gray-900">{kpi.value}</p>
                  <p className="text-sm text-gray-500">{kpi.label}</p>
                </div>
              ))}
            </div>

            {/* Category Breakdown */}
            <div className="bg-white rounded-xl shadow-sm border p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Category Breakdown</h3>
              <div className="space-y-3">
                {Object.entries(summary.categoryBreakdown).map(([category, data]) => {
                  const maxQty = Math.max(...Object.values(summary.categoryBreakdown).map(d => d.totalQuantity));
                  const widthPercent = (data.totalQuantity / maxQty) * 100;
                  return (
                    <div key={category}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium text-gray-700">{category}</span>
                        <span className="text-gray-500">{data.shops} shops · {data.items} items · {data.totalQuantity} units</span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-3">
                        <div
                          className="bg-gradient-to-r from-blue-500 to-purple-500 h-3 rounded-full transition-all"
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Shop Health Table */}
            <div className="bg-white rounded-xl shadow-sm border p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Shop Inventory Health</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="pb-3 font-medium">Shop</th>
                      <th className="pb-3 font-medium">Category</th>
                      <th className="pb-3 font-medium text-center">Items</th>
                      <th className="pb-3 font-medium text-center">Stock</th>
                      <th className="pb-3 font-medium text-center">Out of Stock</th>
                      <th className="pb-3 font-medium text-center">Health</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.shopSummaries.map((shop, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-3 font-medium text-gray-900">{shop.shopName}</td>
                        <td className="py-3 text-gray-600">{shop.category}</td>
                        <td className="py-3 text-center">{shop.itemCount}</td>
                        <td className="py-3 text-center">{shop.totalQuantity}</td>
                        <td className="py-3 text-center">
                          <span className={shop.outOfStockCount > 0 ? 'text-red-600 font-semibold' : 'text-green-600'}>
                            {shop.outOfStockCount}
                          </span>
                        </td>
                        <td className="py-3 text-center">
                          <span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                            shop.healthScore >= 80 ? 'bg-green-100 text-green-700' :
                            shop.healthScore >= 50 ? 'bg-yellow-100 text-yellow-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {shop.healthScore}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ALERTS TAB */}
        {activeTab === 'alerts' && alerts && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white rounded-xl p-5 shadow-sm border">
                <p className="text-3xl font-bold text-gray-900">{alerts.totalAlerts}</p>
                <p className="text-sm text-gray-500">Total Alerts</p>
              </div>
              <div className="bg-red-50 rounded-xl p-5 shadow-sm border border-red-100">
                <p className="text-3xl font-bold text-red-600">{alerts.critical}</p>
                <p className="text-sm text-red-500">Critical (Out of Stock)</p>
              </div>
              <div className="bg-yellow-50 rounded-xl p-5 shadow-sm border border-yellow-100">
                <p className="text-3xl font-bold text-yellow-600">{alerts.warnings}</p>
                <p className="text-sm text-yellow-500">Warnings (Low Stock)</p>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border">
              {(showAllAlerts ? alerts.alerts : alerts.alerts.slice(0, 10)).map((alert, i) => (
                <div key={i} className={`flex items-center justify-between px-5 py-4 ${i > 0 ? 'border-t' : ''}`}>
                  <div className="flex items-center gap-4">
                    <div className={`p-2 rounded-lg ${alert.severity === 'critical' ? 'bg-red-100' : 'bg-yellow-100'}`}>
                      <AlertTriangle size={18} className={alert.severity === 'critical' ? 'text-red-600' : 'text-yellow-600'} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{alert.itemName}</p>
                      <p className="text-sm text-gray-500">{alert.shopName}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
                      alert.severity === 'critical' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                    }`}>
                      {alert.message}
                    </span>
                  </div>
                </div>
              ))}
              {alerts.alerts.length > 10 && (
                <button
                  onClick={() => setShowAllAlerts(!showAllAlerts)}
                  className="w-full py-3 text-sm text-blue-600 hover:bg-gray-50 font-medium flex items-center justify-center gap-1 border-t"
                >
                  {showAllAlerts ? <><ChevronUp size={16}/> Show less</> : <><ChevronDown size={16}/> Show all {alerts.alerts.length} alerts</>}
                </button>
              )}
              {alerts.alerts.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                  <Package size={48} className="mx-auto mb-4 text-green-400" />
                  <p className="text-lg font-medium">All stock levels healthy!</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TRENDS TAB */}
        {activeTab === 'trends' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Daily Transaction Volume (Last 30 Days)</h3>
              {trends.length === 0 ? (
                <p className="text-center text-gray-500 py-12">No transaction data yet. Run the seed script to generate demo data.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-end gap-1 h-48">
                    {trends.slice(-30).map((day, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                        <div className="absolute bottom-full mb-2 hidden group-hover:block bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap z-20">
                          {day.date}: {day.totalQuantity} units · ₹{day.totalAmount.toLocaleString()}
                        </div>
                        <div
                          className="w-full bg-gradient-to-t from-blue-600 to-blue-400 rounded-t hover:from-blue-700 hover:to-blue-500 transition-all min-h-[2px]"
                          style={{ height: `${(day.totalQuantity / maxTrendQty) * 100}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between text-xs text-gray-400 px-1">
                    <span>{trends.length > 0 ? trends[Math.max(0, trends.length - 30)].date : ''}</span>
                    <span>{trends.length > 0 ? trends[trends.length - 1].date : ''}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Revenue Chart */}
            <div className="bg-white rounded-xl shadow-sm border p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Daily Revenue (Last 30 Days)</h3>
              {trends.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-end gap-1 h-48">
                    {trends.slice(-30).map((day, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                        <div className="absolute bottom-full mb-2 hidden group-hover:block bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap z-20">
                          {day.date}: ₹{day.totalAmount.toLocaleString()}
                        </div>
                        <div
                          className="w-full bg-gradient-to-t from-emerald-600 to-emerald-400 rounded-t hover:from-emerald-700 hover:to-emerald-500 transition-all min-h-[2px]"
                          style={{ height: `${(day.totalAmount / maxTrendAmt) * 100}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between text-xs text-gray-400 px-1">
                    <span>{trends[Math.max(0, trends.length - 30)].date}</span>
                    <span>{trends[trends.length - 1].date}</span>
                  </div>
                </div>
              ) : (
                <p className="text-center text-gray-500 py-12">No data yet</p>
              )}
            </div>
          </div>
        )}

        {/* TOP ITEMS TAB */}
        {activeTab === 'topItems' && (
          <div className="bg-white rounded-xl shadow-sm border">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold text-gray-900">Top Selling Items (Last 30 Days)</h3>
            </div>
            {topItems.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <ShoppingCart size={48} className="mx-auto mb-4 text-gray-300" />
                <p>No sales data yet</p>
              </div>
            ) : (
              <div>
                {topItems.map((item, i) => {
                  const maxSold = topItems[0].totalSold;
                  return (
                    <div key={i} className={`px-6 py-4 ${i > 0 ? 'border-t' : ''}`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3">
                          <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                            i < 3 ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-500'
                          }`}>
                            {i + 1}
                          </span>
                          <div>
                            <p className="font-medium text-gray-900">{item.itemName}</p>
                            <p className="text-sm text-gray-500">{item.shopName}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-gray-900">{item.totalSold} sold</p>
                          <p className="text-sm text-gray-500">₹{item.totalRevenue.toLocaleString()}</p>
                        </div>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-blue-500 to-purple-500 h-2 rounded-full transition-all"
                          style={{ width: `${(item.totalSold / maxSold) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AnalyticsDashboard;
