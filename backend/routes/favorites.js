const express = require('express');
const Favorite = require('../models/Favorite');
const auth = require('../middleware/auth');

const router = express.Router();

router.use(auth);

router.get('/', async (req, res) => {
  const list = await Favorite.find({ user: req.userId }).sort({ createdAt: -1 });
  res.json({ favorites: list });
});

router.post('/', async (req, res) => {
  try {
    const { name, label, lat, lon } = req.body;
    if (!name || !label || lat === undefined || lon === undefined) {
      return res.status(400).json({ error: 'name, label, lat, lon chahiye' });
    }
    const fav = await Favorite.create({ user: req.userId, name, label, lat, lon });
    res.status(201).json({ favorite: fav });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Ye city pehle se saved hai' });
    }
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const del = await Favorite.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!del) return res.status(404).json({ error: 'City nahi mili' });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: 'Galat id' });
  }
});

module.exports = router;
