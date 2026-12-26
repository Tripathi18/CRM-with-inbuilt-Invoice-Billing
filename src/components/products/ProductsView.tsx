import React, { useState } from 'react';
import {
  Check,
  Globe,
  Monitor,
  Pencil,
  Repeat,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatCurrency } from '../../domain/calculations';
import { GST_RATE_PRESETS } from '../../domain/constants';
import type { ProductPlan, SaaSProduct } from '../../domain/types';
import { useApp } from '../../store/AppContext';
import {
  FieldLabel,
  Modal,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

export const ProductsView: React.FC = () => {
  const { db, updateProductPlan, setActiveNav } = useApp();
  const [editing, setEditing] = useState<{ product: SaaSProduct; plan: ProductPlan } | null>(null);
  const [draftPlan, setDraftPlan] = useState<ProductPlan | null>(null);

  const openEdit = (product: SaaSProduct, plan: ProductPlan) => {
    setEditing({ product, plan });
    setDraftPlan({ ...plan, features: [...plan.features] });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !draftPlan) return;
    updateProductPlan(editing.product.id, draftPlan);
    setEditing(null);
    setDraftPlan(null);
  };

  return (
    <div className="animate-fade-in space-y-8">
      {db.products.map((product) => {
        const isVakxo = product.code === 'vakxo';
        const subCount = db.subscriptions.filter(
          (s) => s.productId === product.id && s.status === 'active',
        ).length;

        return (
          <section
            key={product.id}
            className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-[#0E1424]"
          >
            {/* Product Header Banner */}
            <div
              className={`flex flex-col justify-between gap-4 border-b border-slate-100 p-6 sm:flex-row sm:items-center dark:border-slate-800 ${
                isVakxo
                  ? 'bg-gradient-to-r from-violet-50/90 via-indigo-50/50 to-transparent dark:from-violet-950/35 dark:via-indigo-950/20'
                  : 'bg-gradient-to-r from-orange-50/90 via-amber-50/50 to-transparent dark:from-orange-950/35 dark:via-amber-950/20'
              }`}
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg ${
                    isVakxo
                      ? 'bg-gradient-to-br from-violet-600 to-indigo-600 shadow-violet-600/25'
                      : 'bg-gradient-to-br from-orange-500 to-rose-500 shadow-orange-500/25'
                  }`}
                >
                  {isVakxo ? <Monitor className="h-6 w-6" /> : <Smartphone className="h-6 w-6" />}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                      {product.name}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        isVakxo
                          ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300'
                          : 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                      }`}
                    >
                      {product.platform}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <Globe className="h-3 w-3" />
                      {product.channelLabel}
                    </span>
                  </div>
                  <p className="mt-1 max-w-2xl text-xs text-slate-600 dark:text-slate-300">
                    {product.description}
                  </p>
                  <p className="mt-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                    SAC: <strong>{product.hsnSac}</strong> · Active Subscribers:{' '}
                    <strong className="text-slate-900 dark:text-white">{subCount}</strong> · Auto-Email
                    on Purchase: <strong className="text-emerald-600 dark:text-emerald-400">Enabled</strong>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveNav('subscriptions')}
                  className={secondaryBtnCls}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  Subscribers
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNav('automations')}
                  className={primaryBtnCls}
                >
                  <Zap className="h-3.5 w-3.5" />
                  Test Auto-Invoice
                </button>
              </div>
            </div>

            {/* Pricing Plans Grid */}
            <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-3">
              {product.plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`relative flex flex-col justify-between rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:shadow-md ${
                    plan.badge
                      ? isVakxo
                        ? 'border-violet-300 bg-violet-50/25 ring-1 ring-violet-200 dark:border-violet-800 dark:bg-violet-950/20 dark:ring-violet-900/50'
                        : 'border-orange-300 bg-orange-50/25 ring-1 ring-orange-200 dark:border-orange-800 dark:bg-orange-950/20 dark:ring-orange-900/50'
                      : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/40'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {plan.name}
                        </h3>
                        <p className="text-[11px] font-medium capitalize text-slate-500 dark:text-slate-400">
                          Billed {plan.billingCycle} · {plan.gstRate}% GST
                        </p>
                      </div>
                      {plan.badge && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                            isVakxo ? 'bg-violet-600' : 'bg-orange-500'
                          }`}
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          {plan.badge}
                        </span>
                      )}
                    </div>

                    <div className="mt-4">
                      <span className="tabular-nums text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                        {formatCurrency(plan.priceInr, 'INR').replace('.00', '')}
                      </span>
                      <span className="ml-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                        / {plan.billingCycle === 'yearly' ? 'yr' : 'mo'}
                      </span>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        International: {formatCurrency(plan.priceUsd, 'USD')} (0% Export GST)
                      </p>
                    </div>

                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                        >
                          <Check
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              isVakxo ? 'text-violet-600 dark:text-violet-400' : 'text-orange-500 dark:text-orange-400'
                            }`}
                          />
                          {feat}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => openEdit(product, plan)}
                      className={`${secondaryBtnCls} flex-1`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Plan
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      {/* Edit Plan Modal */}
      <Modal
        open={Boolean(editing && draftPlan)}
        onClose={() => {
          setEditing(null);
          setDraftPlan(null);
        }}
        title={`Edit Plan · ${editing?.product.name}`}
        subtitle="Changes apply to all future subscription invoices automatically."
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setDraftPlan(null);
              }}
              className={secondaryBtnCls}
            >
              Cancel
            </button>
            <button type="submit" form="edit-plan-form" className={primaryBtnCls}>
              Save Plan
            </button>
          </>
        }
      >
        {draftPlan && (
          <form id="edit-plan-form" onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <FieldLabel required>Plan Name</FieldLabel>
                <input
                  required
                  value={draftPlan.name}
                  onChange={(e) => setDraftPlan({ ...draftPlan, name: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <FieldLabel>Billing Cycle</FieldLabel>
                <select
                  value={draftPlan.billingCycle}
                  onChange={(e) =>
                    setDraftPlan({
                      ...draftPlan,
                      billingCycle: e.target.value as 'monthly' | 'yearly',
                    })
                  }
                  className={selectCls}
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div>
                <FieldLabel required>India Price (INR, Incl. GST)</FieldLabel>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={draftPlan.priceInr}
                  onChange={(e) =>
                    setDraftPlan({ ...draftPlan, priceInr: Number(e.target.value) || 0 })
                  }
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <FieldLabel required>Global Price (USD)</FieldLabel>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draftPlan.priceUsd}
                  onChange={(e) =>
                    setDraftPlan({ ...draftPlan, priceUsd: Number(e.target.value) || 0 })
                  }
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <FieldLabel>Domestic GST Rate</FieldLabel>
                <select
                  value={draftPlan.gstRate}
                  onChange={(e) => setDraftPlan({ ...draftPlan, gstRate: Number(e.target.value) })}
                  className={selectCls}
                >
                  {GST_RATE_PRESETS.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel hint="Optional">Badge Label</FieldLabel>
                <input
                  value={draftPlan.badge || ''}
                  onChange={(e) => setDraftPlan({ ...draftPlan, badge: e.target.value })}
                  placeholder="Popular"
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <FieldLabel hint="One feature per line">Included Features</FieldLabel>
              <textarea
                rows={4}
                value={draftPlan.features.join('\n')}
                onChange={(e) =>
                  setDraftPlan({
                    ...draftPlan,
                    features: e.target.value.split('\n').filter(Boolean),
                  })
                }
                className={inputCls}
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
