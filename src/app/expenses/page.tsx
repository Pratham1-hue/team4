"use client";

import { useState, useMemo } from "react";
import {
  Plus,
  ArrowRightLeft,
  Receipt,
  Send,
  Coins,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { Button, Input, Select, Badge, Modal } from "@/components/ui";
import { useLocalList } from "@/lib/use-local-list";
import { CURRENCIES, settle } from "@/lib/expenses";
import { Trash2 } from "lucide-react";
import { localDate, uid } from "@/lib/utils";

interface Expense {
  id: string;
  title: string;
  amount: number;
  currency: string;
  category: "Food" | "Transport" | "Stay" | "Activities" | "Other";
  paidBy: string; // Member name
  splitWith: string[]; // Member names
  date: string;
}

const INITIAL_EXPENSES: Expense[] = [
  {
    id: "exp-1",
    title: "Dinner at 1135 AD Amber Fort",
    amount: 6800,
    currency: "INR",
    category: "Food",
    paidBy: "Pratham",
    splitWith: ["Pratham", "Aarav", "Ananya", "Kabir"],
    date: "2026-10-24",
  },
  {
    id: "exp-2",
    title: "Innova Crysta Airport & Sightseeing Cab",
    amount: 4500,
    currency: "INR",
    category: "Transport",
    paidBy: "Aarav",
    splitWith: ["Pratham", "Aarav", "Ananya", "Kabir"],
    date: "2026-10-24",
  },
  {
    id: "exp-3",
    title: "City Palace Composite Tickets",
    amount: 2800,
    currency: "INR",
    category: "Activities",
    paidBy: "Ananya",
    splitWith: ["Pratham", "Aarav", "Ananya", "Kabir"],
    date: "2026-10-25",
  },
  {
    id: "exp-4",
    title: "Blue Pottery Souvenirs & Spices",
    amount: 3200,
    currency: "INR",
    category: "Other",
    paidBy: "Kabir",
    splitWith: ["Kabir", "Pratham"],
    date: "2026-10-25",
  },
];

const GROUP_MEMBERS = ["Pratham", "Aarav", "Ananya", "Kabir"];

export default function ExpensesPage() {
  const hydrated = useApp((s) => s.hydrated);
  return hydrated ? <ExpenseLedger /> : null;
}

function ExpenseLedger() {
  const { toast } = useApp();
  const [expenses, setExpenses] = useLocalList("yatri_expenses_v1", INITIAL_EXPENSES, (e) =>
    CURRENCIES.includes(e.currency) && GROUP_MEMBERS.includes(e.paidBy) && Number.isFinite(e.amount) &&
    e.amount > 0 && Array.isArray(e.splitWith) && !!e.splitWith.length &&
    new Set(e.splitWith).size === e.splitWith.length && e.splitWith.every((m) => GROUP_MEMBERS.includes(m))
  );
  const [modalOpen, setModalOpen] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [category, setCategory] = useState<Expense["category"]>("Food");
  const [paidBy, setPaidBy] = useState("Pratham");
  const [splitWith, setSplitWith] = useState<string[]>(GROUP_MEMBERS);

  const ledger = useMemo(() => expenses.filter((e) => e.currency === currency), [expenses, currency]);
  const { totalSpend, balances, settlementTransfers, direct } = useMemo(() => settle(ledger, GROUP_MEMBERS), [ledger]);
  const money = new Intl.NumberFormat("en-IN", { style: "currency", currency }).format;

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !amount || !splitWith.length) return;

    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num < 0.01 || num > 1_000_000_000) return;

    const newExp: Expense = {
      id: uid("exp"),
      title: title.trim(),
      amount: num,
      currency,
      category,
      paidBy,
      splitWith,
      date: localDate(),
    };

    setExpenses([newExp, ...expenses]);
    toast("Expense added", `Logged ${title} for ${money(num)}`, "success");
    setModalOpen(false);
    setTitle("");
    setAmount("");
    setSplitWith(GROUP_MEMBERS);
  };

  const handleShareSummary = async () => {
    const text = `*Yatri Expense Settlement Summary*\nTotal Spend: ${money(totalSpend)}\n\nSettlement Plan:\n${settlementTransfers
      .map((t) => `• ${t.from} pays ${t.to}: ${money(t.amount)}`)
      .join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast("Could not copy", "Please allow clipboard access and try again.", "error");
      return;
    }
    toast("Copied to clipboard", "Ready to paste in WhatsApp group!", "success");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-fg shadow-md">
              <Coins size={22} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-fg">
                  Group Expense & Split Engine
                </h1>
                <Badge variant="green" className="text-[10px]">
                  Debt Simplification Active
                </Badge>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Each currency has a separate balance and settlement summary.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Ledger currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((code) => <option key={code}>{code}</option>)}
          </Select>
          <Button variant="outline" size="sm" onClick={handleShareSummary}>
            <Send size={14} />
            <span>Copy WhatsApp Summary</span>
          </Button>

          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus size={15} />
            <span>Add Expense</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Total Group Spend</p>
          <p className="mt-2 text-3xl font-black text-fg">{money(totalSpend)}</p>
          <p className="mt-1 text-xs text-muted">{ledger.length} expenses logged</p>
        </div>

        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Your Net Balance (Pratham)</p>
          <p
            className={`mt-2 text-3xl font-black ${
              balances["Pratham"] >= 0 ? "text-emerald-500" : "text-danger"
            }`}
          >
            {balances["Pratham"] >= 0 ? "+" : ""}
            {money(balances["Pratham"] || 0)}
          </p>
          <p className="mt-1 text-xs text-muted">
            {balances["Pratham"] >= 0 ? "You will receive overall" : "You owe to the group"}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Optimal Transfers</p>
          <p className="mt-2 text-3xl font-black text-accent">{settlementTransfers.length}</p>
          <p className="mt-1 text-xs text-muted">Simplified from {direct} direct debts</p>
        </div>
      </div>

      {/* Settlement Transfers (Who pays Whom) */}
      <div className="mt-6 rounded-3xl border border-line bg-card p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent-soft text-accent">
              <ArrowRightLeft size={16} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-fg">Smart Settlement Plan</h2>
              <p className="text-xs text-muted">
                Minimal transactions required to settle all group debts cleanly
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {!settlementTransfers.length && <p className="text-sm text-muted">All settled in {currency}.</p>}
          {settlementTransfers.map((transfer, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-2xl border border-line/80 bg-card2/60 p-4"
            >
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-accent-fg font-bold text-xs">
                  {transfer.from[0]}
                </span>
                <div>
                  <p className="text-xs font-bold text-fg">
                    {transfer.from} <span className="text-muted font-normal">pays</span> {transfer.to}
                  </p>
                  <p className="text-[11px] text-muted">Direct UPI / Bank Transfer</p>
                </div>
              </div>
              <span className="text-sm font-extrabold text-accent">
                {money(transfer.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Expenses List */}
      <div className="mt-6 rounded-3xl border border-line bg-card p-6 shadow-sm">
        <h2 className="text-sm font-bold text-fg mb-4">Recent Expenses</h2>
        <div className="space-y-2.5">
          {ledger.map((exp) => (
            <div
              key={exp.id}
              className="flex items-center justify-between rounded-2xl border border-line/70 bg-card p-3.5 hover:border-accent/40 transition-colors text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-card2 text-muted font-bold">
                  <Receipt size={16} />
                </span>
                <div>
                  <p className="font-bold text-fg">{exp.title}</p>
                  <p className="text-[11px] text-muted">
                    Paid by <strong className="text-fg">{exp.paidBy}</strong> · Split among{" "}
                    {exp.splitWith.join(", ")}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="font-extrabold text-sm text-fg">
                  {money(exp.amount)}
                </span>
                <p className="text-[10px] text-muted">{exp.date}</p>
                <button type="button" aria-label={`Delete ${exp.title}`} className="p-1 text-muted hover:text-danger"
                  onClick={() => {
                    if (window.confirm(`Delete ${exp.title}?`)) setExpenses(expenses.filter((e) => e.id !== exp.id));
                  }}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Expense Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Group Expense" size="md">
        <form onSubmit={handleAddExpense} className="space-y-4 pt-2">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted mb-1 block">
              What was it for? *
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dinner, Fuel, Entry Tickets"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Amount ({currency}) *
              </label>
              <Input
                type="number" min="0.01" max="1000000000" step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Category
              </label>
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as Expense["category"])}
              >
                <option value="Food">Food & Dining</option>
                <option value="Transport">Transport & Cabs</option>
                <option value="Stay">Hotel & Stays</option>
                <option value="Activities">Activities & Tickets</option>
                <option value="Other">Shopping & Other</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Paid By
              </label>
              <Select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                {GROUP_MEMBERS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Split With
              </label>
              {GROUP_MEMBERS.map((member) => (
                <label key={member} className="flex gap-2 py-1 text-xs">
                  <input type="checkbox" checked={splitWith.includes(member)}
                    onChange={() => setSplitWith((current) => current.includes(member)
                      ? current.filter((m) => m !== member) : [...current, member])} />
                  {member}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!splitWith.length || !title.trim()}>
              Save Expense
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
