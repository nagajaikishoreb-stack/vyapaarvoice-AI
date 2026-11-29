import React, { useMemo, useState } from 'react';
import { AlertTriangle, Minus, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  InventoryCategory,
  InventoryItem,
  LanguageMode,
} from '../types/business';
import { getCopy } from '../utils/i18n';
import { formatINR, validateInventoryInput } from '../utils/ledger';

interface InventoryViewProps {
  language: LanguageMode;
  inventory: InventoryItem[];
  defaultThreshold: number;
  onAddItem: (input: {
    name: string;
    category: InventoryCategory;
    quantity: number;
    unit: string;
    unitPrice: number;
    reorderLevel: number;
  }) => Promise<void>;
  onAdjustQuantity: (itemId: string, delta: number) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

const INV_CATEGORIES: { value: InventoryCategory; label: string }[] = [
  { value: 'grains', label: 'Rice & Grains' },
  { value: 'spices', label: 'Oils & Spices' },
  { value: 'snacks', label: 'Biscuits & Snacks' },
  { value: 'beverages', label: 'Tea & Beverages' },
  { value: 'dairy', label: 'Dairy & Milk' },
  { value: 'personal_care', label: 'Personal Care' },
  { value: 'other', label: 'Other Kirana' },
];

export const InventoryView: React.FC<InventoryViewProps> = ({
  language,
  inventory,
  defaultThreshold,
  onAddItem,
  onAdjustQuantity,
  onDeleteItem,
}) => {
  const t = getCopy(language);
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('grains');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('kg');
  const [unitPrice, setUnitPrice] = useState('');
  const [reorderLevel, setReorderLevel] = useState(String(defaultThreshold));
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (onlyLowStock && item.quantity > item.reorderLevel) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [inventory, search, onlyLowStock]);

  const totalStockValue = useMemo(
    () => inventory.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0),
    [inventory]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(quantity);
    const priceNum = Number(unitPrice);
    const reorderNum = Number(reorderLevel);
    const err = validateInventoryInput({
      name,
      quantity: qtyNum,
      unit,
      unitPrice: priceNum,
      reorderLevel: reorderNum,
    });
    if (err) {
      setFormError(err);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onAddItem({
        name: name.trim(),
        category,
        quantity: qtyNum,
        unit: unit.trim(),
        unitPrice: priceNum,
        reorderLevel: reorderNum,
      });
      setName('');
      setQuantity('');
      setUnitPrice('');
      setShowForm(false);
    } catch (submitErr) {
      setFormError(
        submitErr instanceof Error ? submitErr.message : 'Failed to save item.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
            {t.nav.inventory} Management
          </h1>
          <p className="text-sm text-slate-600 tabular-nums">
            {inventory.length} items stocked · Estimated value {formatINR(totalStockValue)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? t.actions.cancel : t.actions.addItem}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-display font-semibold text-slate-900">
            Add or Restock Inventory Item
          </h2>

          {formError && (
            <div role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="inv-name" className="block text-xs font-medium text-slate-600 mb-1">
                Item Name *
              </label>
              <input
                id="inv-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Basmati Rice / బియ్యం"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="inv-cat" className="block text-xs font-medium text-slate-600 mb-1">
                Category
              </label>
              <select
                id="inv-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {INV_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="inv-qty" className="block text-xs font-medium text-slate-600 mb-1">
                  Quantity *
                </label>
                <input
                  id="inv-qty"
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="25"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="inv-unit" className="block text-xs font-medium text-slate-600 mb-1">
                  Unit *
                </label>
                <input
                  id="inv-unit"
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="kg / packets"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="inv-price" className="block text-xs font-medium text-slate-600 mb-1">
                Unit Price (₹) *
              </label>
              <input
                id="inv-price"
                type="number"
                min="0"
                step="any"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="60"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="inv-reorder" className="block text-xs font-medium text-slate-600 mb-1">
                Low Stock Alert Threshold
              </label>
              <input
                id="inv-reorder"
                type="number"
                min="0"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : 'Save Stock Item'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rice, dal, biscuits, or Telugu item…"
            aria-label="Search inventory"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setOnlyLowStock(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              !onlyLowStock ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            All Items
          </button>
          <button
            type="button"
            onClick={() => setOnlyLowStock(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              onlyLowStock ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            Low Stock Only
          </button>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm text-slate-600">No inventory items match your filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Item Name</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Stock Level</th>
                  <th className="py-3 px-4 text-right">Quick Adjust</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredItems.map((item) => {
                  const isLow = item.quantity <= item.reorderLevel;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500 capitalize">
                          {item.category.replace('_', ' ')} · Alert ≤ {item.reorderLevel} {item.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-sm text-slate-700 tabular-nums whitespace-nowrap">
                        {formatINR(item.unitPrice)} / {item.unit}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                          {isLow && <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
                          <span className={isLow ? 'text-amber-700' : 'text-emerald-700'}>
                            {item.quantity} {item.unit}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {isLow ? 'Low Stock — Reorder Soon' : 'In Stock'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void onAdjustQuantity(item.id, -1)}
                            aria-label={`Decrease ${item.name} stock by 1`}
                            className="w-8 h-8 rounded-lg border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onAdjustQuantity(item.id, 1)}
                            aria-label={`Increase ${item.name} stock by 1`}
                            className="w-8 h-8 rounded-lg border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onAdjustQuantity(item.id, 5)}
                            aria-label={`Add 5 ${item.unit} to ${item.name}`}
                            className="px-2.5 h-8 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-mono font-medium text-emerald-800 hover:bg-emerald-100"
                          >
                            +5
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteItem(item.id)}
                          aria-label={`Delete inventory item ${item.name}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
