const express = require('express');
const Transaction = require('../models/Transaction');
const InventoryLog = require('../models/InventoryLog');
const Shop = require('../models/Shop');
const router = express.Router();

// Record a transaction (sale, restock, adjustment, return)
router.post('/', async (req, res) => {
  try {
    const { shopId, itemName, type, quantity, unitPrice, performedBy, notes } = req.body;

    if (!shopId || !itemName || !type || !quantity) {
      return res.status(400).json({ error: 'shopId, itemName, type, and quantity are required' });
    }

    if (!['sale', 'restock', 'adjustment', 'return'].includes(type)) {
      return res.status(400).json({ error: 'type must be: sale, restock, adjustment, or return' });
    }

    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const itemIndex = shop.items.findIndex(i => i.name.toLowerCase() === itemName.toLowerCase());
    if (itemIndex === -1) {
      return res.status(404).json({ error: `Item "${itemName}" not found in shop` });
    }

    const previousQuantity = shop.items[itemIndex].quantity;
    let newQuantity;

    if (type === 'sale') {
      newQuantity = previousQuantity - quantity;
      if (newQuantity < 0) {
        return res.status(400).json({ error: `Insufficient stock. Available: ${previousQuantity}` });
      }
    } else if (type === 'restock' || type === 'return') {
      newQuantity = previousQuantity + quantity;
    } else {
      // adjustment — quantity is the absolute new value
      newQuantity = quantity;
    }

    // Update shop inventory
    shop.items[itemIndex].quantity = newQuantity;
    await shop.save();

    // Create transaction record
    const transaction = new Transaction({
      shopId,
      itemName: shop.items[itemIndex].name,
      type,
      quantity,
      previousQuantity,
      newQuantity,
      unitPrice: unitPrice || 0,
      totalAmount: (unitPrice || 0) * quantity,
      performedBy: performedBy || 'system',
      notes
    });
    await transaction.save();

    // Create inventory log
    const log = new InventoryLog({
      shopId,
      itemName: shop.items[itemIndex].name,
      action: type === 'sale' ? 'stock_out' : type === 'restock' ? 'stock_in' : 'adjustment',
      quantityBefore: previousQuantity,
      quantityAfter: newQuantity,
      quantityChanged: newQuantity - previousQuantity,
      reason: notes || `${type} transaction`,
      performedBy: performedBy || 'system'
    });
    await log.save();

    res.status(201).json({
      transaction,
      updatedItem: shop.items[itemIndex],
      message: `${type} recorded successfully`
    });
  } catch (error) {
    console.error('Error recording transaction:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get transactions for a shop
router.get('/shop/:shopId', async (req, res) => {
  try {
    const { limit = 50, type, itemName } = req.query;
    const filter = { shopId: req.params.shopId };
    if (type) filter.type = type;
    if (itemName) filter.itemName = { $regex: itemName, $options: 'i' };

    const transactions = await Transaction.find(filter)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    res.json(transactions);
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all transactions (with pagination)
router.get('/', async (req, res) => {
  try {
    const { limit = 100, skip = 0, type } = req.query;
    const filter = {};
    if (type) filter.type = type;

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .sort({ createdAt: -1 })
        .skip(parseInt(skip))
        .limit(parseInt(limit)),
      Transaction.countDocuments(filter)
    ]);

    res.json({ transactions, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get inventory logs for a shop
router.get('/logs/:shopId', async (req, res) => {
  try {
    const { limit = 50 } = req.query;
    const logs = await InventoryLog.find({ shopId: req.params.shopId })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    res.json(logs);
  } catch (error) {
    console.error('Error fetching inventory logs:', error);
    res.status(500).json({ error: error.message });
  }
});

// Bulk transaction (multiple items at once)
router.post('/bulk', async (req, res) => {
  try {
    const { shopId, items, type, performedBy, notes } = req.body;

    if (!shopId || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'shopId and items array are required' });
    }

    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const results = [];
    for (const item of items) {
      const { itemName, quantity, unitPrice } = item;
      const itemIndex = shop.items.findIndex(i => i.name.toLowerCase() === itemName.toLowerCase());
      if (itemIndex === -1) {
        results.push({ itemName, error: 'Item not found' });
        continue;
      }

      const previousQuantity = shop.items[itemIndex].quantity;
      let newQuantity;
      if (type === 'sale') {
        newQuantity = previousQuantity - quantity;
        if (newQuantity < 0) {
          results.push({ itemName, error: `Insufficient stock. Available: ${previousQuantity}` });
          continue;
        }
      } else if (type === 'restock' || type === 'return') {
        newQuantity = previousQuantity + quantity;
      } else {
        newQuantity = quantity;
      }

      shop.items[itemIndex].quantity = newQuantity;

      const transaction = new Transaction({
        shopId,
        itemName: shop.items[itemIndex].name,
        type,
        quantity,
        previousQuantity,
        newQuantity,
        unitPrice: unitPrice || 0,
        totalAmount: (unitPrice || 0) * quantity,
        performedBy: performedBy || 'system',
        notes
      });
      await transaction.save();

      const log = new InventoryLog({
        shopId,
        itemName: shop.items[itemIndex].name,
        action: type === 'sale' ? 'stock_out' : type === 'restock' ? 'stock_in' : 'adjustment',
        quantityBefore: previousQuantity,
        quantityAfter: newQuantity,
        quantityChanged: newQuantity - previousQuantity,
        reason: notes || `bulk ${type}`,
        performedBy: performedBy || 'system'
      });
      await log.save();

      results.push({ itemName, previousQuantity, newQuantity, status: 'success' });
    }

    await shop.save();
    res.status(201).json({ results, message: 'Bulk transaction completed' });
  } catch (error) {
    console.error('Error processing bulk transaction:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
