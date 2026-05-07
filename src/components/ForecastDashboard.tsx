import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft, Brain, TrendingUp, AlertTriangle, RefreshCw,
  ChevronRight, Shield, Zap, BarChart3, Upload, Download,
  FileSpreadsheet, X, CheckCircle2, Info
} from 'lucide-react';
import {
  uploadExcelForForecast, checkForecastHealth, downloadForecastTemplate,
  UploadForecastResponse, ForecastItem
} from '../services/analyticsService';

interface ForecastDashboardProps {
  shops: { id: string; name: string; items: { name: string; quantity: number }[]; category?: string }[];
  onBack: () => void;
}

const riskColors = {
  critical: { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-200' },
  high: { bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-200' },
  medium: { bg: 'bg-yellow-100', text: 'text-yellow-700', border: 'border-yellow-200' },
  low: { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-200' },
};

const ForecastDashboard: React.FC<ForecastDashboardProps> = ({ shops, onBack }) => {
  const [forecast, setForecast] = useState<UploadForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [mlServiceUp, setMlServiceUp] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  // File upload state
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [forecastDays, setForecastDays] = useState(14);

  // Optional: link to a shop for current stock mapping
  const [selectedShopId, setSelectedShopId] = useState<string>('');

  useEffect(() => {
    checkForecastHealth()
      .then(() => setMlServiceUp(true))
      .catch(() => setMlServiceUp(false));
  }, []);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.name.match(/\.(xlsx|xls|csv)$/i)) {
        setSelectedFile(file);
        setError(null);
      } else {
        setError('Please upload an Excel (.xlsx) or CSV file');
      }
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setError(null);
    }
  };

  const runForecast = async () => {
    if (!selectedFile) return;

    setLoading(true);
    setError(null);
    setForecast(null);

    try {
      // Build current stock map from selected shop
      let currentStock: Record<string, number> | undefined;
      if (selectedShopId) {
        const shop = shops.find(s => s.id === selectedShopId);
        if (shop) {
          currentStock = {};
          shop.items.forEach(item => {
            currentStock![item.name] = item.quantity;
          });
        }
      }

      const result = await uploadExcelForForecast(selectedFile, forecastDays, currentStock);
      setForecast(result);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Forecast failed');
    } finally {
      setLoading(false);
    }
  };

  const resetUpload = () => {
    setSelectedFile(null);
    setForecast(null);
    setError(null);
  };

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
                <Brain className="text-purple-600" size={28} />
                ML Inventory Forecasting
              </h1>
              <p className="text-sm text-gray-500">Upload transaction data (Excel/CSV) → AI-powered demand prediction</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${
              mlServiceUp === true ? 'bg-green-100 text-green-700' :
              mlServiceUp === false ? 'bg-red-100 text-red-700' :
              'bg-gray-100 text-gray-600'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                mlServiceUp === true ? 'bg-green-500' : mlServiceUp === false ? 'bg-red-500' : 'bg-gray-400'
              }`} />
              ML Service: {mlServiceUp === true ? 'Online' : mlServiceUp === false ? 'Offline' : 'Checking...'}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6">
        {mlServiceUp === false && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="text-red-500 mt-0.5" size={20} />
            <div>
              <p className="font-medium text-red-800">ML Service is offline</p>
              <p className="text-sm text-red-600 mt-1">
                Start the Python ML service: <code className="bg-red-100 px-2 py-0.5 rounded text-xs">cd ml-service &amp;&amp; pip install -r requirements.txt &amp;&amp; python app.py</code>
              </p>
            </div>
          </div>
        )}

        {/* Upload Section — shown when no forecast results */}
        {!forecast && !loading && (
          <div className="space-y-6">
            {/* Model Info Banner */}
            <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl p-5 flex items-start gap-4">
              <Info className="text-purple-500 mt-0.5 shrink-0" size={22} />
              <div>
                <p className="font-semibold text-purple-900">How it works</p>
                <p className="text-sm text-purple-700 mt-1">
                  Upload your sales transaction data as an Excel or CSV file. The ML model uses a 
                  <strong> Random Forest (60%) + Linear Regression (40%) </strong> 
                  ensemble to predict future demand for each item individually. For best results, include at least 30 days of data.
                </p>
              </div>
            </div>

            {/* Download Template */}
            <div className="flex items-center gap-4">
              <a
                href={downloadForecastTemplate()}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300 hover:border-purple-400 hover:bg-purple-50 rounded-lg text-sm font-medium text-gray-700 hover:text-purple-700 transition shadow-sm"
              >
                <Download size={16} />
                Download Excel Template
              </a>
              <span className="text-sm text-gray-500">
                Use this template to format your transaction data correctly
              </span>
            </div>

            {/* Drag & Drop Upload Zone */}
            <div
              className={`relative border-2 border-dashed rounded-2xl p-10 text-center transition-all ${
                dragActive
                  ? 'border-purple-500 bg-purple-50'
                  : selectedFile
                  ? 'border-green-400 bg-green-50'
                  : 'border-gray-300 bg-white hover:border-purple-300 hover:bg-purple-50/30'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              {selectedFile ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-center gap-3">
                    <FileSpreadsheet className="text-green-600" size={32} />
                    <div className="text-left">
                      <p className="font-semibold text-gray-900">{selectedFile.name}</p>
                      <p className="text-sm text-gray-500">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                    </div>
                    <button onClick={resetUpload} className="p-1.5 hover:bg-gray-200 rounded-full ml-4">
                      <X size={18} className="text-gray-500" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <Upload className="mx-auto text-gray-400" size={48} />
                  <div>
                    <p className="text-lg font-medium text-gray-700">Drag and drop your Excel/CSV file here</p>
                    <p className="text-sm text-gray-500 mt-1">or click to browse</p>
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileSelect}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Configuration */}
            {selectedFile && (
              <div className="bg-white rounded-xl border p-6 space-y-5">
                <h3 className="font-semibold text-gray-900">Forecast Settings</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Forecast Days */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Forecast Period (days)</label>
                    <select
                      value={forecastDays}
                      onChange={e => setForecastDays(Number(e.target.value))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    >
                      <option value={7}>7 days</option>
                      <option value={14}>14 days</option>
                      <option value={21}>21 days</option>
                      <option value={30}>30 days</option>
                    </select>
                  </div>

                  {/* Link to shop for current stock */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Link to Shop (optional — for stockout risk)
                    </label>
                    <select
                      value={selectedShopId}
                      onChange={e => setSelectedShopId(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    >
                      <option value="">No shop linked</option>
                      {shops.map(shop => (
                        <option key={shop.id} value={shop.id}>
                          {shop.name} ({shop.items.length} items)
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-gray-500 mt-1">
                      Link a shop to calculate stock-out risk based on current inventory
                    </p>
                  </div>
                </div>

                {/* Run Button */}
                <button
                  onClick={runForecast}
                  disabled={mlServiceUp === false}
                  className="w-full flex items-center justify-center gap-3 px-6 py-3.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white rounded-xl font-semibold text-base transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Brain size={20} />
                  Run ML Forecast
                </button>
              </div>
            )}

            {/* Error Display */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                <AlertTriangle className="text-red-500 mt-0.5" size={20} />
                <div>
                  <p className="font-medium text-red-800">Error</p>
                  <p className="text-sm text-red-600 mt-1">{error}</p>
                </div>
              </div>
            )}

            {/* Required Format Info */}
            <div className="bg-white rounded-xl border p-6">
              <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <FileSpreadsheet size={18} className="text-purple-600" />
                Required Excel Format
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="border border-gray-200 px-4 py-2 text-left font-medium">Date</th>
                      <th className="border border-gray-200 px-4 py-2 text-left font-medium">Item Name</th>
                      <th className="border border-gray-200 px-4 py-2 text-left font-medium">Quantity Sold</th>
                      <th className="border border-gray-200 px-4 py-2 text-left font-medium text-gray-400">Unit Price (optional)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">2026-01-15</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">Rice 5kg</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">12</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-400">350</td>
                    </tr>
                    <tr>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">2026-01-15</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">Sugar 1kg</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">8</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-400">45</td>
                    </tr>
                    <tr>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">2026-01-16</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">Rice 5kg</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-600">10</td>
                      <td className="border border-gray-200 px-4 py-2 text-gray-400">350</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-500 mt-3">
                Minimum 14 days of data required. 30+ days recommended for best accuracy. The model will separate items and forecast each individually.
              </p>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="text-center py-20">
            <Brain className="animate-pulse mx-auto mb-4 text-purple-500" size={48} />
            <p className="text-gray-600 text-lg">Running ML models...</p>
            <p className="text-sm text-gray-400 mt-1">Analyzing with Random Forest (60%) + Linear Regression (40%) ensemble</p>
          </div>
        )}

        {/* Error When Forecast Ran */}
        {error && forecast === null && loading === false && selectedFile && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center mt-4">
            <AlertTriangle className="mx-auto mb-3 text-red-500" size={36} />
            <p className="font-medium text-red-800">{error}</p>
            <button onClick={runForecast} className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700">
              Retry
            </button>
          </div>
        )}

        {/* Forecast Results */}
        {forecast && (
          <div className="space-y-4">
            {/* Back to Upload */}
            <button
              onClick={resetUpload}
              className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-2"
            >
              <ArrowLeft size={16} /> Upload different file
            </button>

            {/* Data Summary */}
            <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-100 rounded-xl p-5">
              <div className="flex items-center gap-3 mb-3">
                <CheckCircle2 className="text-green-600" size={22} />
                <h3 className="font-semibold text-gray-900">Forecast Complete</h3>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                <div>
                  <p className="text-gray-500">File</p>
                  <p className="font-medium truncate">{forecast.dataSummary.fileName}</p>
                </div>
                <div>
                  <p className="text-gray-500">Items Found</p>
                  <p className="font-medium">{forecast.dataSummary.totalItems}</p>
                </div>
                <div>
                  <p className="text-gray-500">Data Rows</p>
                  <p className="font-medium">{forecast.dataSummary.totalRows}</p>
                </div>
                <div>
                  <p className="text-gray-500">Date Range</p>
                  <p className="font-medium">{forecast.dataSummary.dateRange}</p>
                </div>
                <div>
                  <p className="text-gray-500">Forecast Period</p>
                  <p className="font-medium">{forecast.forecastDays} days</p>
                </div>
              </div>
            </div>

            {/* Warnings */}
            {forecast.warnings && forecast.warnings.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                <p className="font-medium text-yellow-800 text-sm mb-1">Warnings:</p>
                {forecast.warnings.map((w, i) => (
                  <p key={i} className="text-sm text-yellow-700">• {w}</p>
                ))}
              </div>
            )}

            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-4 shadow-sm border">
                <p className="text-sm text-gray-500 mb-1">Items Analyzed</p>
                <p className="text-2xl font-bold">{forecast.items.length}</p>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border">
                <p className="text-sm text-gray-500 mb-1">High Risk Items</p>
                <p className="text-2xl font-bold text-red-600">
                  {forecast.items.filter(i => i.stockoutRisk && (i.stockoutRisk.risk_level === 'critical' || i.stockoutRisk.risk_level === 'high')).length}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border">
                <p className="text-sm text-gray-500 mb-1">Forecast Period</p>
                <p className="text-2xl font-bold">{forecast.forecastDays} days</p>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border">
                <p className="text-sm text-gray-500 mb-1">ML Method</p>
                <p className="text-sm font-medium text-purple-700 mt-1">
                  Random Forest (60%) + Linear Regression (40%)
                </p>
              </div>
            </div>

            {/* Item-by-Item Forecast */}
            {forecast.items.map((item, i) => (
              <ItemForecastCard
                key={i}
                item={item}
                isExpanded={expandedItem === item.itemName}
                onToggle={() => setExpandedItem(expandedItem === item.itemName ? null : item.itemName)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Item Forecast Card ──────────────────────────────────────────────

interface ItemForecastCardProps {
  item: ForecastItem;
  isExpanded: boolean;
  onToggle: () => void;
}

const ItemForecastCard: React.FC<ItemForecastCardProps> = ({ item, isExpanded, onToggle }) => {
  const risk = item.stockoutRisk;
  const demand = item.demandForecast;
  const riskLevel = risk?.risk_level || 'low';
  const colors = riskColors[riskLevel] || riskColors.low;

  return (
    <div className={`bg-white rounded-xl shadow-sm border ${risk && risk.risk_level === 'critical' ? 'border-red-200' : ''}`}>
      <button onClick={onToggle} className="w-full px-5 py-4 flex items-center justify-between text-left">
        <div className="flex items-center gap-4">
          <div className={`p-2 rounded-lg ${colors.bg}`}>
            {risk && risk.risk_level === 'critical' ? <AlertTriangle size={18} className={colors.text} /> :
             risk && risk.risk_level === 'high' ? <Zap size={18} className={colors.text} /> :
             <Shield size={18} className={colors.text} />}
          </div>
          <div>
            <p className="font-semibold text-gray-900">{item.itemName}</p>
            <p className="text-sm text-gray-500">
              {item.dataPoints} days of data
              {item.currentQuantity != null ? ` · Stock: ${item.currentQuantity} units` : ''}
              {risk?.estimated_days_until_stockout ? ` · ~${risk.estimated_days_until_stockout} days left` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {risk && (
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${colors.bg} ${colors.text}`}>
              {risk.risk_level.toUpperCase()} RISK ({Math.round(risk.risk_score * 100)}%)
            </span>
          )}
          {demand && (
            <span className="text-sm text-gray-500">{demand.avg_daily_demand}/day avg</span>
          )}
          {isExpanded ? <ChevronRight className="rotate-90 text-gray-400" size={18} /> : <ChevronRight className="text-gray-400" size={18} />}
        </div>
      </button>

      {isExpanded && (
        <div className="px-5 pb-5 border-t pt-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Demand Forecast */}
            {demand && (
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <TrendingUp size={14} /> Demand Forecast ({demand.method.replace(/_/g, ' ')})
                </h4>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="flex justify-between text-sm mb-3">
                    <span className="text-gray-500">Confidence: <strong>{demand.confidence}</strong></span>
                    <span className="text-gray-500">Avg: <strong>{demand.avg_daily_demand}/day</strong></span>
                  </div>
                  {/* Mini bar chart of predictions */}
                  <div className="flex items-end gap-0.5 h-20 mb-2">
                    {demand.predictions.map((p, idx) => {
                      const maxDemand = Math.max(...demand.predictions.map(pr => pr.predicted_demand), 1);
                      return (
                        <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                          <div className="absolute bottom-full mb-1 hidden group-hover:block bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap z-10">
                            {p.date}: {p.predicted_demand}
                            {p.lower_bound !== undefined ? ` (${p.lower_bound}-${p.upper_bound})` : ''}
                          </div>
                          <div
                            className="w-full bg-purple-400 rounded-t hover:bg-purple-500 transition min-h-[2px]"
                            style={{ height: `${(p.predicted_demand / maxDemand) * 100}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>{demand.predictions[0]?.date}</span>
                    <span>{demand.predictions[demand.predictions.length - 1]?.date}</span>
                  </div>
                  {demand.total_predicted_demand && (
                    <p className="text-sm font-medium text-gray-700 mt-3">
                      Total predicted demand: <strong>{demand.total_predicted_demand} units</strong> over {demand.predictions.length} days
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Stock-out Risk */}
            {risk && (
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <BarChart3 size={14} /> Stock-out Risk Analysis
                </h4>
                <div className="bg-gray-50 rounded-lg p-4">
                  {/* Risk meter */}
                  <div className="mb-4">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-500">Risk Score</span>
                      <span className={`font-bold ${colors.text}`}>{Math.round(risk.risk_score * 100)}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div
                        className={`h-3 rounded-full transition-all ${
                          risk.risk_score > 0.8 ? 'bg-red-500' :
                          risk.risk_score > 0.5 ? 'bg-orange-500' :
                          risk.risk_score > 0.3 ? 'bg-yellow-500' : 'bg-green-500'
                        }`}
                        style={{ width: `${risk.risk_score * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    {risk.current_quantity != null && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Current Stock</span>
                        <span className="font-medium">{risk.current_quantity} units</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-gray-500">Predicted Demand</span>
                      <span className="font-medium">{risk.total_predicted_demand} units</span>
                    </div>
                    {risk.estimated_days_until_stockout && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Est. Days Until Stockout</span>
                        <span className={`font-bold ${risk.estimated_days_until_stockout < 7 ? 'text-red-600' : 'text-gray-900'}`}>
                          {risk.estimated_days_until_stockout} days
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Model Performance */}
            {demand?.model_params && (
              <div className="lg:col-span-2">
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Model Performance</h4>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div className="bg-white rounded-lg p-3">
                      <p className="text-gray-400 text-xs">Random Forest R²</p>
                      <p className="font-bold text-lg">{(demand.model_params.random_forest_r2 * 100).toFixed(1)}%</p>
                    </div>
                    <div className="bg-white rounded-lg p-3">
                      <p className="text-gray-400 text-xs">Linear Regression R²</p>
                      <p className="font-bold text-lg">{(demand.model_params.linear_regression_r2 * 100).toFixed(1)}%</p>
                    </div>
                    <div className="bg-white rounded-lg p-3">
                      <p className="text-gray-400 text-xs">Ensemble Weights</p>
                      <p className="font-bold">RF: {(demand.model_params.ensemble_weights.rf * 100)}% / LR: {(demand.model_params.ensemble_weights.lr * 100)}%</p>
                    </div>
                    <div className="bg-white rounded-lg p-3">
                      <p className="text-gray-400 text-xs">Training Samples</p>
                      <p className="font-bold text-lg">{demand.model_params.training_samples}</p>
                    </div>
                  </div>

                  {/* Feature Importance */}
                  {demand.top_features && demand.top_features.length > 0 && (
                    <div className="mt-4 pt-3 border-t">
                      <p className="text-xs font-semibold text-gray-500 mb-2">TOP FEATURES</p>
                      <div className="space-y-1">
                        {demand.top_features.map((f, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs">
                            <div className="w-24 text-gray-500 truncate">{f.feature.replace(/_/g, ' ')}</div>
                            <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                              <div className="bg-purple-500 h-1.5 rounded-full" style={{ width: `${f.importance * 100}%` }} />
                            </div>
                            <span className="text-gray-400 w-10 text-right">{(f.importance * 100).toFixed(0)}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!demand && !risk && (
              <div className="col-span-2 text-center py-8 text-gray-500">
                <p>Insufficient data for this item.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ForecastDashboard;
