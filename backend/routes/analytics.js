const express = require('express');
const Transaction = require('../models/Transaction');
const InventoryLog = require('../models/InventoryLog');
const Shop = require('../models/Shop');
const router = express.Router();

// ==================== STOCK ALERTS ====================

// Get low-stock and out-of-stock alerts across all shops
router.get('/alerts', async (req, res) => {
  try {
    const { threshold = 5 } = req.query;
    const lowStockThreshold = parseInt(threshold);

    const shops = await Shop.find();
    const alerts = [];

    for (const shop of shops) {
      for (const item of shop.items) {
        if (item.quantity === 0) {
          alerts.push({
            shopId: shop._id,
            shopName: shop.name,
            itemName: item.name,
            quantity: item.quantity,
            severity: 'critical',
            message: `OUT OF STOCK`
          });
        } else if (item.quantity <= lowStockThreshold) {
          alerts.push({
            shopId: shop._id,
            shopName: shop.name,
            itemName: item.name,
            quantity: item.quantity,
            severity: 'warning',
            message: `Low stock (${item.quantity} remaining)`
          });
        }
      }
    }

    alerts.sort((a, b) => a.quantity - b.quantity);
    res.json({
      totalAlerts: alerts.length,
      critical: alerts.filter(a => a.severity === 'critical').length,
      warnings: alerts.filter(a => a.severity === 'warning').length,
      alerts
    });
  } catch (error) {
    console.error('Error fetching alerts:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== INVENTORY OVERVIEW ====================

// Get inventory summary across all shops
router.get('/inventory-summary', async (req, res) => {
  try {
    const shops = await Shop.find();

    let totalItems = 0;
    let totalQuantity = 0;
    let outOfStock = 0;
    let lowStock = 0;
    const categoryBreakdown = {};
    const shopSummaries = [];

    for (const shop of shops) {
      let shopTotalQty = 0;
      let shopItemCount = shop.items.length;
      let shopOutOfStock = 0;

      for (const item of shop.items) {
        totalItems++;
        totalQuantity += item.quantity;
        shopTotalQty += item.quantity;
        if (item.quantity === 0) { outOfStock++; shopOutOfStock++; }
        else if (item.quantity <= 5) lowStock++;
      }

      const cat = shop.category || 'Uncategorized';
      if (!categoryBreakdown[cat]) {
        categoryBreakdown[cat] = { shops: 0, items: 0, totalQuantity: 0 };
      }
      categoryBreakdown[cat].shops++;
      categoryBreakdown[cat].items += shopItemCount;
      categoryBreakdown[cat].totalQuantity += shopTotalQty;

      shopSummaries.push({
        shopId: shop._id,
        shopName: shop.name,
        category: cat,
        itemCount: shopItemCount,
        totalQuantity: shopTotalQty,
        outOfStockCount: shopOutOfStock,
        healthScore: shopItemCount > 0
          ? Math.round(((shopItemCount - shopOutOfStock) / shopItemCount) * 100)
          : 100
      });
    }

    shopSummaries.sort((a, b) => a.healthScore - b.healthScore);

    res.json({
      overview: {
        totalShops: shops.length,
        totalUniqueItems: totalItems,
        totalQuantity,
        outOfStockItems: outOfStock,
        lowStockItems: lowStock,
        overallHealthScore: totalItems > 0
          ? Math.round(((totalItems - outOfStock) / totalItems) * 100)
          : 100
      },
      categoryBreakdown,
      shopSummaries
    });
  } catch (error) {
    console.error('Error fetching inventory summary:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== TRANSACTION ANALYTICS ====================

// Get transaction trends (daily aggregates)
router.get('/transaction-trends', async (req, res) => {
  try {
    const { days = 30, shopId } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const matchStage = { createdAt: { $gte: startDate } };
    if (shopId) matchStage.shopId = require('mongoose').Types.ObjectId(shopId);

    const trends = await Transaction.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            type: '$type'
          },
          count: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          totalAmount: { $sum: '$totalAmount' }
        }
      },
      { $sort: { '_id.date': 1 } }
    ]);

    // Reshape into daily summaries
    const dailyMap = {};
    for (const t of trends) {
      const date = t._id.date;
      if (!dailyMap[date]) {
        dailyMap[date] = { date, sales: 0, restocks: 0, returns: 0, adjustments: 0, totalAmount: 0, totalQuantity: 0 };
      }
      dailyMap[date][t._id.type + 's'] = t.count;
      dailyMap[date].totalAmount += t.totalAmount;
      dailyMap[date].totalQuantity += t.totalQuantity;
    }

    res.json(Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date)));
  } catch (error) {
    console.error('Error fetching transaction trends:', error);
    res.status(500).json({ error: error.message });
  }
});

// Top selling items across all shops
router.get('/top-items', async (req, res) => {
  try {
    const { limit = 10, days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const topItems = await Transaction.aggregate([
      { $match: { type: 'sale', createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: { shopId: '$shopId', itemName: '$itemName' },
          totalSold: { $sum: '$quantity' },
          totalRevenue: { $sum: '$totalAmount' },
          transactionCount: { $sum: 1 }
        }
      },
      { $sort: { totalSold: -1 } },
      { $limit: parseInt(limit) },
      {
        $lookup: {
          from: 'shops',
          localField: '_id.shopId',
          foreignField: '_id',
          as: 'shop'
        }
      },
      {
        $project: {
          itemName: '$_id.itemName',
          shopName: { $arrayElemAt: ['$shop.name', 0] },
          shopId: '$_id.shopId',
          totalSold: 1,
          totalRevenue: 1,
          transactionCount: 1
        }
      }
    ]);

    res.json(topItems);
  } catch (error) {
    console.error('Error fetching top items:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== ITEM HISTORY ====================

// Get full history for a specific item in a shop
router.get('/item-history/:shopId/:itemName', async (req, res) => {
  try {
    const { shopId, itemName } = req.params;
    const { days = 90 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const [transactions, logs] = await Promise.all([
      Transaction.find({
        shopId,
        itemName: { $regex: new RegExp(`^${itemName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        createdAt: { $gte: startDate }
      }).sort({ createdAt: 1 }),
      InventoryLog.find({
        shopId,
        itemName: { $regex: new RegExp(`^${itemName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        createdAt: { $gte: startDate }
      }).sort({ createdAt: 1 })
    ]);

    // Build daily quantity timeline
    const dailyQuantity = {};
    for (const log of logs) {
      const date = log.createdAt.toISOString().split('T')[0];
      dailyQuantity[date] = log.quantityAfter;
    }

    res.json({
      itemName,
      shopId,
      transactions,
      logs,
      quantityTimeline: Object.entries(dailyQuantity)
        .map(([date, quantity]) => ({ date, quantity }))
        .sort((a, b) => a.date.localeCompare(b.date))
    });
  } catch (error) {
    console.error('Error fetching item history:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==================== FORECASTING DATA ====================

// Get data formatted for the ML microservice
router.get('/forecast-data', async (req, res) => {
  try {
    const { shopId, itemName, days = 90 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const matchStage = { createdAt: { $gte: startDate } };
    if (shopId) matchStage.shopId = require('mongoose').Types.ObjectId(shopId);
    if (itemName) matchStage.itemName = { $regex: new RegExp(`^${itemName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };

    const dailyData = await Transaction.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            itemName: '$itemName',
            shopId: '$shopId',
            type: '$type'
          },
          totalQuantity: { $sum: '$quantity' },
          totalAmount: { $sum: '$totalAmount' }
        }
      },
      { $sort: { '_id.date': 1 } }
    ]);

    res.json(dailyData);
  } catch (error) {
    console.error('Error fetching forecast data:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
