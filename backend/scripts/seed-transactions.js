/**
 * Seed script to generate realistic historical transaction data.
 * This creates 90 days of daily transactions across all shops
 * with realistic patterns (weekday/weekend variation, trends, randomness).
 * 
 * Run: node scripts/seed-transactions.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/database');
const Shop = require('../models/Shop');
const Transaction = require('../models/Transaction');
const InventoryLog = require('../models/InventoryLog');

const DAYS_OF_HISTORY = 90;

// Simulate realistic demand patterns
function getDailyDemand(baseRate, dayOfWeek, dayIndex) {
  // Weekend boost (Sat=6, Sun=0)
  const weekendMultiplier = (dayOfWeek === 0 || dayOfWeek === 6) ? 1.4 : 1.0;
  // Slight upward trend over time
  const trendMultiplier = 1 + (dayIndex / DAYS_OF_HISTORY) * 0.15;
  // Random noise
  const noise = 0.7 + Math.random() * 0.6; // 0.7 to 1.3

  return Math.max(0, Math.round(baseRate * weekendMultiplier * trendMultiplier * noise));
}

function getRestockAmount(currentQty, maxQty) {
  if (currentQty <= maxQty * 0.2) {
    // Restock when below 20% — fill up to 70-100%
    return Math.round(maxQty * (0.7 + Math.random() * 0.3)) - currentQty;
  }
  return 0;
}

async function seedTransactions() {
  await connectDB();

  console.log('Clearing existing transaction and log data...');
  await Transaction.deleteMany({});
  await InventoryLog.deleteMany({});

  const shops = await Shop.find();
  if (shops.length === 0) {
    console.log('No shops found. Creating sample shops first...');
    await createSampleShops();
    return seedAfterShopsCreated();
  }

  return seedAfterShopsCreated();
}

async function createSampleShops() {
  const sampleShops = [
    {
      name: 'Digital Hub Electronics',
      description: 'Premium electronics and gadgets store',
      address: '45 Tech Park Road, Bangalore',
      location: { type: 'Point', coordinates: [77.5946, 12.9716] },
      items: [
        { name: 'Laptop', quantity: 30 },
        { name: 'Smartphone', quantity: 50 },
        { name: 'Headphones', quantity: 80 },
        { name: 'Tablet', quantity: 25 },
        { name: 'Smartwatch', quantity: 40 },
        { name: 'Power Bank', quantity: 100 },
        { name: 'USB Cable', quantity: 200 },
        { name: 'Mouse', quantity: 60 }
      ],
      owner: 'Rahul Sharma',
      phone: '9876543210',
      email: 'digitalhub@example.com',
      openingHours: '10 AM - 9 PM',
      category: 'Electronics',
      createdBy: 'seed-script',
      isOpen: true
    },
    {
      name: 'Fresh Mart Grocery',
      description: 'Fresh produce and daily essentials',
      address: '12 Market Street, Bangalore',
      location: { type: 'Point', coordinates: [77.5900, 12.9750] },
      items: [
        { name: 'Rice (5kg)', quantity: 100 },
        { name: 'Wheat Flour', quantity: 80 },
        { name: 'Cooking Oil', quantity: 60 },
        { name: 'Sugar', quantity: 70 },
        { name: 'Tea Powder', quantity: 50 },
        { name: 'Milk (1L)', quantity: 120 },
        { name: 'Bread', quantity: 40 },
        { name: 'Eggs (12pack)', quantity: 90 }
      ],
      owner: 'Priya Patel',
      phone: '9876543211',
      email: 'freshmart@example.com',
      openingHours: '7 AM - 10 PM',
      category: 'Grocery',
      createdBy: 'seed-script',
      isOpen: true
    },
    {
      name: 'Style Studio Fashion',
      description: 'Trendy clothing and accessories',
      address: '88 Fashion Avenue, Bangalore',
      location: { type: 'Point', coordinates: [77.5980, 12.9700] },
      items: [
        { name: 'T-Shirt', quantity: 60 },
        { name: 'Jeans', quantity: 40 },
        { name: 'Jacket', quantity: 25 },
        { name: 'Sneakers', quantity: 35 },
        { name: 'Sunglasses', quantity: 50 },
        { name: 'Backpack', quantity: 30 },
        { name: 'Cap', quantity: 45 }
      ],
      owner: 'Anita Desai',
      phone: '9876543212',
      email: 'stylestudio@example.com',
      openingHours: '11 AM - 8 PM',
      category: 'Fashion',
      createdBy: 'seed-script',
      isOpen: true
    },
    {
      name: 'BookWorm Library Store',
      description: 'Books, stationery and educational supplies',
      address: '22 Knowledge Lane, Bangalore',
      location: { type: 'Point', coordinates: [77.5920, 12.9730] },
      items: [
        { name: 'Notebook', quantity: 150 },
        { name: 'Pen Set', quantity: 100 },
        { name: 'Novel', quantity: 45 },
        { name: 'Textbook', quantity: 30 },
        { name: 'Pencil Box', quantity: 60 },
        { name: 'Art Supplies', quantity: 35 }
      ],
      owner: 'Vikram Reddy',
      phone: '9876543213',
      email: 'bookworm@example.com',
      openingHours: '9 AM - 7 PM',
      category: 'Books & Stationery',
      createdBy: 'seed-script',
      isOpen: true
    }
  ];

  const Shop = require('../models/Shop');
  await Shop.insertMany(sampleShops);
  console.log(`Created ${sampleShops.length} sample shops`);
}

async function seedAfterShopsCreated() {
  const shops = await Shop.find();
  console.log(`Found ${shops.length} shops. Generating ${DAYS_OF_HISTORY} days of history...`);

  const now = new Date();
  let totalTransactions = 0;
  let totalLogs = 0;

  for (const shop of shops) {
    // Set base demand rate per item (sales per day)
    const itemDemandRates = {};
    for (const item of shop.items) {
      // Base demand: 1-8 units/day depending on quantity (higher stock = more popular)
      itemDemandRates[item.name] = Math.max(1, Math.round(item.quantity * 0.08));
    }

    // Track running inventory for simulation
    const inventory = {};
    const maxInventory = {};
    for (const item of shop.items) {
      // Start with higher initial stock for simulation
      inventory[item.name] = Math.round(item.quantity * 2.5);
      maxInventory[item.name] = Math.round(item.quantity * 3);
    }

    const transactions = [];
    const logs = [];

    for (let d = DAYS_OF_HISTORY; d >= 0; d--) {
      const date = new Date(now);
      date.setDate(date.getDate() - d);
      date.setHours(10, 0, 0, 0); // Normalize to 10 AM
      const dayOfWeek = date.getDay();
      const dayIndex = DAYS_OF_HISTORY - d;

      for (const item of shop.items) {
        const demand = getDailyDemand(itemDemandRates[item.name], dayOfWeek, dayIndex);
        const currentQty = inventory[item.name];

        // Restock check (done at start of day)
        const restockQty = getRestockAmount(currentQty, maxInventory[item.name]);
        if (restockQty > 0) {
          const newQty = currentQty + restockQty;
          const restockDate = new Date(date);
          restockDate.setHours(8, 0, 0, 0);

          transactions.push({
            shopId: shop._id,
            itemName: item.name,
            type: 'restock',
            quantity: restockQty,
            previousQuantity: currentQty,
            newQuantity: newQty,
            unitPrice: 0,
            totalAmount: 0,
            performedBy: 'system',
            notes: 'Auto-restock',
            createdAt: restockDate,
            updatedAt: restockDate
          });

          logs.push({
            shopId: shop._id,
            itemName: item.name,
            action: 'stock_in',
            quantityBefore: currentQty,
            quantityAfter: newQty,
            quantityChanged: restockQty,
            reason: 'Scheduled restock',
            performedBy: 'system',
            createdAt: restockDate,
            updatedAt: restockDate
          });

          inventory[item.name] = newQty;
        }

        // Sales during the day
        const actualSales = Math.min(demand, inventory[item.name]);
        if (actualSales > 0) {
          const prevQty = inventory[item.name];
          const newQty = prevQty - actualSales;
          const unitPrice = getItemPrice(item.name, shop.category);

          // Spread sales across the day (2-4 transactions)
          const numTransactions = Math.min(actualSales, Math.ceil(Math.random() * 3) + 1);
          let remaining = actualSales;

          for (let t = 0; t < numTransactions; t++) {
            const qty = t === numTransactions - 1 ? remaining : Math.max(1, Math.round(remaining / (numTransactions - t) * (0.5 + Math.random())));
            const saleQty = Math.min(qty, remaining);
            if (saleQty <= 0) break;

            const saleDate = new Date(date);
            saleDate.setHours(10 + Math.floor(Math.random() * 10), Math.floor(Math.random() * 60));

            const salePrevQty = inventory[item.name];

            transactions.push({
              shopId: shop._id,
              itemName: item.name,
              type: 'sale',
              quantity: saleQty,
              previousQuantity: salePrevQty,
              newQuantity: salePrevQty - saleQty,
              unitPrice,
              totalAmount: unitPrice * saleQty,
              performedBy: 'customer',
              notes: null,
              createdAt: saleDate,
              updatedAt: saleDate
            });

            logs.push({
              shopId: shop._id,
              itemName: item.name,
              action: 'stock_out',
              quantityBefore: salePrevQty,
              quantityAfter: salePrevQty - saleQty,
              quantityChanged: -saleQty,
              reason: 'Customer purchase',
              performedBy: 'customer',
              createdAt: saleDate,
              updatedAt: saleDate
            });

            inventory[item.name] -= saleQty;
            remaining -= saleQty;
          }
        }

        // Occasional returns (~3% chance per day)
        if (Math.random() < 0.03 && dayIndex > 5) {
          const returnQty = Math.max(1, Math.round(Math.random() * 2));
          const returnDate = new Date(date);
          returnDate.setHours(14 + Math.floor(Math.random() * 4));
          const prevQty = inventory[item.name];

          transactions.push({
            shopId: shop._id,
            itemName: item.name,
            type: 'return',
            quantity: returnQty,
            previousQuantity: prevQty,
            newQuantity: prevQty + returnQty,
            unitPrice: getItemPrice(item.name, shop.category),
            totalAmount: 0,
            performedBy: 'customer',
            notes: 'Customer return',
            createdAt: returnDate,
            updatedAt: returnDate
          });

          inventory[item.name] += returnQty;
        }
      }
    }

    // Bulk insert for this shop
    if (transactions.length > 0) {
      await Transaction.insertMany(transactions);
      totalTransactions += transactions.length;
    }
    if (logs.length > 0) {
      await InventoryLog.insertMany(logs);
      totalLogs += logs.length;
    }

    // Update shop with final inventory levels
    for (const item of shop.items) {
      item.quantity = Math.max(0, inventory[item.name]);
    }
    await shop.save();

    console.log(`  ${shop.name}: ${transactions.length} transactions, ${logs.length} logs`);
  }

  console.log(`\nSeed complete!`);
  console.log(`  Total transactions: ${totalTransactions}`);
  console.log(`  Total inventory logs: ${totalLogs}`);
  console.log(`  Shops updated: ${shops.length}`);
}

function getItemPrice(itemName, category) {
  const prices = {
    // Electronics
    'Laptop': 45000, 'Smartphone': 15000, 'Headphones': 2000, 'Tablet': 25000,
    'Smartwatch': 5000, 'Power Bank': 800, 'USB Cable': 200, 'Mouse': 500,
    // Grocery
    'Rice (5kg)': 350, 'Wheat Flour': 180, 'Cooking Oil': 150, 'Sugar': 45,
    'Tea Powder': 250, 'Milk (1L)': 55, 'Bread': 40, 'Eggs (12pack)': 90,
    // Fashion
    'T-Shirt': 600, 'Jeans': 1500, 'Jacket': 2500, 'Sneakers': 3000,
    'Sunglasses': 800, 'Backpack': 1200, 'Cap': 350,
    // Books
    'Notebook': 60, 'Pen Set': 120, 'Novel': 350, 'Textbook': 500,
    'Pencil Box': 150, 'Art Supplies': 400
  };
  return prices[itemName] || 100;
}

seedTransactions()
  .then(() => {
    console.log('Done!');
    process.exit(0);
  })
  .catch(err => {
    console.error('Seed error:', err);
    process.exit(1);
  });
