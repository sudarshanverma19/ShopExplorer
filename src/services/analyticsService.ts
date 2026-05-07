import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

// ─── Transaction Types ──────────────────────────────────────────────

export interface Transaction {
  _id: string;
  shopId: string;
  itemName: string;
  type: 'sale' | 'restock' | 'adjustment' | 'return';
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  unitPrice: number;
  totalAmount: number;
  performedBy: string;
  notes?: string;
  createdAt: string;
}

export interface CreateTransactionData {
  shopId: string;
  itemName: string;
  type: 'sale' | 'restock' | 'adjustment' | 'return';
  quantity: number;
  unitPrice?: number;
  performedBy?: string;
  notes?: string;
}

// ─── Analytics Types ────────────────────────────────────────────────

export interface StockAlert {
  shopId: string;
  shopName: string;
  itemName: string;
  quantity: number;
  severity: 'critical' | 'warning';
  message: string;
}

export interface AlertsResponse {
  totalAlerts: number;
  critical: number;
  warnings: number;
  alerts: StockAlert[];
}

export interface InventorySummary {
  overview: {
    totalShops: number;
    totalUniqueItems: number;
    totalQuantity: number;
    outOfStockItems: number;
    lowStockItems: number;
    overallHealthScore: number;
  };
  categoryBreakdown: Record<string, { shops: number; items: number; totalQuantity: number }>;
  shopSummaries: Array<{
    shopId: string;
    shopName: string;
    category: string;
    itemCount: number;
    totalQuantity: number;
    outOfStockCount: number;
    healthScore: number;
  }>;
}

export interface DailyTrend {
  date: string;
  sales: number;
  restocks: number;
  returns: number;
  adjustments: number;
  totalAmount: number;
  totalQuantity: number;
}

export interface TopItem {
  itemName: string;
  shopName: string;
  shopId: string;
  totalSold: number;
  totalRevenue: number;
  transactionCount: number;
}

// ─── Forecast Types (Excel Upload Based) ────────────────────────────

export interface DemandPrediction {
  date: string;
  predicted_demand: number;
  rf_prediction?: number;
  lr_prediction?: number;
  lower_bound?: number;
  upper_bound?: number;
}

export interface DemandForecast {
  method: string;
  predictions: DemandPrediction[];
  confidence: string;
  total_predicted_demand?: number;
  avg_daily_demand: number;
  model_params?: {
    random_forest_r2: number;
    linear_regression_r2: number;
    ensemble_weights: { rf: number; lr: number };
    training_samples: number;
  };
  top_features?: Array<{ feature: string; importance: number }>;
}

export interface StockoutRisk {
  risk_score: number;
  risk_level: 'critical' | 'high' | 'medium' | 'low';
  estimated_days_until_stockout?: number | null;
  current_quantity: number | null;
  total_predicted_demand: number;
}

export interface ForecastItem {
  itemName: string;
  currentQuantity: number | null;
  dataPoints: number;
  demandForecast: DemandForecast | null;
  stockoutRisk: StockoutRisk | null;
}

export interface UploadForecastResponse {
  status: string;
  dataSummary: {
    totalItems: number;
    totalRows: number;
    dateRange: string;
    totalDays: number;
    fileName: string;
  };
  forecastDays: number;
  items: ForecastItem[];
  warnings?: string[] | null;
  generatedAt: string;
}

// ─── API Methods ────────────────────────────────────────────────────

// Transactions
export const createTransaction = async (data: CreateTransactionData) => {
  const res = await api.post('/transactions', data);
  return res.data;
};

export const getShopTransactions = async (shopId: string, limit = 50) => {
  const res = await api.get<Transaction[]>(`/transactions/shop/${shopId}`, { params: { limit } });
  return res.data;
};

export const getInventoryLogs = async (shopId: string, limit = 50) => {
  const res = await api.get(`/transactions/logs/${shopId}`, { params: { limit } });
  return res.data;
};

// Analytics
export const getAlerts = async (threshold = 5) => {
  const res = await api.get<AlertsResponse>('/analytics/alerts', { params: { threshold } });
  return res.data;
};

export const getInventorySummary = async () => {
  const res = await api.get<InventorySummary>('/analytics/inventory-summary');
  return res.data;
};

export const getTransactionTrends = async (days = 30, shopId?: string) => {
  const params: Record<string, string | number> = { days };
  if (shopId) params.shopId = shopId;
  const res = await api.get<DailyTrend[]>('/analytics/transaction-trends', { params });
  return res.data;
};

export const getTopItems = async (limit = 10, days = 30) => {
  const res = await api.get<TopItem[]>('/analytics/top-items', { params: { limit, days } });
  return res.data;
};

export const getItemHistory = async (shopId: string, itemName: string, days = 90) => {
  const res = await api.get(`/analytics/item-history/${shopId}/${encodeURIComponent(itemName)}`, { params: { days } });
  return res.data;
};

// Forecasting — Excel Upload Based
export const uploadExcelForForecast = async (
  file: File,
  forecastDays = 14,
  currentStock?: Record<string, number>
): Promise<UploadForecastResponse> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('forecastDays', String(forecastDays));
  if (currentStock) {
    formData.append('currentStock', JSON.stringify(currentStock));
  }

  const res = await api.post<UploadForecastResponse>('/forecast/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  });
  return res.data;
};

export const downloadForecastTemplate = (): string => {
  return `${API_BASE_URL}/forecast/template`;
};

export const checkForecastHealth = async () => {
  const res = await api.get('/forecast/health');
  return res.data;
};
