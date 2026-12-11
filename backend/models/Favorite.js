const mongoose = require('mongoose');

const favoriteSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  label: { type: String, required: true },
  lat: { type: Number, required: true },
  lon: { type: Number, required: true }
}, { timestamps: true });

favoriteSchema.index({ user: 1, label: 1 }, { unique: true });

module.exports = mongoose.model('Favorite', favoriteSchema);
