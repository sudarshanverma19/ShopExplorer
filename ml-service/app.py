"""
BrowseCart ML Forecasting Microservice

Provides:
  1. Excel Upload — Parse shopkeeper's transaction Excel/CSV
  2. Demand Forecasting — Random Forest (0.6) + Linear Regression (0.4) ensemble
  3. Stock-out Risk — Derived from forecast predictions
  4. Template Download — Downloadable Excel template for shopkeepers

Endpoints:
  POST /api/forecast/upload          — Upload Excel, get per-item forecasts
  GET  /api/forecast/template        — Download Excel template
  GET  /api/forecast/health          — Service health check
"""

import os
import io
import warnings
import traceback
from datetime import datetime, timedelta

import numpy as np
import pandas as pd
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS

from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import cross_val_score

warnings.filterwarnings('ignore')

app = Flask(__name__)
CORS(app)

# ─── Constants ────────────────────────────────────────────────────────
RF_WEIGHT = 0.6
LR_WEIGHT = 0.4
MIN_DAYS_FOR_FORECAST = 14
RECOMMENDED_DAYS = 30


# ─── Excel Parsing ───────────────────────────────────────────────────

def parse_uploaded_file(file):
    """
    Parse uploaded Excel/CSV file into a clean DataFrame.
    Expected columns: Date, Item Name, Quantity Sold
    Optional columns: Unit Price
    """
    filename = file.filename.lower()

    if filename.endswith('.csv'):
        df = pd.read_csv(file)
    elif filename.endswith(('.xlsx', '.xls')):
        df = pd.read_excel(file, engine='openpyxl')
    else:
        raise ValueError("Unsupported file format. Please upload .xlsx, .xls, or .csv")

    # Normalize column names (case-insensitive, strip whitespace)
    df.columns = df.columns.str.strip().str.lower().str.replace(' ', '_')

    # Map common column name variants
    col_map = {
        'date': 'date',
        'item_name': 'item_name',
        'item': 'item_name',
        'product': 'item_name',
        'product_name': 'item_name',
        'quantity_sold': 'quantity_sold',
        'quantity': 'quantity_sold',
        'qty': 'quantity_sold',
        'qty_sold': 'quantity_sold',
        'sales_qty': 'quantity_sold',
        'unit_price': 'unit_price',
        'price': 'unit_price',
    }

    renamed = {}
    for col in df.columns:
        if col in col_map:
            renamed[col] = col_map[col]
    df.rename(columns=renamed, inplace=True)

    # Validate required columns
    required = ['date', 'item_name', 'quantity_sold']
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(
            f"Missing required columns: {', '.join(missing)}. "
            f"Expected columns: Date, Item Name, Quantity Sold. "
            f"Found columns: {', '.join(df.columns.tolist())}"
        )

    # Parse dates
    df['date'] = pd.to_datetime(df['date'], dayfirst=True, errors='coerce')
    invalid_dates = df['date'].isna().sum()
    if invalid_dates > 0:
        df = df.dropna(subset=['date'])

    # Clean data
    df['item_name'] = df['item_name'].astype(str).str.strip()
    df['quantity_sold'] = pd.to_numeric(df['quantity_sold'], errors='coerce').fillna(0).astype(int)
    df = df[df['quantity_sold'] >= 0]  # Remove negative quantities

    if 'unit_price' in df.columns:
        df['unit_price'] = pd.to_numeric(df['unit_price'], errors='coerce').fillna(0)

    df = df.sort_values('date').reset_index(drop=True)

    return df


def build_daily_item_series(df, item_name):
    """Build a continuous daily sales series for a specific item."""
    item_df = df[df['item_name'].str.lower() == item_name.lower()].copy()

    if item_df.empty:
        return pd.Series(dtype=float)

    daily = item_df.groupby(item_df['date'].dt.date)['quantity_sold'].sum()

    # Fill missing days with 0
    if len(daily) > 1:
        date_range = pd.date_range(start=min(daily.index), end=max(daily.index), freq='D')
        daily = daily.reindex([d.date() for d in date_range], fill_value=0)

    return daily.astype(float)


# ─── Feature Engineering ─────────────────────────────────────────────

