import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  Plus,
  Search,
  Edit,
  Trash2,
  RefreshCw,
  X,
  CheckCircle2,
  Users,
  Code2,
  Server,
  CalendarClock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { AppShell, MetricCard, SurfaceCard, StatusBadge } from '../components/AppShell';
import { authHeaders, logout } from '../utils/auth';
import { buildApiUrl } from '../utils/api';

const CATEGORY_OPTIONS = ['Frontend', 'Backend', 'Weekend'];
const STATUS_OPTIONS = ['Active', 'Inactive', 'Completed'];

const CATEGORY_STYLES = {
  Frontend: 'bg-sky-50 text-sky-700 border-sky-200',
  Backend: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Weekend: 'bg-amber-50 text-amber-700 border-amber-200',
};

export default function BatchManagement() {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    batchId: '',
    category: 'Backend',
    status: 'Active',
    description: '',
  });

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchBatches = async () => {
    setLoading(true);
    try {
      const res = await fetch(buildApiUrl('/batches'), {
        headers: { ...authHeaders() },
      });
      if (res.status === 401) {
        logout();
        return;
      }
      if (!res.ok) {
        throw new Error('Failed to load batches');
      }
      const data = await res.json();
      setBatches(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err.message || 'Failed to load batches');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  const handleSyncBatches = async () => {
    setSyncing(true);
    try {
      const res = await fetch(buildApiUrl('/batches/sync'), {
        method: 'POST',
        headers: { ...authHeaders() },
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Sync failed');
      }
      setBatches(Array.isArray(data.batches) ? data.batches : []);
      toast.success(data.message || 'Batches synced');
    } catch (err) {
      toast.error(err.message || 'Failed to sync batches');
    } finally {
      setSyncing(false);
    }
  };

  const openAddModal = () => {
    setEditingBatch(null);
    setFormData({
      batchId: '',
      category: 'Backend',
      status: 'Active',
      description: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (batch) => {
    setEditingBatch(batch);
    setFormData({
      batchId: batch.batchId || '',
      category: batch.category || 'Backend',
      status: batch.status || 'Active',
      description: batch.description || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.batchId.trim()) {
      toast.error('Batch ID is required');
      return;
    }

    setSaving(true);
    try {
      const url = editingBatch
        ? buildApiUrl(`/batches/${editingBatch._id}`)
        : buildApiUrl('/batches');
      const method = editingBatch ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({
          batchId: formData.batchId.trim(),
          category: formData.category,
          status: formData.status,
          description: formData.description.trim(),
        }),
      });

      if (res.status === 401) {
        logout();
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to save batch');
      }

      toast.success(editingBatch ? 'Batch updated successfully' : 'Batch added successfully');
      setIsModalOpen(false);
      await fetchBatches();
    } catch (err) {
      toast.error(err.message || 'Failed to save batch');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusToggle = async (batch) => {
    const nextStatus = batch.status === 'Active' ? 'Inactive' : 'Active';
    try {
      const res = await fetch(buildApiUrl(`/batches/${batch._id}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Failed to update status');
      }
      const updated = await res.json();
      setBatches((prev) => prev.map((b) => (b._id === updated._id ? updated : b)));
      toast.success(`${batch.batchId} marked ${nextStatus}`);
    } catch (err) {
      toast.error(err.message || 'Failed to update status');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(buildApiUrl(`/batches/${deleteTarget._id}`), {
        method: 'DELETE',
        headers: { ...authHeaders() },
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Failed to delete batch');
      }
      toast.success(`Deleted ${deleteTarget.batchId}`);
      setDeleteTarget(null);
      await fetchBatches();
    } catch (err) {
      toast.error(err.message || 'Failed to delete batch');
    } finally {
      setDeleting(false);
    }
  };

  const filteredBatches = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return batches.filter((b) => {
      if (categoryFilter !== 'All' && b.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (!term) return true;
      return (
        String(b.batchId || '').toLowerCase().includes(term) ||
        String(b.category || '').toLowerCase().includes(term) ||
        String(b.status || '').toLowerCase().includes(term) ||
        String(b.description || '').toLowerCase().includes(term)
      );
    });
  }, [batches, searchTerm, categoryFilter, statusFilter]);

  const metrics = useMemo(() => {
    return {
      total: batches.length,
      frontend: batches.filter((b) => b.category === 'Frontend').length,
      backend: batches.filter((b) => b.category === 'Backend').length,
      weekend: batches.filter((b) => b.category === 'Weekend').length,
      active: batches.filter((b) => b.status === 'Active').length,
    };
  }, [batches]);

  return (
    <AppShell
      title="Batch Management"
      subtitle="Create, map, and manage Frontend, Backend, and Weekend batches across all student directories."
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Search by Batch ID, category, status..."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSyncBatches}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
            title="Sync Batch 1-10, Frontend Batch 1-3, and existing student batches"
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync Existing Batches'}
          </button>
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <Plus size={15} />
            Add Batch
          </button>
        </div>
      }
    >
      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <MetricCard
          title="Total Batches"
          value={metrics.total}
          helper="All mapped batches"
          icon={<Layers size={18} />}
        />
        <MetricCard
          title="Frontend"
          value={metrics.frontend}
          helper="Frontend track"
          tone="info"
          icon={<Code2 size={18} />}
        />
        <MetricCard
          title="Backend"
          value={metrics.backend}
          helper="Backend / Regular"
          tone="primary"
          icon={<Server size={18} />}
        />
        <MetricCard
          title="Weekend"
          value={metrics.weekend}
          helper="Weekend batches"
          tone="warning"
          icon={<CalendarClock size={18} />}
        />
        <MetricCard
          title="Active"
          value={metrics.active}
          helper="Currently running"
          tone="success"
          icon={<CheckCircle2 size={18} />}
        />
      </div>

      {/* Filters */}
      <SurfaceCard className="p-4 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by Batch ID or notes..."
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-800 focus:bg-white focus:border-blue-500 outline-none transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Category:</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:border-blue-500 outline-none"
              >
                <option value="All">All Categories</option>
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:border-blue-500 outline-none"
              >
                <option value="All">All Statuses</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus size={15} />
              Add Batch
            </button>
          </div>
        </div>
      </SurfaceCard>

      {/* Batches Table */}
      <SurfaceCard className="overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm font-medium text-slate-500">
            Loading batches...
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="p-12 text-center">
            <Layers size={36} className="mx-auto text-slate-300 mb-3" />
            <p className="text-sm font-semibold text-slate-700">No batches found</p>
            <p className="text-xs text-slate-500 mt-1">
              Click "Add Batch" to create a new batch or "Sync Existing Batches" to map Batch 1–10 and Frontend Batch 1–3.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Batch ID</th>
                  <th className="py-3.5 px-5">Category</th>
                  <th className="py-3.5 px-5">Mapped Students</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5">Notes</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredBatches.map((batch) => (
                  <tr key={batch._id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 font-bold text-slate-900">
                      {batch.batchId}
                    </td>
                    <td className="py-3.5 px-5">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          CATEGORY_STYLES[batch.category] || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {batch.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Users size={14} className="text-slate-400" />
                        {batch.studentCount ?? 0}
                      </span>
                    </td>
                    <td className="py-3.5 px-5">
                      <button
                        onClick={() => handleQuickStatusToggle(batch)}
                        title="Click to toggle Active/Inactive"
                        className="cursor-pointer"
                      >
                        <StatusBadge status={batch.status} />
                      </button>
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-500 max-w-xs truncate">
                      {batch.description || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEditModal(batch)}
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                          title="Edit Batch"
                        >
                          <Edit size={15} />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(batch)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Delete Batch"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Add / Edit Batch Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingBatch ? 'Edit Batch' : 'Add New Batch'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure Batch ID, Category, and Status
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="crm-label">Batch ID *</label>
                <input
                  type="text"
                  required
                  value={formData.batchId}
                  onChange={(e) => setFormData({ ...formData, batchId: e.target.value })}
                  placeholder="e.g. Batch 11, Frontend Batch 4, Weekend 1"
                  className="crm-input"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="crm-label">Batch Category *</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="crm-input font-medium text-slate-700"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="crm-label">Status *</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="crm-input font-medium text-slate-700"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="crm-label">Notes / Schedule (Optional)</label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="e.g. Weekend Sat-Sun 10AM batch"
                  className="crm-input"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingBatch ? 'Save Changes' : 'Create Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm p-6">
            <h3 className="text-base font-bold text-slate-900">Delete Batch</h3>
            <p className="text-xs text-slate-600 mt-2">
              Are you sure you want to delete <span className="font-bold">{deleteTarget.batchId}</span>?
              Existing student records will keep their batch label until reassigned.
            </p>
            <div className="flex items-center justify-end gap-2.5 mt-5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
