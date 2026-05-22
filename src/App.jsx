import React, { useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "retro_gaming_inventory_v1";

const emptyItem = {
  id: "",
  name: "",
  platform: "",
  type: "Jeu",
  condition: "Bon",
  buyPrice: "",
  estimatedValue: "",
  sellPrice: "",
  source: "",
  status: "En stock",
  notes: "",
};

const platforms = ["NES", "SNES", "N64", "GameCube", "Wii", "Wii U", "Switch", "Game Boy", "Game Boy Color", "GBA", "DS", "3DS", "PS1", "PS2", "PS3", "PS4", "PS5", "PSP", "PS Vita", "Xbox", "Xbox 360", "Xbox One", "Xbox Series", "Mega Drive", "Dreamcast", "Autre"];
const types = ["Jeu", "Console", "Accessoire", "Lot", "Guide", "Goodies", "Autre"];
const conditions = ["Non testé", "À réparer", "Usé", "Correct", "Bon", "Très bon", "Complet", "Neuf scellé"];
const statuses = ["En stock", "À tester", "À nettoyer", "En vente", "Réservé", "Vendu"];

function euro(value) {
  const number = Number(value || 0);
  return number.toLocaleString("fr-BE", { style: "currency", currency: "EUR" });
}

function numberValue(value) {
  const n = Number(String(value || "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function toCsv(items) {
  const headers = ["Nom", "Plateforme", "Type", "État", "Achat", "Cote", "Vente", "Source", "Statut", "Notes"];
  const rows = items.map((i) => [i.name, i.platform, i.type, i.condition, i.buyPrice, i.estimatedValue, i.sellPrice, i.source, i.status, i.notes]);
  return [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\n");
}

function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const next = line[i + 1];
    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

export default function RetroGamingInventory() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ ...emptyItem });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Tous");
  const [bulkText, setBulkText] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setItems(JSON.parse(saved));
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addItem = () => {
    if (!form.name.trim()) return;
    const sell = numberValue(form.sellPrice);
    const newItem = {
      ...form,
      id: Date.now().toString() + Math.random().toString(16).slice(2),
      status: sell > 0 ? "Vendu" : form.status,
    };
    setItems((prev) => [newItem, ...prev]);
    setForm({ ...emptyItem });
  };

  const updateItem = (id, key, value) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [key]: value };
        if (key === "sellPrice") updated.status = numberValue(value) > 0 ? "Vendu" : "En stock";
        return updated;
      })
    );
  };

  const deleteItem = (id) => setItems((prev) => prev.filter((i) => i.id !== id));

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const q = search.toLowerCase();
      const matchesSearch = [item.name, item.platform, item.type, item.source, item.notes].join(" ").toLowerCase().includes(q);
      const matchesStatus = statusFilter === "Tous" || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [items, search, statusFilter]);

  const stats = useMemo(() => {
    const sold = items.filter((i) => numberValue(i.sellPrice) > 0);
    const stock = items.filter((i) => numberValue(i.sellPrice) === 0);
    const invested = items.reduce((sum, i) => sum + numberValue(i.buyPrice), 0);
    const revenue = sold.reduce((sum, i) => sum + numberValue(i.sellPrice), 0);
    const netProfit = sold.reduce((sum, i) => sum + numberValue(i.sellPrice) - numberValue(i.buyPrice), 0);
    const stockValue = stock.reduce((sum, i) => sum + numberValue(i.estimatedValue), 0);
    return { sold: sold.length, stock: stock.length, invested, revenue, netProfit, stockValue };
  }, [items]);

  const exportCsv = () => {
    const blob = new Blob([toCsv(items)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "inventaire-retro-gaming.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(String.fromCharCode(10)).filter(Boolean);
    const rows = lines.slice(1).map(parseCsvLine);
    const imported = rows.map((r) => ({
      id: Date.now().toString() + Math.random().toString(16).slice(2),
      name: r[0] || "",
      platform: r[1] || "",
      type: r[2] || "Jeu",
      condition: r[3] || "Bon",
      buyPrice: r[4] || "",
      estimatedValue: r[5] || "",
      sellPrice: r[6] || "",
      source: r[7] || "",
      status: r[8] || (numberValue(r[6]) > 0 ? "Vendu" : "En stock"),
      notes: r[9] || "",
    }));
    setItems((prev) => [...imported, ...prev]);
    event.target.value = "";
  };

  const addBulkItems = () => {
    const lines = bulkText.split(String.fromCharCode(10)).map((l) => l.trim()).filter(Boolean);
    const created = lines.map((line) => {
      const parts = line.split(";").map((p) => p.trim());
      return {
        ...emptyItem,
        id: Date.now().toString() + Math.random().toString(16).slice(2),
        name: parts[0] || "",
        platform: parts[1] || "",
        type: parts[2] || "Jeu",
        buyPrice: parts[3] || "",
        estimatedValue: parts[4] || "",
        sellPrice: parts[5] || "",
        status: numberValue(parts[5]) > 0 ? "Vendu" : "En stock",
        notes: parts[6] || "",
      };
    }).filter((item) => item.name);
    setItems((prev) => [...created, ...prev]);
    setBulkText("");
  };

  const inputStyle = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-400";
  const buttonStyle = "rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold">🎮 Inventaire rétro gaming</h1>
            <p className="text-slate-400 mt-2">Stock, achats, cotes, ventes et bénéfice net automatique.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={exportCsv} className={buttonStyle}>Exporter CSV</button>
            <label className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 cursor-pointer">
              Importer CSV
              <input type="file" accept=".csv" onChange={importCsv} className="hidden" />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
          <Stat title="Bénéfice net" value={euro(stats.netProfit)} />
          <Stat title="Chiffre ventes" value={euro(stats.revenue)} />
          <Stat title="Investi total" value={euro(stats.invested)} />
          <Stat title="Valeur stock" value={euro(stats.stockValue)} />
          <Stat title="Articles stock" value={stats.stock} />
          <Stat title="Articles vendus" value={stats.sold} />
        </div>

        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-6 shadow-xl space-y-4">
          <h2 className="text-xl font-semibold">Ajouter un article</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
            <input className={inputStyle} placeholder="Nom" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className={inputStyle} value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
              <option value="">Plateforme</option>{platforms.map((p) => <option key={p}>{p}</option>)}
            </select>
            <select className={inputStyle} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{types.map((p) => <option key={p}>{p}</option>)}</select>
            <select className={inputStyle} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>{conditions.map((p) => <option key={p}>{p}</option>)}</select>
            <input className={inputStyle} placeholder="Prix achat €" value={form.buyPrice} onChange={(e) => setForm({ ...form, buyPrice: e.target.value })} />
            <input className={inputStyle} placeholder="Cote €" value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: e.target.value })} />
            <input className={inputStyle} placeholder="Prix vente €" value={form.sellPrice} onChange={(e) => setForm({ ...form, sellPrice: e.target.value })} />
            <input className={inputStyle} placeholder="Source achat" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
            <select className={inputStyle} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{statuses.map((p) => <option key={p}>{p}</option>)}</select>
            <input className={`${inputStyle} xl:col-span-2`} placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <button onClick={addItem} className={buttonStyle}>+ Ajouter</button>
          </div>
        </section>

        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-6 shadow-xl space-y-4">
          <h2 className="text-xl font-semibold">Ajout en masse</h2>
          <p className="text-sm text-slate-400">Format : Nom ; Plateforme ; Type ; Achat ; Cote ; Vente ; Notes</p>
          <textarea
            className={`${inputStyle} min-h-32`}
            placeholder={`Mario Kart DS ; DS ; Jeu ; 8 ; 20 ; ; bon état
PS2 Slim ; PS2 ; Console ; 25 ; 60 ; ; avec câbles`}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
          />
          <button onClick={addBulkItems} className={buttonStyle}>Ajouter la liste</button>
        </section>

        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-6 shadow-xl space-y-4">
          <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
            <h2 className="text-xl font-semibold">Inventaire</h2>
            <div className="flex gap-2">
              <input className={inputStyle} placeholder="Rechercher..." value={search} onChange={(e) => setSearch(e.target.value)} />
              <select className={inputStyle} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option>Tous</option>{statuses.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="text-left p-2">Nom</th><th className="text-left p-2">Plateforme</th><th className="text-left p-2">Type</th><th className="text-left p-2">État</th><th className="text-right p-2">Achat</th><th className="text-right p-2">Cote</th><th className="text-right p-2">Vente</th><th className="text-right p-2">Bénéfice</th><th className="text-left p-2">Statut</th><th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => {
                  const profit = numberValue(item.sellPrice) > 0 ? numberValue(item.sellPrice) - numberValue(item.buyPrice) : "";
                  return (
                    <tr key={item.id} className="border-b border-slate-800 hover:bg-slate-800/50">
                      <td className="p-2"><input value={item.name} onChange={(e) => updateItem(item.id, "name", e.target.value)} className={`${inputStyle} min-w-48`} /></td>
                      <td className="p-2"><input value={item.platform} onChange={(e) => updateItem(item.id, "platform", e.target.value)} className={`${inputStyle} min-w-28`} /></td>
                      <td className="p-2"><input value={item.type} onChange={(e) => updateItem(item.id, "type", e.target.value)} className={`${inputStyle} min-w-24`} /></td>
                      <td className="p-2"><input value={item.condition} onChange={(e) => updateItem(item.id, "condition", e.target.value)} className={`${inputStyle} min-w-28`} /></td>
                      <td className="p-2"><input value={item.buyPrice} onChange={(e) => updateItem(item.id, "buyPrice", e.target.value)} className={`${inputStyle} w-24 text-right`} /></td>
                      <td className="p-2"><input value={item.estimatedValue} onChange={(e) => updateItem(item.id, "estimatedValue", e.target.value)} className={`${inputStyle} w-24 text-right`} /></td>
                      <td className="p-2"><input value={item.sellPrice} onChange={(e) => updateItem(item.id, "sellPrice", e.target.value)} className={`${inputStyle} w-24 text-right`} /></td>
                      <td className="p-2 text-right font-semibold">{profit === "" ? "—" : euro(profit)}</td>
                      <td className="p-2"><span className="px-3 py-1 rounded-full bg-slate-800 text-xs">{item.status}</span></td>
                      <td className="p-2 text-right"><button onClick={() => deleteItem(item.id)} className="rounded-lg bg-red-900/50 px-3 py-2 hover:bg-red-800">Suppr.</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredItems.length === 0 && <p className="text-center text-slate-500 py-8">Aucun article pour l’instant.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ title, value }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-lg p-4">
      <p className="text-slate-400 text-sm">{title}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
    </div>
  );
}