def engineer_features(daily_series):
    """
    Build feature matrix from daily sales series for ML models.
    Features: day_of_week, is_weekend, rolling_avg_7d, rolling_avg_14d,
              lag_1, lag_2, lag_7, trend_7d, std_7d
    """
    df = pd.DataFrame({
        'date': daily_series.index,
        'sales': daily_series.values
    })

    # Convert dates to datetime for feature extraction
    df['date'] = pd.to_datetime(df['date'])
    df['day_of_week'] = df['date'].dt.dayofweek
    df['is_weekend'] = (df['day_of_week'] >= 5).astype(int)
    df['day_of_month'] = df['date'].dt.day

    # Rolling features
    df['rolling_avg_7d'] = df['sales'].rolling(window=7, min_periods=1).mean()
    df['rolling_avg_14d'] = df['sales'].rolling(window=14, min_periods=1).mean()
    df['std_7d'] = df['sales'].rolling(window=7, min_periods=1).std().fillna(0)

    # Lag features
    df['lag_1'] = df['sales'].shift(1).fillna(0)
    df['lag_2'] = df['sales'].shift(2).fillna(0)
    df['lag_7'] = df['sales'].shift(7).fillna(0)

    # Trend (slope over last 7 days)
    df['trend_7d'] = df['sales'].rolling(window=7, min_periods=2).apply(
        lambda x: np.polyfit(range(len(x)), x, 1)[0] if len(x) >= 2 else 0,
        raw=False
    ).fillna(0)

    feature_cols = [
        'day_of_week', 'is_weekend', 'day_of_month',
        'rolling_avg_7d', 'rolling_avg_14d', 'std_7d',
        'lag_1', 'lag_2', 'lag_7', 'trend_7d'
    ]

    return df, feature_cols


# ─── Demand Forecasting (RF 0.6 + LR 0.4) ────────────────────────────

