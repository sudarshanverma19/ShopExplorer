const mongoose = require('mongoose');

const inventoryLogSchema = new mongoose.Schema({
  shopId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true,
    index: true
  },
  itemName: {
    type: String,
    required: true,
    trim: true
  },
  action: {
    type: String,
    enum: ['created', 'updated', 'deleted', 'stock_in', 'stock_out', 'adjustment'],
    required: true
  },
  quantityBefore: {
    type: Number,
    default: 0
  },
  quantityAfter: {
    type: Number,
    default: 0
  },
  quantityChanged: {
    type: Number,
    default: 0
  },
  reason: {
    type: String,
    trim: true
  },
  performedBy: {
    type: String,
    default: 'system'
  }
}, {
  timestamps: true
});

// Indexes for analytics queries
inventoryLogSchema.index({ shopId: 1, createdAt: -1 });
inventoryLogSchema.index({ itemName: 1, createdAt: -1 });
inventoryLogSchema.index({ action: 1, createdAt: -1 });
inventoryLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('InventoryLog', inventoryLogSchema);
