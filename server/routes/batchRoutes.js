import express from 'express';
import Batch from '../models/Batch.js';
import Student from '../models/Student.js';
import authMiddleware from '../middleware/authMiddleware.js';
import requireRole from '../middleware/roleMiddleware.js';

const router = express.Router();

const DEFAULT_BATCHES = [
  ...Array.from({ length: 10 }, (_, idx) => ({
    batchId: `Batch ${idx + 1}`,
    category: 'Backend',
    status: 'Active',
  })),
  { batchId: 'Frontend Batch 1', category: 'Frontend', status: 'Active' },
  { batchId: 'Frontend Batch 2', category: 'Frontend', status: 'Active' },
  { batchId: 'Frontend Batch 3', category: 'Frontend', status: 'Active' },
];

const inferCategoryFromBatchId = (batchId) => {
  const value = String(batchId || '').trim();
  if (/frontend/i.test(value)) return 'Frontend';
  if (/weekend/i.test(value)) return 'Weekend';
  return 'Backend';
};

export const ensureDefaultAndStudentBatches = async () => {
  const seedMap = new Map();

  for (const item of DEFAULT_BATCHES) {
    seedMap.set(item.batchId.toLowerCase(), item);
  }

  // Scan existing student batches so all mapped student batches exist in Batch collection
  const rawBatches = await Student.distinct('batch');
  for (const raw of rawBatches) {
    if (!raw) continue;
    const parts = String(raw)
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    for (const part of parts) {
      const key = part.toLowerCase();
      if (!seedMap.has(key)) {
        seedMap.set(key, {
          batchId: part,
          category: inferCategoryFromBatchId(part),
          status: 'Active',
        });
      }
    }
  }

  let createdCount = 0;
  for (const entry of seedMap.values()) {
    const existing = await Batch.findOne({
      batchId: { $regex: `^${entry.batchId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    }).lean();

    if (!existing) {
      await Batch.create(entry);
      createdCount += 1;
    }
  }

  return createdCount;
};

const buildStudentCountMap = async () => {
  const students = await Student.find(
    { batch: { $exists: true, $ne: '' } },
    { batch: 1 }
  ).lean();

  const counts = new Map();
  for (const student of students) {
    const parts = String(student.batch || '')
      .split(',')
      .map((b) => b.trim())
      .filter(Boolean);
    for (const part of parts) {
      const key = part.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
};

// GET /api/batches
router.get(
  '/',
  authMiddleware,
  requireRole('admin', 'coordinator', 'placement'),
  async (req, res) => {
    try {
      const totalExisting = await Batch.countDocuments();
      if (totalExisting === 0 || req.query.sync === 'true') {
        await ensureDefaultAndStudentBatches();
      }

      const query = {};
      if (req.query.category && req.query.category !== 'All') {
        query.category = req.query.category;
      }
      if (req.query.status && req.query.status !== 'All') {
        query.status = req.query.status;
      }

      const [batches, countMap] = await Promise.all([
        Batch.find(query).lean(),
        buildStudentCountMap(),
      ]);

      const enriched = batches
        .map((b) => ({
          ...b,
          studentCount: countMap.get(String(b.batchId || '').trim().toLowerCase()) || 0,
        }))
        .sort((a, b) =>
          String(a.batchId || '').localeCompare(String(b.batchId || ''), undefined, {
            numeric: true,
            sensitivity: 'base',
          })
        );

      res.json(enriched);
    } catch (error) {
      console.error('Error fetching batches:', error);
      res.status(500).json({ message: 'Failed to load batches', error: error.message });
    }
  }
);

// POST /api/batches/sync - Sync default Batch 1..10, Frontend Batch 1..3 & existing student batches
router.post(
  '/sync',
  authMiddleware,
  requireRole('admin', 'coordinator'),
  async (req, res) => {
    try {
      const createdCount = await ensureDefaultAndStudentBatches();
      const [batches, countMap] = await Promise.all([
        Batch.find({}).lean(),
        buildStudentCountMap(),
      ]);

      const enriched = batches
        .map((b) => ({
          ...b,
          studentCount: countMap.get(String(b.batchId || '').trim().toLowerCase()) || 0,
        }))
        .sort((a, b) =>
          String(a.batchId || '').localeCompare(String(b.batchId || ''), undefined, {
            numeric: true,
            sensitivity: 'base',
          })
        );

      res.json({
        message: createdCount > 0
          ? `Synced ${createdCount} new batch(es) from defaults & student records`
          : 'All existing batches are already synced',
        createdCount,
        batches: enriched,
      });
    } catch (error) {
      console.error('Error syncing batches:', error);
      res.status(500).json({ message: 'Failed to sync batches', error: error.message });
    }
  }
);

// POST /api/batches - Create a new batch
router.post(
  '/',
  authMiddleware,
  requireRole('admin', 'coordinator'),
  async (req, res) => {
    try {
      const batchId = String(req.body.batchId || '').trim();
      const category = req.body.category || 'Backend';
      const status = req.body.status || 'Active';
      const description = String(req.body.description || '').trim();

      if (!batchId) {
        return res.status(400).json({ message: 'Batch ID is required' });
      }
      if (!['Frontend', 'Backend', 'Weekend'].includes(category)) {
        return res.status(400).json({ message: 'Category must be Frontend, Backend, or Weekend' });
      }
      if (!['Active', 'Inactive', 'Completed'].includes(status)) {
        return res.status(400).json({ message: 'Invalid batch status' });
      }

      const duplicate = await Batch.findOne({
        batchId: { $regex: `^${batchId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
      });
      if (duplicate) {
        return res.status(400).json({ message: `Batch "${batchId}" already exists` });
      }

      const created = await Batch.create({ batchId, category, status, description });
      const countMap = await buildStudentCountMap();

      res.status(201).json({
        ...created.toObject(),
        studentCount: countMap.get(batchId.toLowerCase()) || 0,
      });
    } catch (error) {
      console.error('Error creating batch:', error);
      res.status(500).json({ message: 'Failed to create batch', error: error.message });
    }
  }
);

// PUT /api/batches/:id - Update batch
router.put(
  '/:id',
  authMiddleware,
  requireRole('admin', 'coordinator'),
  async (req, res) => {
    try {
      const existing = await Batch.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ message: 'Batch not found' });
      }

      const nextBatchId = req.body.batchId !== undefined ? String(req.body.batchId).trim() : existing.batchId;
      const nextCategory = req.body.category ?? existing.category;
      const nextStatus = req.body.status ?? existing.status;
      const nextDescription = req.body.description !== undefined ? String(req.body.description).trim() : existing.description;

      if (!nextBatchId) {
        return res.status(400).json({ message: 'Batch ID cannot be empty' });
      }
      if (!['Frontend', 'Backend', 'Weekend'].includes(nextCategory)) {
        return res.status(400).json({ message: 'Category must be Frontend, Backend, or Weekend' });
      }
      if (!['Active', 'Inactive', 'Completed'].includes(nextStatus)) {
        return res.status(400).json({ message: 'Invalid batch status' });
      }

      if (nextBatchId.toLowerCase() !== existing.batchId.toLowerCase()) {
        const duplicate = await Batch.findOne({
          _id: { $ne: existing._id },
          batchId: { $regex: `^${nextBatchId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
        });
        if (duplicate) {
          return res.status(400).json({ message: `Batch "${nextBatchId}" already exists` });
        }
      }

      const oldBatchId = existing.batchId;
      existing.batchId = nextBatchId;
      existing.category = nextCategory;
      existing.status = nextStatus;
      existing.description = nextDescription;
      await existing.save();

      // Propagate batchId rename to students mapped to the old batchId
      if (oldBatchId !== nextBatchId) {
        const affected = await Student.find({
          batch: { $regex: oldBatchId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' },
        });
        for (const student of affected) {
          const parts = String(student.batch || '')
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean);
          const updatedParts = parts.map((p) =>
            p.toLowerCase() === oldBatchId.toLowerCase() ? nextBatchId : p
          );
          const nextBatchStr = updatedParts.join(', ');
          if (nextBatchStr !== student.batch) {
            student.batch = nextBatchStr;
            await student.save();
          }
        }
      }

      const countMap = await buildStudentCountMap();
      res.json({
        ...existing.toObject(),
        studentCount: countMap.get(existing.batchId.toLowerCase()) || 0,
      });
    } catch (error) {
      console.error('Error updating batch:', error);
      res.status(500).json({ message: 'Failed to update batch', error: error.message });
    }
  }
);

// DELETE /api/batches/:id - Delete batch
router.delete(
  '/:id',
  authMiddleware,
  requireRole('admin', 'coordinator'),
  async (req, res) => {
    try {
      const deleted = await Batch.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res.status(404).json({ message: 'Batch not found' });
      }
      res.json({ message: 'Batch deleted successfully' });
    } catch (error) {
      console.error('Error deleting batch:', error);
      res.status(500).json({ message: 'Failed to delete batch', error: error.message });
    }
  }
);

export default router;