def forecast_demand(daily_series, forecast_days=14, current_quantity=None):
    """
    Ensemble forecast: Random Forest (0.6) + Linear Regression (0.4)
    Returns per-day predictions with confidence and stockout risk.
    """
    n_days = len(daily_series)

    # Fallback: not enough data
    if n_days < 7:
        avg = float(daily_series.mean()) if n_days > 0 else 0
        dates = [datetime.utcnow().date() + timedelta(days=i + 1) for i in range(forecast_days)]
        return {
            'method': 'simple_average',
            'predictions': [{'date': str(d), 'predicted_demand': round(avg, 1)} for d in dates],
            'confidence': 'low',
            'avg_daily_demand': round(avg, 1),
            'total_predicted_demand': round(avg * forecast_days, 1),
            'data_points': n_days,
            'message': f'Only {n_days} days of data. Need at least {MIN_DAYS_FOR_FORECAST} for ML forecast.'
        }

    # Engineer features
    df, feature_cols = engineer_features(daily_series)

    # Use rows where all features are available (skip first few due to lags)
    valid_mask = df[feature_cols].notna().all(axis=1)
    df_valid = df[valid_mask].copy()

    if len(df_valid) < 10:
        avg = float(daily_series.mean())
        dates = [datetime.utcnow().date() + timedelta(days=i + 1) for i in range(forecast_days)]
        return {
            'method': 'simple_average',
            'predictions': [{'date': str(d), 'predicted_demand': round(avg, 1)} for d in dates],
            'confidence': 'low',
            'avg_daily_demand': round(avg, 1),
            'total_predicted_demand': round(avg * forecast_days, 1),
            'data_points': n_days,
            'message': 'Insufficient feature data for ML models.'
        }

    X = df_valid[feature_cols].values
    y = df_valid['sales'].values

    # Scale features
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Train Random Forest
    rf = RandomForestRegressor(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)
    rf.fit(X_scaled, y)

    # Train Linear Regression
    lr = LinearRegression()
    lr.fit(X_scaled, y)

    # Cross-validation scores
    cv_folds = min(5, max(2, len(X_scaled) // 5))
    try:
        rf_score = max(0, cross_val_score(rf, X_scaled, y, cv=cv_folds, scoring='r2').mean())
    except Exception:
        rf_score = 0.5
    try:
        lr_score = max(0, cross_val_score(lr, X_scaled, y, cv=cv_folds, scoring='r2').mean())
    except Exception:
        lr_score = 0.3

    # Generate future predictions
    last_row = df_valid.iloc[-1]
    last_date = pd.to_datetime(last_row['date'])
    recent_sales = daily_series.values[-14:]

    predictions = []
    # Rolling state for predictions
    rolling_sales = list(daily_series.values[-14:])

    for i in range(forecast_days):
        future_date = last_date + timedelta(days=i + 1)

        # Build features for this future day
        recent_7 = rolling_sales[-7:] if len(rolling_sales) >= 7 else rolling_sales
        recent_14 = rolling_sales[-14:] if len(rolling_sales) >= 14 else rolling_sales

        features = {
            'day_of_week': future_date.dayofweek,
            'is_weekend': 1 if future_date.dayofweek >= 5 else 0,
            'day_of_month': future_date.day,
            'rolling_avg_7d': np.mean(recent_7),
            'rolling_avg_14d': np.mean(recent_14),
            'std_7d': np.std(recent_7) if len(recent_7) > 1 else 0,
            'lag_1': rolling_sales[-1] if len(rolling_sales) >= 1 else 0,
            'lag_2': rolling_sales[-2] if len(rolling_sales) >= 2 else 0,
            'lag_7': rolling_sales[-7] if len(rolling_sales) >= 7 else 0,
            'trend_7d': np.polyfit(range(len(recent_7)), recent_7, 1)[0] if len(recent_7) >= 2 else 0
        }

        X_future = np.array([[features[col] for col in feature_cols]])
        X_future_scaled = scaler.transform(X_future)

        # Ensemble prediction
        rf_pred = float(rf.predict(X_future_scaled)[0])
        lr_pred = float(lr.predict(X_future_scaled)[0])
        ensemble_pred = RF_WEIGHT * rf_pred + LR_WEIGHT * lr_pred
        ensemble_pred = max(0, ensemble_pred)  # No negative demand

        # Confidence interval from RF tree variance
        tree_preds = [tree.predict(X_future_scaled)[0] for tree in rf.estimators_]
        std_pred = np.std(tree_preds)

        predictions.append({
            'date': str(future_date.date()),
            'predicted_demand': round(ensemble_pred, 1),
            'rf_prediction': round(rf_pred, 1),
            'lr_prediction': round(lr_pred, 1),
            'lower_bound': round(max(0, ensemble_pred - 1.96 * std_pred), 1),
            'upper_bound': round(ensemble_pred + 1.96 * std_pred, 1)
        })

        # Update rolling sales for next iteration
        rolling_sales.append(ensemble_pred)

    total_predicted = sum(p['predicted_demand'] for p in predictions)
    avg_daily = total_predicted / forecast_days if forecast_days > 0 else 0

    # Feature importance from RF
    feature_importance = dict(zip(feature_cols, rf.feature_importances_))
    top_features = sorted(feature_importance.items(), key=lambda x: x[1], reverse=True)[:5]

    # Stockout risk calculation
    stockout_info = None
    if current_quantity is not None and current_quantity >= 0:
        cumulative = 0
        days_until_stockout = None
        for j, p in enumerate(predictions):
            cumulative += p['predicted_demand']
            if cumulative >= current_quantity and days_until_stockout is None:
                days_until_stockout = j + 1

        if days_until_stockout is not None:
            risk_score = min(1.0, max(0.0, 1 - (days_until_stockout / (forecast_days * 1.5))))
        elif avg_daily > 0:
            est_days = current_quantity / avg_daily
            risk_score = min(1.0, max(0.0, 1 - (est_days / (forecast_days * 2))))
        else:
            risk_score = 0.0

        risk_level = (
            'critical' if risk_score > 0.8 else
            'high' if risk_score > 0.5 else
            'medium' if risk_score > 0.3 else
            'low'
        )

        stockout_info = {
            'risk_score': round(risk_score, 3),
            'risk_level': risk_level,
            'estimated_days_until_stockout': days_until_stockout,
            'current_quantity': current_quantity,
            'total_predicted_demand': round(total_predicted, 1)
        }

    # Confidence assessment
    if n_days >= RECOMMENDED_DAYS and rf_score > 0.5:
        confidence = 'high'
    elif n_days >= MIN_DAYS_FOR_FORECAST:
        confidence = 'medium'
    else:
        confidence = 'low'

    return {
        'method': f'ensemble_rf({RF_WEIGHT})_lr({LR_WEIGHT})',
        'predictions': predictions,
        'confidence': confidence,
        'avg_daily_demand': round(avg_daily, 1),
        'total_predicted_demand': round(total_predicted, 1),
        'data_points': n_days,
        'model_performance': {
            'random_forest_r2': round(rf_score, 3),
            'linear_regression_r2': round(lr_score, 3),
            'ensemble_weights': {'rf': RF_WEIGHT, 'lr': LR_WEIGHT},
            'training_samples': len(X_scaled)
        },
        'top_features': [{'feature': f, 'importance': round(float(imp), 3)} for f, imp in top_features],
        'stockout_risk': stockout_info
    }


# ─── Generate Excel Template ─────────────────────────────────────────

def generate_template():
    """Create a sample Excel template for shopkeepers."""
    today = datetime.utcnow().date()
    sample_data = []

    items = ['Rice 5kg', 'Sugar 1kg', 'Cooking Oil', 'Wheat Flour', 'Tea Powder']
    for day_offset in range(30, 0, -1):
        date = today - timedelta(days=day_offset)
        for item in items:
            qty = np.random.randint(2, 20)
            price = {'Rice 5kg': 350, 'Sugar 1kg': 45, 'Cooking Oil': 150,
                     'Wheat Flour': 180, 'Tea Powder': 250}.get(item, 100)
            sample_data.append({
                'Date': date.strftime('%Y-%m-%d'),
                'Item Name': item,
                'Quantity Sold': qty,
                'Unit Price': price
            })

    df = pd.DataFrame(sample_data)

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Transaction Data', index=False)

        # Add an instructions sheet
        instructions = pd.DataFrame({
            'Instructions': [
                'Fill in your daily sales data in the "Transaction Data" sheet.',
                'Required columns: Date, Item Name, Quantity Sold',
                'Optional column: Unit Price',
                'Date format: YYYY-MM-DD (e.g., 2026-01-15)',
                'Include at least 14 days of data for accurate forecasting.',
                '30+ days of data is recommended for best results.',
                'Each row = one item sold on one day.',
                'If you sold 10 units of Rice on Jan 15, that is one row.',
                'You can combine daily totals or list individual transactions.',
                'The ML model will aggregate by day automatically.'
            ]
        })
        instructions.to_excel(writer, sheet_name='Instructions', index=False)

    output.seek(0)
    return output


# ─── Flask Routes ─────────────────────────────────────────────────────

@app.route('/api/forecast/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'OK',
        'service': 'BrowseCart ML Forecasting Service',
        'model': f'Random Forest ({RF_WEIGHT}) + Linear Regression ({LR_WEIGHT})',
        'timestamp': datetime.utcnow().isoformat()
    })


@app.route('/api/forecast/template', methods=['GET'])
def download_template():
    """Download Excel template for shopkeepers."""
    try:
        output = generate_template()
        return send_file(
            output,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name='BrowseCart_Transaction_Template.xlsx'
        )
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


@app.route('/api/forecast/upload', methods=['POST'])
def upload_forecast():
    """
    Upload Excel/CSV file and get per-item demand forecasts.

    Form data:
      - file: Excel/CSV file (required)
      - forecastDays: number of days to forecast (default: 14)
      - currentStock: JSON string mapping item names to current quantities
                      e.g., {"Rice 5kg": 50, "Sugar 1kg": 20}
    """
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'No file uploaded. Please attach an Excel or CSV file.'}), 400

        file = request.files['file']
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400

        forecast_days = int(request.form.get('forecastDays', 14))

        # Parse current stock levels if provided
        current_stock = {}
        stock_json = request.form.get('currentStock', '{}')
        try:
            import json
            current_stock = json.loads(stock_json)
        except Exception:
            current_stock = {}

        # Parse the uploaded file
        df = parse_uploaded_file(file)

        if df.empty:
            return jsonify({'error': 'The uploaded file contains no valid data.'}), 400

        # Get unique items
        items = df['item_name'].unique().tolist()

        if len(items) == 0:
            return jsonify({'error': 'No items found in the uploaded data.'}), 400

        # Data summary
        date_range_start = df['date'].min().strftime('%Y-%m-%d')
        date_range_end = df['date'].max().strftime('%Y-%m-%d')
        total_days = (df['date'].max() - df['date'].min()).days + 1
        total_rows = len(df)

        # Forecast each item individually
        item_forecasts = []
        warnings_list = []

        for item_name in sorted(items):
            daily_series = build_daily_item_series(df, item_name)

            if daily_series.empty:
                warnings_list.append(f"No valid sales data for '{item_name}'")
                continue

            current_qty = current_stock.get(item_name)
            result = forecast_demand(daily_series, forecast_days, current_qty)

            item_forecasts.append({
                'itemName': item_name,
                'currentQuantity': current_qty,
                'dataPoints': len(daily_series),
                'demandForecast': {
                    'method': result['method'],
                    'predictions': result['predictions'],
                    'confidence': result['confidence'],
                    'avg_daily_demand': result['avg_daily_demand'],
                    'total_predicted_demand': result['total_predicted_demand'],
                    'model_params': result.get('model_performance'),
                    'top_features': result.get('top_features', [])
                },
                'stockoutRisk': result.get('stockout_risk')
            })

        return jsonify({
            'status': 'success',
            'dataSummary': {
                'totalItems': len(items),
                'totalRows': total_rows,
                'dateRange': f'{date_range_start} to {date_range_end}',
                'totalDays': total_days,
                'fileName': file.filename
            },
            'forecastDays': forecast_days,
            'items': item_forecasts,
            'warnings': warnings_list if warnings_list else None,
            'generatedAt': datetime.utcnow().isoformat()
        })

    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': f'Failed to process file: {str(e)}'}), 500


if __name__ == '__main__':
    port = int(os.environ.get('ML_SERVICE_PORT', 5000))
    print(f'ML Forecasting Service starting on port {port}...')
    print(f'Model: Random Forest ({RF_WEIGHT}) + Linear Regression ({LR_WEIGHT})')
    app.run(host='0.0.0.0', port=port, debug=True)
