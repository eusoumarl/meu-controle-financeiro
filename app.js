(() => {
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = "meuControleFinanceiro.v1";
  const localDateISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  let transactions = loadStoredTransactions();
  let selectedMonth = localDateISO().slice(0, 7);

  const money = n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dateBR = d => new Date(d + "T12:00:00").toLocaleDateString("pt-BR");
  const monthName = m => {
    const [y, mm] = m.split("-");
    return new Date(+y, +mm-1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  };
  const toast = msg => {
    $("toast").textContent = msg;
    $("toast").classList.add("show");
    setTimeout(() => $("toast").classList.remove("show"), 2600);
  };
  function loadStoredTransactions() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter(isValidTransaction) : [];
    } catch { return []; }
  }
  function isValidTransaction(t) {
    return t && typeof t.id === "string" && typeof t.description === "string" &&
      Number.isFinite(Number(t.amount)) && Number(t.amount) > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(t.expense_date || "");
  }
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
      return true;
    } catch (err) {
      console.error(err);
      toast("Não foi possível salvar. O armazenamento do aparelho pode estar cheio.");
      return false;
    }
  }
  function parseAmount(v) {
    const n = Number(String(v).trim().replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : NaN;
  }
  function escapeHTML(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  }
  function monthTransactions() {
    return transactions.filter(t => t.expense_date.startsWith(selectedMonth))
      .sort((a,b) => b.expense_date.localeCompare(a.expense_date) || (b.created_at || "").localeCompare(a.created_at || ""));
  }
  function drawTransactions(items, target) {
    const el = $(target);
    if (!items.length) {
      el.innerHTML = '<div class="empty-state">Nenhuma despesa registrada neste mês.</div>';
      return;
    }
    el.innerHTML = items.map(t => `<article class="transaction">
      <div class="transaction-icon">${escapeHTML((t.category || "O").slice(0,1))}</div>
      <div class="transaction-main"><strong>${escapeHTML(t.description)}</strong><small>${escapeHTML(t.category || "Outros")} · ${dateBR(t.expense_date)} · ${escapeHTML(t.payment_method || "")}</small></div>
      <div class="transaction-amount">${money(t.amount)}<button class="delete-entry" type="button" data-delete="${escapeHTML(t.id)}" aria-label="Excluir ${escapeHTML(t.description)}" title="Excluir lançamento">×</button></div>
    </article>`).join("");
  }
  function render() {
    const items = monthTransactions();
    const total = items.reduce((sum,t) => sum + Number(t.amount), 0);
    const cardItems = items.filter(t => t.payment_method === "Cartão de crédito");
    const card = cardItems.reduce((sum,t) => sum + Number(t.amount), 0);
    $("monthExpenses").textContent = money(total);
    $("cardTotal").textContent = money(card);
    $("otherTotal").textContent = money(total-card);
    $("cardCount").textContent = cardItems.length;
    $("monthLabel").textContent = monthName(selectedMonth);
    drawTransactions(items.slice(0,5), "transactionsList");
    drawTransactions(items, "allTransactions");
    $("monthPicker").value = selectedMonth;
  }
  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportBackup() {
    const backup = { app: "Meu Controle Financeiro", version: 1, exportedAt: new Date().toISOString(), transactions };
    downloadFile(`backup-meu-controle-${localDateISO()}.json`, JSON.stringify(backup, null, 2), "application/json");
    toast("Backup preparado.");
  }
  function exportCSV() {
    const rows = [["Data","Descrição","Categoria","Valor","Origem","Forma de pagamento"], ...monthTransactions().map(t => [t.expense_date,t.description,t.category,String(t.amount).replace(".",","),t.source,t.payment_method])];
    const csv = "\uFEFF" + rows.map(r => r.map(v => '"' + String(v ?? "").replace(/"/g,'""') + '"').join(";")).join("\n");
    downloadFile(`meus-gastos-${selectedMonth}.csv`, csv, "text/csv;charset=utf-8");
  }

  $("monthPicker").value = selectedMonth;
  $("monthPicker").addEventListener("change", e => { if(e.target.value){ selectedMonth=e.target.value; render(); } });
  $("addFab").addEventListener("click", () => {
    $("expenseDate").value = localDateISO();
    $("formError").textContent = "";
    $("expenseForm").reset();
    $("expenseDate").value = localDateISO();
    $("expenseDialog").showModal();
  });
  $("closeDialog").addEventListener("click", () => $("expenseDialog").close());
  $("expenseForm").addEventListener("submit", e => {
    e.preventDefault();
    const amount = parseAmount($("expenseAmount").value);
    if (!Number.isFinite(amount) || amount <= 0) { $("formError").textContent = "Informe um valor válido."; return; }
    const description = $("expenseDescription").value.trim();
    const expenseDate = $("expenseDate").value;
    if (!description || !expenseDate) { $("formError").textContent = "Preencha a descrição e a data."; return; }
    const payload = {
      id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      description, amount, expense_date: expenseDate,
      category: $("expenseCategory").value, source: $("expenseSource").value,
      payment_method: $("expensePayment").value, created_at: new Date().toISOString()
    };
    transactions.push(payload);
    if (!persist()) { transactions = transactions.filter(t => t.id !== payload.id); return; }
    $("expenseForm").reset(); $("expenseDialog").close();
    selectedMonth = expenseDate.slice(0,7); render(); toast("Despesa salva neste aparelho.");
  });
  document.addEventListener("click", e => {
    const btn = e.target.closest("[data-delete]");
    if (!btn) return;
    const id = btn.dataset.delete;
    const item = transactions.find(t => t.id === id);
    if (!item || !confirm(`Excluir o lançamento “${item.description}” de ${money(item.amount)}?`)) return;
    transactions = transactions.filter(t => t.id !== id);
    if (persist()) { render(); toast("Lançamento excluído."); }
  });
  $("seeAllBtn").addEventListener("click", () => { render(); $("historyDialog").showModal(); });
  $("closeHistory").addEventListener("click", () => $("historyDialog").close());
  $("closeSettings").addEventListener("click", () => $("settingsDialog").close());
  document.querySelectorAll(".nav-item").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(x => x.classList.remove("active"));
    b.classList.add("active");
    if (b.dataset.tab === "history") { render(); $("historyDialog").showModal(); }
    if (b.dataset.tab === "settings") $("settingsDialog").showModal();
    if (b.dataset.tab === "home") window.scrollTo({ top:0, behavior:"smooth" });
  }));
  $("exportBtn").addEventListener("click", exportCSV);
  $("backupBtn").addEventListener("click", exportBackup);
  $("restoreInput").addEventListener("change", async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const imported = Array.isArray(parsed) ? parsed : parsed.transactions;
      if (!Array.isArray(imported) || !imported.every(isValidTransaction)) throw new Error("Arquivo inválido");
      if (!confirm(`O backup contém ${imported.length} lançamento(s). A restauração substituirá todos os lançamentos atuais. Deseja continuar?`)) return;
      const previous = transactions;
      transactions = imported;
      if (!persist()) { transactions = previous; return; }
      render(); toast("Backup restaurado com sucesso.");
    } catch (err) {
      console.error(err); alert("Não foi possível restaurar. Selecione um backup JSON válido deste aplicativo.");
    } finally { e.target.value = ""; }
  });
  $("clearDataBtn").addEventListener("click", () => {
    if (!transactions.length) { toast("Não há lançamentos para apagar."); return; }
    if (!confirm("Isso apagará todos os lançamentos salvos neste aparelho. Faça um backup antes, se quiser guardar seus dados. Deseja apagar?")) return;
    transactions = [];
    if (persist()) { render(); toast("Todos os lançamentos foram apagados."); }
  });
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(console.warn);
  }
  render();
})();
