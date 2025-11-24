import React, { useMemo, useState, useRef, useEffect } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  ReferenceLine
} from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

// =====================================
// Utils
// =====================================
const brl = (n) => (Number.isFinite(n) ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "-");
const pct = (n, d = 1) => `${(n ?? 0).toFixed(d)}%`;
const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const fullMonthNames = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const recurrenceSteps = { Mensal: 1, Bimestral: 2, Trimestral: 3, Quadrimestral: 4, Semestral: 6, Anual: 12 };
const agentCategories = ["Habitação", "Mercado", "Lazer/Restaurante", "Transporte", "Investimentos", "Saúde", "Outros"];
const buildDefaultSpreadsheet = () => {
  const sheet = {};
  agentCategories.forEach((cat) => {
    sheet[cat] = Array(12).fill("");
  });
  return sheet;
};
const monthAliasMap = (() => {
  const map = {};
  fullMonthNames.forEach((name, idx) => { map[name.toLowerCase()] = idx + 1; });
  monthNames.forEach((name, idx) => { map[name.toLowerCase()] = idx + 1; });
  ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"].forEach((name, idx) => { map[name] = idx + 1; });
  return map;
})();

const themeConfigs = {
  dark: { pageBg: "#09090b", text: "#f5f5f5", cardBg: "#18181b", cardBorder: "#27272a", inputBg: "#27272a", buttonBg: "#27272a", buttonText: "#f5f5f5", accent: "#14b8a6", accentText: "#041b15", chipBg: "#1f2937", muted: "#a1a1aa" },
  light: { pageBg: "#f8fafc", text: "#0f172a", cardBg: "#ffffff", cardBorder: "#e2e8f0", inputBg: "#f1f5f9", buttonBg: "#e2e8f0", buttonText: "#0f172a", accent: "#0284c7", accentText: "#f8fafc", chipBg: "#e2e8f0", muted: "#475569" },
  azul: { pageBg: "#0f172a", text: "#e0f2fe", cardBg: "#132840", cardBorder: "#1f3b5c", inputBg: "#1b3552", buttonBg: "#1b3552", buttonText: "#e0f2fe", accent: "#38bdf8", accentText: "#082f49", chipBg: "#1e3a5f", muted: "#93c5fd" },
};

const themeStyles = `
[data-theme] {
  background-color: var(--page-bg);
  color: var(--text-color);
}
[data-theme] .themed-card {
  background-color: var(--card-bg) !important;
  color: var(--text-color);
  border-color: var(--card-border) !important;
}
[data-theme] .themed-input {
  background-color: var(--input-bg) !important;
  color: var(--text-color);
  border-color: var(--card-border) !important;
}
[data-theme] .themed-button {
  background-color: var(--button-bg) !important;
  color: var(--button-text) !important;
  border-color: var(--card-border) !important;
  transition: all 0.2s ease;
}
[data-theme] .themed-button.accent {
  background-color: var(--accent) !important;
  color: var(--accent-text) !important;
  border-color: var(--accent) !important;
}
[data-theme] .themed-button:hover,
[data-theme] .themed-tab:hover {
  filter: brightness(1.05);
}
[data-theme] .themed-tab {
  background-color: var(--chip-bg) !important;
  border-color: var(--card-border) !important;
  color: var(--text-color) !important;
  transition: all 0.2s ease;
}
[data-theme] .themed-tab.active {
  background-color: var(--accent) !important;
  border-color: var(--accent) !important;
  color: var(--accent-text) !important;
}
[data-theme] .themed-chip {
  background-color: var(--chip-bg) !important;
  color: var(--text-color);
  border-color: var(--card-border) !important;
}
[data-theme] .text-neutral-300,
[data-theme] .text-neutral-400,
[data-theme] .text-neutral-500 {
  color: var(--muted) !important;
}
[data-theme] .border-neutral-800 {
  border-color: var(--card-border) !important;
}
`;

// =====================================
// Financiamento: SAC / PRICE
// =====================================
function scheduleSAC({ principal, annualRate, months, extraMonthly = 0, extraAnnual = 0 }) {
  const i = annualRate / 12;
  const amort = principal / months;
  let saldo = principal;
  const rows = [];
  for (let m = 1; m <= months && saldo > 0; m++) {
    const juros = saldo * i;
    let parcela = amort + juros;
    let amortTotal = amort;
    if (extraMonthly > 0) { amortTotal += extraMonthly; parcela += extraMonthly; }
    if (extraAnnual > 0 && m % 12 === 0) { amortTotal += extraAnnual; parcela += extraAnnual; }
    saldo = Math.max(0, saldo - amortTotal);
    rows.push({ mes: m, amort: amortTotal, juros, parcela, saldo });
    if (saldo <= 0) break;
  }
  return rows;
}

function schedulePRICE({ principal, annualRate, months, extraMonthly = 0, extraAnnual = 0 }) {
  const i = annualRate / 12;
  const pmt = principal * (i / (1 - Math.pow(1 + i, -months)));
  let saldo = principal;
  const rows = [];
  let m = 0;
  while (saldo > 0 && m < months + 600) {
    m += 1;
    const juros = saldo * i;
    let amortBase = pmt - juros;
    let amortTotal = amortBase;
    let parcela = pmt;
    if (extraMonthly > 0) { amortTotal += extraMonthly; parcela += extraMonthly; }
    if (extraAnnual > 0 && m % 12 === 0) { amortTotal += extraAnnual; parcela += extraAnnual; }
    saldo = Math.max(0, saldo - amortTotal);
    rows.push({ mes: m, amort: amortTotal, juros, parcela, saldo });
    if (saldo <= 0) break;
  }
  return rows;
}

function buildSchedule({ method, principal, annualRate, months, extraMonthly, extraAnnual }) {
  return method === "PRICE"
    ? schedulePRICE({ principal, annualRate, months, extraMonthly, extraAnnual })
    : scheduleSAC({ principal, annualRate, months, extraMonthly, extraAnnual });
}

// =====================================
// IA local (heurística) + motor reverso
// =====================================
function localInsights({ rendaBrutaMensal, primeiraParcela, totalMensalMin, totalMensalMax, entradaNecessaria, caixaAtual, poupancaMensal, custosIniciais }) {
  const dti = primeiraParcela / Math.max(1, rendaBrutaMensal);
  const caixaTotalNecessario = entradaNecessaria + custosIniciais;
  const gap = Math.max(0, caixaTotalNecessario - (caixaAtual || 0));
  const mesesParaJuntar = poupancaMensal > 0 ? Math.ceil(gap / poupancaMensal) : Infinity;
  const flags = [];
  if (dti > 0.3) flags.push("Parcela supera 30% da renda bruta (limite bancário típico)");
  if (totalMensalMax > rendaBrutaMensal * 0.5) flags.push("Custo mensal total acima de 50% da renda — conforto comprometido");
  if (gap > 0) flags.push(`Faltam ${brl(gap)} para entrada + ITBI/cartório`);
  const dicas = [];
  if (dti > 0.3) dicas.push("Aumente a entrada, alongue o prazo ou busque taxa menor");
  if (gap > 0 && Number.isFinite(mesesParaJuntar)) dicas.push(`Reserve ${brl(poupancaMensal)} por ${mesesParaJuntar} mês(es) para fechar o caixa inicial`);
  if (totalMensalMax - totalMensalMin > 300) dicas.push("Negocie condomínio/serviços do prédio; alto impacto no TCO mensal");
  return { dti, caixaTotalNecessario, gap, mesesParaJuntar, flags, dicas };
}

function reverseSalaryNeeded({
  primeiraParcela,
  condo,
  iptu,
  utilities,
  lifestyleTotal,
  descontosPct = 22, // % típico de descontos (INSS/IR/plano)
}) {
  const netFactor = Math.max(0, 1 - descontosPct / 100); // ~0.78
  const custosTotais = primeiraParcela + condo + iptu + utilities + lifestyleTotal;
  // Busca binária por renda bruta onde: parcela <= 30% da renda e renda líquida cobre custos
  let lo = 1000, hi = 100000; // limites gerais
  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    const rendaLiquida = mid * netFactor;
    const okDTI = primeiraParcela <= 0.30 * mid;
    const okFolga = rendaLiquida - custosTotais >= 0;
    if (okDTI && okFolga) hi = mid; else lo = mid;
  }
  return Math.round(hi);
}

const normalizeNumber = (value) => {
  if (value === undefined || value === null) return NaN;
  return parseFloat(String(value).replace(/\s/g, "").replace(/\./g, "").replace(",", "."));
};

const detectCategoryInText = (text) => {
  const lower = text.toLowerCase();
  return agentCategories.find((cat) => lower.includes(cat.toLowerCase())) || null;
};

const findNumberByLabels = (text, labels) => {
  for (const label of labels) {
    const regex = new RegExp(`${label}\\s*[:=]?\\s*(-?\\d[\\d.,]*)`, "i");
    const match = text.match(regex);
    if (match) return normalizeNumber(match[1]);
  }
  return null;
};

const findFirstNumber = (text) => {
  const match = text.match(/-?\d[\d.,]*/);
  return match ? normalizeNumber(match[0]) : null;
};

const findMonthIndexInText = (text) => {
  const lower = text.toLowerCase();
  for (const [alias, index] of Object.entries(monthAliasMap)) {
    if (lower.includes(alias)) return index;
  }
  return null;
};

const detectRecurrence = (text) => {
  const lower = text.toLowerCase();
  return Object.keys(recurrenceSteps).find((rec) => lower.includes(rec.toLowerCase())) || null;
};

const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const parseAgentCommand = (text, fallbackAmount) => {
  if (!text) return null;
  const lower = text.toLowerCase();
  const categoryHint = detectCategoryInText(lower);
  const fallbackValue = Number.isFinite(fallbackAmount) ? fallbackAmount : null;

  const monthIndexFromText = findMonthIndexInText(lower);

  if (lower.includes("planilha") || lower.includes("orçamento") || lower.includes("orcamento")) {
    const value = findNumberByLabels(text, ["valor", "total", "meta"]) ?? fallbackValue ?? findFirstNumber(text);
    if (!Number.isFinite(value)) return null;
    const category = categoryHint || categorizeExpense(text);
    const monthIndex = (monthIndexFromText ?? (new Date().getMonth() + 1)) - 1;
    return { type: "sheet", category, monthIndex: Math.max(0, Math.min(11, monthIndex)), value: String(value) };
  }

  if (lower.includes("conta") || lower.includes("vencimento") || lower.includes("registrar") || lower.includes("pagar") || lower.includes("agenda")) {
    const amount = findNumberByLabels(text, ["valor", "r\\$"]) ?? fallbackValue ?? findFirstNumber(text);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const dueDay = findNumberByLabels(text, ["dia", "vencimento"]);
    const recurrence = detectRecurrence(lower) || "Mensal";
    const startMonth = monthIndexFromText ?? (new Date().getMonth() + 1);
    const category = categoryHint || categorizeExpense(text);
    return {
      type: "budgetEntry",
      entry: {
        id: `entry-${Date.now()}`,
        description: text.replace(/conta|registrar|lancar|agendar/gi, "").trim() || "Conta automatizada",
        category,
        amount,
        dueDay: dueDay ? Math.max(1, Math.min(28, Math.round(dueDay))) : 5,
        startMonth,
        recurrence,
      },
    };
  }

  if (lower.includes("limite") || lower.includes("teto")) {
    const amount = findNumberByLabels(text, ["limite", "teto", "valor"]) ?? fallbackValue ?? findFirstNumber(text);
    const category = categoryHint;
    if (category && Number.isFinite(amount) && amount > 0) {
      return { type: "customBudget", category, amount };
    }
  }

  return null;
};

// =====================================
// Componente principal
// =====================================
export default function PrimeiroImovelPRO() {
  // Presets por área (DF)
  const areaPresets = {
    "Asa Norte (SGAN/W5 900)": { condoMin: 450, condoMax: 600, otherBills: 500 },
    "Sudoeste (QMSW)": { condoMin: 500, condoMax: 700, otherBills: 500 },
    "Lago Norte (CA)": { condoMin: 600, condoMax: 800, otherBills: 550 },
  };
  const [themeMode, setThemeMode] = useState("dark");
  const theme = useMemo(() => themeConfigs[themeMode], [themeMode]);
  const themeVars = useMemo(() => ({
    "--page-bg": theme.pageBg,
    "--text-color": theme.text,
    "--card-bg": theme.cardBg,
    "--card-border": theme.cardBorder,
    "--input-bg": theme.inputBg,
    "--button-bg": theme.buttonBg,
    "--button-text": theme.buttonText,
    "--accent": theme.accent,
    "--accent-text": theme.accentText,
    "--chip-bg": theme.chipBg,
    "--muted": theme.muted,
  }), [theme]);
  const chartTooltipStyle = useMemo(() => ({
    background: theme.cardBg,
    border: `1px solid ${theme.cardBorder}`,
    color: theme.text,
  }), [theme]);
  const [activeTab, setActiveTab] = useState("imovel");

  // ================= Base do Cenário A (imóvel alvo) =================
  const [valorImovelA, setValorImovelA] = useState(300000);
  const [entradaPctA, setEntradaPctA] = useState(20);
  const [annualRatePctA, setAnnualRatePctA] = useState(11);
  const [monthsA, setMonthsA] = useState(360);
  const [areaA, setAreaA] = useState("Asa Norte (SGAN/W5 900)");
  const [methodA, setMethodA] = useState("SAC");
  const [extraMonthlyA, setExtraMonthlyA] = useState(0);
  const [extraAnnualA, setExtraAnnualA] = useState(0);

  // Custos fixos da casa (por área)
  const [condoMinA, setCondoMinA] = useState(areaPresets[areaA].condoMin);
  const [condoMaxA, setCondoMaxA] = useState(areaPresets[areaA].condoMax);
  const [otherBillsA, setOtherBillsA] = useState(areaPresets[areaA].otherBills); // utilidades (luz+água+internet)

  const onAreaChangeA = (a) => { setAreaA(a); setCondoMinA(areaPresets[a].condoMin); setCondoMaxA(areaPresets[a].condoMax); setOtherBillsA(areaPresets[a].otherBills); };

  // Tributários
  const [itbiPct, setItbiPct] = useState(3);
  const [cartorioPct, setCartorioPct] = useState(2);

  // Perfil do usuário / estilo de vida
  const [rendaBrutaMensal, setRendaBrutaMensal] = useState(12000);
  const [descontosPct, setDescontosPct] = useState(22); // p/ calcular renda líquida
  const rendaLiquidaEst = useMemo(() => rendaBrutaMensal * Math.max(0, 1 - descontosPct / 100), [rendaBrutaMensal, descontosPct]);

  const [carro, setCarro] = useState(1300);
  const [lazer, setLazer] = useState(800);
  const [vidaBasica, setVidaBasica] = useState(1500); // alimentação/mercado/transporte público
  const [streaming, setStreaming] = useState(80);
  const [outros, setOutros] = useState(200);

  const lifestyleTotal = carro + lazer + vidaBasica + streaming + outros;

  // Investimento / renda extra
  const [invCapitalInicial, setInvCapitalInicial] = useState(20000);
  const [invAporteMensal, setInvAporteMensal] = useState(1500);
  const [invRentabilidadeAnual, setInvRentabilidadeAnual] = useState(10);
  const [invMeses, setInvMeses] = useState(24);
  const [invRendaExtraMeta, setInvRendaExtraMeta] = useState(2000);

  // Derivados do financiamento
  const entradaA = useMemo(() => (valorImovelA * entradaPctA) / 100, [valorImovelA, entradaPctA]);
  const custosIniciaisA = useMemo(() => (valorImovelA * (itbiPct + cartorioPct)) / 100, [valorImovelA, itbiPct, cartorioPct]);
  const principalA = useMemo(() => Math.max(0, valorImovelA - entradaA), [valorImovelA, entradaA]);
  const scheduleA = useMemo(() => buildSchedule({ method: methodA, principal: principalA, annualRate: annualRatePctA / 100, months: monthsA, extraMonthly: extraMonthlyA, extraAnnual: extraAnnualA }), [methodA, principalA, annualRatePctA, monthsA, extraMonthlyA, extraAnnualA]);
  const primeiraParcelaA = scheduleA[0]?.parcela ?? 0;
  const rendaMinimaA = useMemo(() => (primeiraParcelaA / 0.30) || 0, [primeiraParcelaA]);

  // Total mensal real (usar condo mínimo como referência conservadora)
  const condoRef = condoMinA; // usuário pode testar max também
  const iptuMensalRef = 120; // campo livre: poderia virar input por cidade
  const utilitiesRef = otherBillsA; // já agregado (luz+água+internet)
  const custoMensalTotal = primeiraParcelaA + condoRef + iptuMensalRef + utilitiesRef + lifestyleTotal;
  const sufocoMensal = rendaLiquidaEst - custoMensalTotal;

  // IA local + Motor Reverso (salário necessário p/ manter estilo e não estourar DTI)
  const insightsA = useMemo(() => localInsights({ rendaBrutaMensal, primeiraParcela: primeiraParcelaA, totalMensalMin: custoMensalTotal, totalMensalMax: custoMensalTotal, entradaNecessaria: entradaA, caixaAtual: 0, poupancaMensal: 0, custosIniciais: custosIniciaisA }), [rendaBrutaMensal, primeiraParcelaA, custoMensalTotal, entradaA, custosIniciaisA]);

  const salarioReverso = useMemo(() => reverseSalaryNeeded({
    primeiraParcela: primeiraParcelaA,
    condo: condoRef,
    iptu: iptuMensalRef,
    utilities: utilitiesRef,
    lifestyleTotal,
    descontosPct,
  }), [primeiraParcelaA, condoRef, iptuMensalRef, utilitiesRef, lifestyleTotal, descontosPct]);

  // Charts (SAC/PRICE e Sufoco)
  const chartParcelasA = useMemo(() => scheduleA.slice(0, 60).map((r) => ({ mes: r.mes, Parcela: Math.round(r.parcela), Juros: Math.round(r.juros), Amortizacao: Math.round(r.amort) })), [scheduleA]);
  const chartSaldoA = useMemo(() => scheduleA.slice(0, 60).map((r) => ({ mes: r.mes, Saldo: Math.round(r.saldo) })), [scheduleA]);

  const sufocoData = useMemo(() => [
    {
      nome: "Atual",
      Parcela: Math.round(primeiraParcelaA),
      CasaFixa: Math.round(condoRef + iptuMensalRef + utilitiesRef),
      Carro: carro,
      VidaBasica: vidaBasica,
      Lazer: lazer + streaming + outros,
      RendaLiquida: Math.round(rendaLiquidaEst)
    }
  ], [primeiraParcelaA, condoRef, iptuMensalRef, utilitiesRef, carro, vidaBasica, lazer, streaming, outros, rendaLiquidaEst]);

  // Investimento projetado
  const investmentMonthlyRate = useMemo(() => Math.max(0, (invRentabilidadeAnual || 0) / 100 / 12), [invRentabilidadeAnual]);
  const investmentProjection = useMemo(() => {
    const months = Math.max(1, invMeses);
    let saldo = Math.max(0, invCapitalInicial);
    const rows = [];
    for (let m = 1; m <= months; m++) {
      saldo = saldo * (1 + investmentMonthlyRate) + Math.max(0, invAporteMensal);
      rows.push({
        mes: m,
        Patrimonio: Math.round(saldo),
        RendaExtra: Math.round(saldo * investmentMonthlyRate)
      });
    }
    return rows;
  }, [invCapitalInicial, invAporteMensal, invMeses, investmentMonthlyRate]);
  const investmentLastPoint = investmentProjection[investmentProjection.length - 1] || {
    Patrimonio: invCapitalInicial,
    RendaExtra: Math.round(invCapitalInicial * investmentMonthlyRate)
  };
  const patrimonioProjetado = investmentLastPoint.Patrimonio;
  const rendaExtraPotencial = investmentLastPoint.RendaExtra;
  const investimentoTotalContribuido = invCapitalInicial + Math.max(0, invAporteMensal) * Math.max(0, invMeses);
  const ganhoSobreAporte = patrimonioProjetado - investimentoTotalContribuido;
  const investimentoMetaMes = useMemo(() => {
    const found = investmentProjection.find((row) => row.RendaExtra >= invRendaExtraMeta);
    return found ? found.mes : null;
  }, [investmentProjection, invRendaExtraMeta]);
  const investimentoInsights = useMemo(() => {
    const tips = [];
    if (investimentoMetaMes) {
      tips.push(`Meta de ${brl(invRendaExtraMeta)} / mês alcançada em ~${investimentoMetaMes} mês(es).`);
    } else {
      tips.push(`Com os parâmetros atuais a renda extra chega em torno de ${brl(rendaExtraPotencial)} / mês — ajuste aporte, taxa ou horizonte para bater a meta.`);
    }
    tips.push(`Total aportado (capital inicial + mensais): ${brl(investimentoTotalContribuido)}.`);
    if (ganhoSobreAporte > 0) tips.push(`Ganho estimado versus aporte: ${brl(ganhoSobreAporte)}.`);
    return tips;
  }, [investimentoMetaMes, invRendaExtraMeta, rendaExtraPotencial, investimentoTotalContribuido, ganhoSobreAporte]);

  // Export CSV (resumo + cronograma)
  function csvEscape(value) { const str = typeof value === "number" ? value.toString().replace(".", ",") : String(value ?? ""); return /[\";,\\n]/.test(str) ? `"${str.replaceAll('"', '""')}"` : str; }
  function toCSV(headers, rows) { const head = headers.map(csvEscape).join(";"); const body = rows.map((r) => headers.map((h) => csvEscape(r[h])).join(";")).join("\\n"); return head + "\\n" + body; }
  const exportResumoCSV = () => {
    const headers = [
      "Valor Imóvel","Entrada (R$)","Entrada (%)","Principal (R$)","Taxa a.a.","Meses","Método","1ª Parcela (R$)","Renda Mín. (R$)","Condomínio",
      "IPTU","Utilities","Carro","Vida Básica","Lazer+Outros","Renda Líquida","Sufoco Mensal","Salário Reverso","ITBI (%)","Cartório (%)","Custos Iniciais (R$)",
      "Investimento — Capital Inicial","Investimento — Aporte Mensal","Investimento — Rentabilidade a.a.","Investimento — Horizonte (meses)","Investimento — Meta renda extra",
      "Investimento — Patrimônio projetado","Investimento — Renda extra potencial","Investimento — Tempo até meta"
    ];
    const row = {
      "Valor Imóvel": valorImovelA,
      "Entrada (R$)": Math.round(entradaA),
      "Entrada (%)": `${entradaPctA}%`,
      "Principal (R$)": Math.round(principalA),
      "Taxa a.a.": `${annualRatePctA}%`,
      "Meses": monthsA,
      "Método": methodA,
      "1ª Parcela (R$)": Math.round(primeiraParcelaA),
      "Renda Mín. (R$)": Math.round(rendaMinimaA),
      "Condomínio": condoRef,
      "IPTU": iptuMensalRef,
      "Utilities": utilitiesRef,
      "Carro": carro,
      "Vida Básica": vidaBasica,
      "Lazer+Outros": lazer + streaming + outros,
      "Renda Líquida": Math.round(rendaLiquidaEst),
      "Sufoco Mensal": Math.round(sufocoMensal),
      "Salário Reverso": Math.round(salarioReverso),
      "ITBI (%)": `${itbiPct}%`,
      "Cartório (%)": `${cartorioPct}%`,
      "Custos Iniciais (R$)": Math.round(custosIniciaisA),
      "Investimento — Capital Inicial": Math.round(invCapitalInicial),
      "Investimento — Aporte Mensal": Math.round(invAporteMensal),
      "Investimento — Rentabilidade a.a.": `${invRentabilidadeAnual}%`,
      "Investimento — Horizonte (meses)": invMeses,
      "Investimento — Meta renda extra": Math.round(invRendaExtraMeta),
      "Investimento — Patrimônio projetado": Math.round(patrimonioProjetado),
      "Investimento — Renda extra potencial": Math.round(rendaExtraPotencial),
      "Investimento — Tempo até meta": investimentoMetaMes ? `${investimentoMetaMes} meses` : "Meta não atingida",
    };
    const blob = new Blob([toCSV(headers, [row])], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `resumo_primeiro_imovel.csv`; a.click();
  };
  const exportScheduleCSV = () => {
    const headers = ["Mês","Parcela (R$)","Amortização (R$)","Juros (R$)","Saldo Devedor (R$)"];
    const rows = scheduleA.map((r) => ({ "Mês": r.mes, "Parcela (R$)": Math.round(r.parcela), "Amortização (R$)": Math.round(r.amort), "Juros (R$)": Math.round(r.juros), "Saldo Devedor (R$)": Math.round(r.saldo) }));
    const blob = new Blob([toCSV(headers, rows)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `cronograma_primeiro_imovel.csv`; a.click();
  };
  const exportInvestmentCSV = () => {
    const headers = ["Mês","Patrimônio (R$)","Renda Extra (R$)","Aporte acumulado (R$)"];
    const rows = investmentProjection.map((row) => ({
      "Mês": row.mes,
      "Patrimônio (R$)": Math.round(row.Patrimonio),
      "Renda Extra (R$)": Math.round(row.RendaExtra),
      "Aporte acumulado (R$)": Math.round(invCapitalInicial + Math.max(0, invAporteMensal) * row.mes)
    }));
    const blob = new Blob([toCSV(headers, rows)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `linha_tempo_investimento.csv`; a.click();
  };

  // PDF
  const reportRef = useRef(null);
  const handleExportPDF = async () => {
    const node = reportRef.current; if (!node) return;
    const canvas = await html2canvas(node, { scale: 2, useCORS: true, backgroundColor: "#111111" });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth - 40;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    if (imgHeight <= pageHeight - 40) {
      pdf.addImage(imgData, "PNG", 20, 20, imgWidth, imgHeight, undefined, "FAST");
    } else {
      let position = 0; const sliceHeight = canvas.height * ((pageHeight - 40) / imgHeight);
      while (position < canvas.height) {
        const sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = canvas.width; sliceCanvas.height = Math.min(sliceHeight, canvas.height - position);
        const ctx = sliceCanvas.getContext("2d");
        ctx.drawImage(canvas, 0, position, canvas.width, sliceCanvas.height, 0, 0, canvas.width, sliceCanvas.height);
        const sliceData = sliceCanvas.toDataURL("image/png");
        const sliceImgHeight = (sliceCanvas.height * imgWidth) / sliceCanvas.width;
        pdf.addImage(sliceData, "PNG", 20, 20, imgWidth, sliceImgHeight, undefined, "FAST");
        position += sliceHeight; if (position < canvas.height) pdf.addPage();
      }
    }
    pdf.save(`relatorio_primeiro_imovel_${Date.now()}.pdf`);
  };

  // Chat LLM
  const [llmUrl, setLlmUrl] = useState("");
  const [llmApiKey, setLlmApiKey] = useState("");
  const [llmModel, setLlmModel] = useState("gpt-4o-mini");
  const [chatQ, setChatQ] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMsgs, setChatMsgs] = useState([]);
  const [schematicPrompt, setSchematicPrompt] = useState("Gerar o blueprint de um app para clientes que querem comprar o primeiro imóvel, mostrando telas essenciais, etapas e métricas.");
  const [schematicResponse, setSchematicResponse] = useState("");
  const [schematicLoading, setSchematicLoading] = useState(false);
  const [localAgentInput, setLocalAgentInput] = useState("");
  const [localAgentAmount, setLocalAgentAmount] = useState("");
  const [localAgentResponse, setLocalAgentResponse] = useState(null);
  const [localMemory, setLocalMemory] = useState([]);
  const [customBudgetTargets, setCustomBudgetTargets] = useState({});
  const [budgetEntries, setBudgetEntries] = useState(() => [
    { id: "rent", description: "Aluguel/Financiamento", category: "Habitação", amount: 1800, dueDay: 5, startMonth: 1, recurrence: "Mensal" },
    { id: "energy", description: "Energia/Internet", category: "Habitação", amount: 450, dueDay: 10, startMonth: 1, recurrence: "Mensal" },
    { id: "invest", description: "Aporte FGTS extra", category: "Investimentos", amount: 800, dueDay: 12, startMonth: 1, recurrence: "Mensal" },
    { id: "iptu", description: "IPTU", category: "Habitação", amount: 900, dueDay: 15, startMonth: 1, recurrence: "Trimestral" },
  ]);
const [newBudgetEntry, setNewBudgetEntry] = useState({ description: "", category: "Habitação", amount: "", dueDay: "5", startMonth: "1", recurrence: "Mensal" });
const [monthlySpreadsheet, setMonthlySpreadsheet] = useState(() => buildDefaultSpreadsheet());
const [users, setUsers] = useState([]);
const [currentUserId, setCurrentUserId] = useState(null);
const [authMode, setAuthMode] = useState("login");
const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
const [profileForm, setProfileForm] = useState({ name: "", bio: "" });
const [authMessage, setAuthMessage] = useState("");
const [authErrors, setAuthErrors] = useState({});
const [rememberMe, setRememberMe] = useState(false);
const [showPassword, setShowPassword] = useState(false);
const [selectedUserShortcut, setSelectedUserShortcut] = useState("");
const [lastLoginAt, setLastLoginAt] = useState(null);
const currentUser = useMemo(() => users.find((u) => u.id === currentUserId) || null, [users, currentUserId]);
const isAuthenticated = Boolean(currentUser);
const storagePrefix = useMemo(() => currentUserId ? `primeiro-imovel-${currentUserId}` : "primeiro-imovel-default", [currentUserId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const storedUsers = window.localStorage.getItem("primeiro-imovel-users");
      if (storedUsers) {
        const parsedUsers = JSON.parse(storedUsers);
        if (Array.isArray(parsedUsers)) setUsers(parsedUsers);
      }
      const storedCurrent = window.localStorage.getItem("primeiro-imovel-current-user");
      if (storedCurrent) setCurrentUserId(storedCurrent);
      const remembered = window.localStorage.getItem("primeiro-imovel-remember");
      if (remembered) {
        const parsedRemember = JSON.parse(remembered);
        if (parsedRemember?.email) {
          setAuthForm((prev) => ({ ...prev, email: parsedRemember.email, password: parsedRemember.password || "" }));
          setRememberMe(true);
        }
      }
    } catch (err) {
      console.warn("Falha ao carregar usuários", err);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const storedMemory = window.localStorage.getItem(`${storagePrefix}-memory`);
      setLocalMemory(storedMemory ? JSON.parse(storedMemory) : []);
      const storedBudgets = window.localStorage.getItem(`${storagePrefix}-budgets`);
      setCustomBudgetTargets(storedBudgets ? JSON.parse(storedBudgets) : {});
      const storedEntries = window.localStorage.getItem(`${storagePrefix}-budget-entries`);
      const parsedEntries = storedEntries ? JSON.parse(storedEntries) : null;
      setBudgetEntries(Array.isArray(parsedEntries) && parsedEntries.length
        ? parsedEntries
        : [
            { id: "rent", description: "Aluguel/Financiamento", category: "Habitação", amount: 1800, dueDay: 5, startMonth: 1, recurrence: "Mensal" },
            { id: "energy", description: "Energia/Internet", category: "Habitação", amount: 450, dueDay: 10, startMonth: 1, recurrence: "Mensal" },
            { id: "invest", description: "Aporte FGTS extra", category: "Investimentos", amount: 800, dueDay: 12, startMonth: 1, recurrence: "Mensal" },
            { id: "iptu", description: "IPTU", category: "Habitação", amount: 900, dueDay: 15, startMonth: 1, recurrence: "Trimestral" },
          ]);
      const storedSheet = window.localStorage.getItem(`${storagePrefix}-planilha-mensal`);
      if (storedSheet) {
        const parsedSheet = JSON.parse(storedSheet);
        if (parsedSheet && typeof parsedSheet === "object") {
          setMonthlySpreadsheet(() => {
            const next = buildDefaultSpreadsheet();
            agentCategories.forEach((cat) => {
              next[cat] = Array.isArray(parsedSheet[cat]) ? parsedSheet[cat].slice(0, 12) : Array(12).fill("");
            });
            return next;
          });
        }
      } else {
        setMonthlySpreadsheet(buildDefaultSpreadsheet());
      }
    } catch (err) {
      console.warn("Falha ao carregar dados locais", err);
    }
  }, [storagePrefix]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(`${storagePrefix}-memory`, JSON.stringify(localMemory));
    } catch (err) {
      console.warn("Falha ao salvar memória local", err);
    }
  }, [localMemory, storagePrefix]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(`${storagePrefix}-budgets`, JSON.stringify(customBudgetTargets));
    } catch (err) {
      console.warn("Falha ao salvar limites personalizados", err);
    }
  }, [customBudgetTargets, storagePrefix]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(`${storagePrefix}-budget-entries`, JSON.stringify(budgetEntries));
    } catch (err) {
      console.warn("Falha ao salvar planilhas de contas", err);
    }
  }, [budgetEntries, storagePrefix]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(`${storagePrefix}-planilha-mensal`, JSON.stringify(monthlySpreadsheet));
    } catch (err) {
      console.warn("Falha ao salvar planilha mensal", err);
    }
  }, [monthlySpreadsheet, storagePrefix]);
 
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("primeiro-imovel-users", JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (currentUserId) window.localStorage.setItem("primeiro-imovel-current-user", currentUserId);
    else window.localStorage.removeItem("primeiro-imovel-current-user");
  }, [currentUserId]);

  useEffect(() => {
    if (currentUser) {
      setProfileForm({ name: currentUser.name, bio: currentUser.bio || "" });
      if (currentUser.lastLogin) setLastLoginAt(currentUser.lastLogin);
    } else {
      setProfileForm({ name: "", bio: "" });
      setLastLoginAt(null);
    }
  }, [currentUser]);

  const buildContextSummary = () => {
    const ctx = {
      scenario: "A",
      region: areaA,
      method: methodA,
      price: valorImovelA,
      down_payment: entradaA,
      principal: principalA,
      annual_rate_pct: annualRatePctA,
      months: monthsA,
      first_installment: Math.round(primeiraParcelaA),
      condo: condoRef,
      iptu: iptuMensalRef,
      utilities: utilitiesRef,
      lifestyle: { carro, lazer, vidaBasica, streaming, outros },
      income: { gross: rendaBrutaMensal, net_est: Math.round(rendaLiquidaEst) },
      dti_installment_pct: Number(((primeiraParcelaA / Math.max(1, rendaBrutaMensal)) * 100).toFixed(1)),
      sufoco_mensal: Math.round(sufocoMensal),
      reverse_salary_needed: salarioReverso
    };
    return JSON.stringify(ctx, null, 2);
  };

  const monthSpendingByCategory = useMemo(() => {
    const acc = {};
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    localMemory.forEach((entry) => {
      const date = new Date(entry.timestamp);
      if (date.getMonth() === currentMonth && date.getFullYear() === currentYear) {
        acc[entry.category] = (acc[entry.category] || 0) + entry.amount;
      }
    });
    return acc;
  }, [localMemory]);

  const planMonthlyAverages = useMemo(() => {
    const acc = {};
    budgetEntries.forEach((entry) => {
      const amount = Number(entry.amount) || 0;
      if (amount <= 0) return;
      const step = recurrenceSteps[entry.recurrence] || 1;
      const monthlyShare = amount / step;
      acc[entry.category] = (acc[entry.category] || 0) + monthlyShare;
    });
    return acc;
  }, [budgetEntries]);

  const baselineBudgetTargets = useMemo(() => {
    const base = {
      Mercado: vidaBasica,
      "Lazer/Restaurante": lazer + streaming + outros,
      Transporte: carro,
      Investimentos: extraMonthlyA + extraAnnualA / 12,
      Saúde: outros,
      Habitação: condoRef + iptuMensalRef + utilitiesRef,
    };
    Object.entries(planMonthlyAverages).forEach(([category, value]) => {
      base[category] = (base[category] || 0) + value;
    });
    return base;
  }, [vidaBasica, lazer, streaming, outros, carro, extraMonthlyA, extraAnnualA, condoRef, iptuMensalRef, utilitiesRef, planMonthlyAverages]);
  const budgetTargets = useMemo(() => ({ ...baselineBudgetTargets, ...customBudgetTargets }), [baselineBudgetTargets, customBudgetTargets]);

  const categorizeExpense = (text) => {
    const keywords = [
      { match: ["mercado", "super", "alimento", "hortifruti"], category: "Mercado" },
      { match: ["rest", "bar", "pizza", "ifood", "uber eats", "outback"], category: "Lazer/Restaurante" },
      { match: ["uber", "combust", "gasolina", "metro", "ônibus", "99"], category: "Transporte" },
      { match: ["academia", "consult", "farm", "saúde"], category: "Saúde" },
      { match: ["aluguel", "condo", "iptu", "energia", "luz", "água"], category: "Habitação" },
      { match: ["aporte", "invest", "tesouro", "cdb", "fundo"], category: "Investimentos" },
    ];
    const lower = text.toLowerCase();
    for (const item of keywords) {
      if (item.match.some((k) => lower.includes(k))) return item.category;
    }
    return "Outros (rever)";
  };

  const updateCustomBudget = (category, value) => {
    setCustomBudgetTargets((prev) => {
      const next = { ...prev };
      if (value === "") {
        delete next[category];
      } else {
        const num = parseFloat(String(value).replace(",", "."));
        if (!Number.isFinite(num) || num < 0) return prev;
        next[category] = num;
      }
      return next;
    });
  };

  const getNextDueDate = (entry) => {
    const dueDay = Math.min(28, Math.max(1, parseInt(entry.dueDay, 10) || 1));
    const step = recurrenceSteps[entry.recurrence] || 1;
    const now = new Date();
    const nowAbs = now.getFullYear() * 12 + now.getMonth();
    let startMonthIndex = Math.max(1, parseInt(entry.startMonth, 10) || 1) - 1;
    let candidateAbs = now.getFullYear() * 12 + startMonthIndex;
    while (candidateAbs < nowAbs) {
      candidateAbs += step;
    }
    const year = Math.floor(candidateAbs / 12);
    const month = candidateAbs % 12;
    return new Date(year, month, dueDay);
  };

  const upcomingBills = useMemo(() => {
    const now = new Date();
    return budgetEntries
      .map((entry) => {
        const nextDue = getNextDueDate(entry);
        if (!nextDue) return null;
        const diffDays = Math.round((nextDue - now) / (1000 * 60 * 60 * 24));
        if (diffDays < 0 || diffDays > 10) return null;
        return { ...entry, nextDue, diffDays };
      })
      .filter(Boolean)
      .sort((a, b) => a.diffDays - b.diffDays);
  }, [budgetEntries]);

  const handleNewBudgetEntryChange = (field, value) => {
    setNewBudgetEntry((prev) => ({ ...prev, [field]: value }));
  };

  const addBudgetEntry = () => {
    const desc = newBudgetEntry.description.trim();
    const amount = parseFloat(String(newBudgetEntry.amount).replace(",", "."));
    const dueDay = parseInt(newBudgetEntry.dueDay, 10);
    const startMonth = parseInt(newBudgetEntry.startMonth, 10);
    if (!desc || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31 || !Number.isFinite(startMonth) || startMonth < 1 || startMonth > 12) {
      alert("Preencha descrição, valor, dia e mês de início válidos.");
      return;
    }
    const recurrence = recurrenceSteps[newBudgetEntry.recurrence] ? newBudgetEntry.recurrence : "Mensal";
    const entry = {
      id: `entry-${Date.now()}`,
      description: desc,
      category: newBudgetEntry.category,
      amount,
      dueDay,
      startMonth,
      recurrence,
    };
    setBudgetEntries((prev) => [...prev, entry]);
    reflectEntryOnSpreadsheet(entry);
    setNewBudgetEntry({ description: "", category: newBudgetEntry.category, amount: "", dueDay: String(dueDay), startMonth: String(startMonth), recurrence });
  };

  const removeBudgetEntry = (id) => {
    const target = budgetEntries.find((item) => item.id === id);
    setBudgetEntries((prev) => prev.filter((item) => item.id !== id));
    if (target) removeEntryReflection(target);
  };

  const monthlyOrganizedEntries = useMemo(() => [...budgetEntries].sort((a, b) => a.dueDay - b.dueDay), [budgetEntries]);

  const annualPlan = useMemo(() => {
    const rows = monthNames.map((month, idx) => ({ month, total: 0, items: [] }));
    budgetEntries.forEach((entry) => {
      const step = recurrenceSteps[entry.recurrence] || 1;
      const startIndex = Math.max(1, entry.startMonth || 1) - 1;
      for (let m = startIndex; m < 12; m += step) {
        const amount = Number(entry.amount) || 0;
        rows[m].total += amount;
        rows[m].items.push({ description: entry.description, amount });
      }
    });
    return rows;
  }, [budgetEntries]);

  const annualCategoryTotals = useMemo(() => {
    const totals = {};
    budgetEntries.forEach((entry) => {
      const step = recurrenceSteps[entry.recurrence] || 1;
      const factor = 12 / step;
      const amount = Number(entry.amount) || 0;
      totals[entry.category] = (totals[entry.category] || 0) + amount * factor;
    });
    return totals;
  }, [budgetEntries]);

  const syncSheetBudgetEntry = (category, monthIndex, value) => {
    const num = normalizeNumber(value);
    const autoKey = `sheet-${category}-${monthIndex}`;
    setBudgetEntries((prev) => {
      let updated = prev.filter((entry) => entry.sourceKey !== autoKey);
      if (Number.isFinite(num) && num > 0) {
        updated = [
          ...updated,
          {
            id: `auto-${autoKey}`,
            description: `Planilha ${category} ${monthNames[monthIndex] || `Mês ${monthIndex + 1}`}`,
            category,
            amount: num,
            dueDay: 5,
            startMonth: monthIndex + 1,
            recurrence: "Mensal",
            sourceKey: autoKey,
          }
        ];
      }
      return updated;
    });

    if (Number.isFinite(num) && num > 0) {
      setCustomBudgetTargets((prev) => ({ ...prev, [category]: num }));
    }
  };

  const updateMonthlySpreadsheet = (category, monthIndex, value) => {
    setMonthlySpreadsheet((prev) => {
      const next = { ...prev, [category]: [...(prev[category] || [])] };
      next[category][monthIndex] = value;
      return next;
    });
    syncSheetBudgetEntry(category, monthIndex, value);
  };

  const resetMonthlySpreadsheet = () => setMonthlySpreadsheet(buildDefaultSpreadsheet());

  const exportMonthlySpreadsheetCSV = () => {
    const headers = ["Categoria", ...monthNames];
    const rows = agentCategories.map((cat) => {
      const values = monthlySpreadsheet[cat] || [];
      return [cat, ...values.map((v) => v || 0)];
    });
    const toCSVRaw = (arr) => arr.map((row) => row.map((cell) => {
      const str = String(cell ?? "");
      return /[",;\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    }).join(";")).join("\n");
    const blob = new Blob([toCSVRaw([headers, ...rows])], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "planilha_mensal_financas.csv";
    a.click();
  };

  const spreadsheetTotals = useMemo(() => {
    const totals = { monthly: Array(12).fill(0), annual: 0 };
    agentCategories.forEach((cat) => {
      const values = monthlySpreadsheet[cat] || [];
      values.forEach((val, idx) => {
        const num = parseFloat(String(val).replace(",", "."));
        if (Number.isFinite(num)) {
          totals.monthly[idx] += num;
          totals.annual += num;
        }
      });
    });
    return totals;
  }, [monthlySpreadsheet]);

  const resetCustomBudgets = () => setCustomBudgetTargets({});
  const reflectEntryOnSpreadsheet = (entry) => {
    if (!entry || entry.sourceKey) return;
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const monthIndex = Math.max(0, Math.min(11, (entry.startMonth || 1) - 1));
    const category = entry.category || categorizeExpense(entry.description) || agentCategories[0];
    const step = recurrenceSteps[entry.recurrence] || 1;
    setMonthlySpreadsheet((prev) => {
      const next = { ...prev };
      const row = next[category] ? [...next[category]] : Array(12).fill("");
      for (let m = monthIndex; m < 12; m += step) {
        const existing = normalizeNumber(row[m]);
        const combined = Number.isFinite(existing) ? existing + amount : amount;
        row[m] = String(combined);
      }
      next[category] = row;
      return next;
    });
    setCustomBudgetTargets((prev) => ({ ...prev, [category]: Math.max(amount, prev[category] || 0) }));
  };

  const dashboardsMonthlyTotals = useMemo(() => monthNames.map((month, idx) => ({
    month,
    Planilha: spreadsheetTotals.monthly[idx] || 0,
    Contas: annualPlan[idx]?.total || 0,
  })), [spreadsheetTotals, annualPlan]);

  const categoryPlanTotals = useMemo(() => {
    return agentCategories.map((cat) => {
      const values = monthlySpreadsheet[cat] || [];
      const total = values.reduce((sum, val) => {
        const num = normalizeNumber(val);
        return Number.isFinite(num) ? sum + num : sum;
      }, 0);
      return { category: cat, total };
    }).sort((a, b) => b.total - a.total);
  }, [monthlySpreadsheet]);

  const dashboardCards = useMemo(() => [
    { title: "DTI Atual", value: `${(insightsA.dti * 100).toFixed(1)}%`, helper: "Ideal ≤ 30%" },
    { title: "Sufoco Mensal", value: brl(sufocoMensal), helper: sufocoMensal < 0 ? "Aperto detectado" : "Zona segura" },
    { title: "Salário Reverso", value: brl(salarioReverso), helper: "Para manter o plano" },
    { title: "Renda Líquida", value: brl(rendaLiquidaEst), helper: "Após descontos" },
  ], [insightsA.dti, sufocoMensal, salarioReverso, rendaLiquidaEst]);

  const removeEntryReflection = (entry) => {
    if (!entry || entry.sourceKey) return;
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const monthIndex = Math.max(0, Math.min(11, (entry.startMonth || 1) - 1));
    const category = entry.category || categorizeExpense(entry.description) || agentCategories[0];
    const step = recurrenceSteps[entry.recurrence] || 1;
    setMonthlySpreadsheet((prev) => {
      const next = { ...prev };
      const row = next[category] ? [...next[category]] : Array(12).fill("");
      for (let m = monthIndex; m < 12; m += step) {
        const existing = normalizeNumber(row[m]);
        if (Number.isFinite(existing)) {
          const updated = existing - amount;
          row[m] = updated > 0 ? String(updated) : "";
        }
      }
      next[category] = row;
      return next;
    });
  };

  const handleAuthInput = (field, value) => {
    setAuthForm((prev) => ({ ...prev, [field]: value }));
    setAuthErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleRegister = () => {
    setAuthMessage("");
    const errors = {};
    const name = authForm.name.trim();
    const email = authForm.email.trim().toLowerCase();
    const password = authForm.password.trim();
    if (!name) errors.name = "Informe seu nome.";
    if (!email || !validateEmail(email)) errors.email = "E-mail inválido.";
    if (!password || password.length < 6) errors.password = "Senha mínima de 6 caracteres.";
    if (Object.keys(errors).length) {
      setAuthErrors(errors);
      setAuthMessage("Verifique os campos destacados.");
      return;
    }
    if (users.some((u) => u.email === email)) {
      setAuthMessage("E-mail já cadastrado.");
      return;
    }
    const newUser = { id: `user-${Date.now()}`, name, email, password, bio: "", lastLogin: new Date().toISOString() };
    setUsers((prev) => [...prev, newUser]);
    setCurrentUserId(newUser.id);
    setProfileForm({ name, bio: "" });
    setAuthMode("login");
    setAuthErrors({});
    setAuthMessage("Cadastro realizado! Já conectamos você.");
  };

  const handleLogin = () => {
    setAuthMessage("");
    const errors = {};
    const email = authForm.email.trim().toLowerCase();
    const password = authForm.password.trim();
    if (!email || !validateEmail(email)) errors.email = "Informe um e-mail válido.";
    if (!password) errors.password = "Digite sua senha.";
    if (Object.keys(errors).length) {
      setAuthErrors(errors);
      setAuthMessage("Corrija os campos antes de continuar.");
      return;
    }
    const user = users.find((u) => u.email === email && u.password === password);
    if (!user) {
      setAuthMessage("Credenciais inválidas.");
      return;
    }
    const loginTime = new Date().toISOString();
    setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, lastLogin: loginTime } : u));
    setCurrentUserId(user.id);
    setProfileForm({ name: user.name, bio: user.bio || "" });
    setAuthErrors({});
    setAuthMessage("Login efetuado.");
    setLastLoginAt(loginTime);
    if (rememberMe) {
      window.localStorage.setItem("primeiro-imovel-remember", JSON.stringify({ email, password }));
    } else {
      window.localStorage.removeItem("primeiro-imovel-remember");
    }
  };

  const handleLogout = () => {
    setCurrentUserId(null);
    setAuthMessage("Sessão encerrada.");
    setAuthErrors({});
  };

  const handleProfileSave = () => {
    if (!currentUserId) return;
    setUsers((prev) => prev.map((u) => u.id === currentUserId ? { ...u, name: profileForm.name || u.name, bio: profileForm.bio } : u));
    setAuthMessage("Perfil atualizado.");
  };

  const handleQuickLogin = () => {
    if (!selectedUserShortcut) return;
    const user = users.find((u) => u.id === selectedUserShortcut);
    if (user) {
      setAuthForm({ name: user.name, email: user.email, password: user.password });
      setAuthMode("login");
      setAuthMessage("Dados preenchidos. Confirme o login.");
    }
  };

  const executeAgentCommand = (command) => {
    if (!command) return false;
    if (command.type === "budgetEntry") {
      const entry = command.entry;
      const safeCategory = entry.category || categorizeExpense(entry.description);
      const normalizedEntry = { ...entry, category: safeCategory, startMonth: entry.startMonth || 1 };
      setBudgetEntries((prev) => [...prev, normalizedEntry]);
      reflectEntryOnSpreadsheet(normalizedEntry);
      setLocalAgentResponse({
        category: "Automação",
        insight: `Conta ${entry.description} registrada para dia ${entry.dueDay} (${entry.recurrence}).`,
      });
      return true;
    }
    if (command.type === "sheet") {
      updateMonthlySpreadsheet(command.category, command.monthIndex, command.value);
      const monthLabel = monthNames[command.monthIndex] || fullMonthNames[command.monthIndex] || `Mês ${command.monthIndex + 1}`;
      setLocalAgentResponse({
        category: "Automação",
        insight: `Planilha atualizada: ${command.category} em ${monthLabel} = ${command.value}.`,
      });
      return true;
    }
    if (command.type === "customBudget") {
      setCustomBudgetTargets((prev) => ({ ...prev, [command.category]: command.amount }));
      setLocalAgentResponse({
        category: "Automação",
        insight: `Limite personalizado de ${command.category} atualizado para ${brl(command.amount)}.`,
      });
      return true;
    }
    return false;
  };

  const runLocalAgent = () => {
    const desc = localAgentInput.trim();
    if (!desc) {
      alert("Digite uma instrução ou descreva a despesa.");
      return;
    }
    const amt = parseFloat(String(localAgentAmount).replace(",", "."));
    const command = parseAgentCommand(desc, Number.isFinite(amt) ? amt : null);
    if (command && executeAgentCommand(command)) {
      setLocalAgentInput("");
      setLocalAgentAmount("");
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      alert("Informe o valor em R$ ou descreva usando 'valor 250' para registrar comandos.");
      return;
    }
    const category = categorizeExpense(desc);
    const now = new Date();
    const totalDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = totalDays - now.getDate();
    const spentSoFar = (monthSpendingByCategory[category] || 0) + amt;
    const budget = budgetTargets[category] || lifestyleTotal;
    const ratio = budget > 0 ? spentSoFar / budget : 0;
    const tips = [];
    if (ratio >= 0.8) {
      tips.push(`Você já usou ${Math.round(ratio * 100)}% do orçamento previsto de ${category}.`);
    } else {
      tips.push(`Ainda tem cerca de ${brl(Math.max(0, budget - spentSoFar))} livres para ${category}.`);
    }
    if (daysLeft <= 10 && ratio >= 0.7) {
      tips.push(`Faltam ${daysLeft} dia(s) para o fim do mês e o ritmo está acelerado.`);
    }
    if (category === "Lazer/Restaurante" && sufocoMensal < 0) {
      tips.push("Considere trocar por um jantar em casa para aliviar o sufoco e manter a meta do apê.");
    }
    if (category === "Investimentos") {
      tips.push(`Direcione este aporte pensando na entrada de ${brl(entradaA)} — falta disciplina para fechar o caixa?`);
    }
    if (upcomingBills.length > 0) {
      const summary = upcomingBills.slice(0, 2).map((bill) => `${bill.description} em ${bill.diffDays}d (${brl(bill.amount)})`).join(" | ");
      tips.push(`Próximas contas: ${summary}.`);
    }
    if (tips.length === 0) tips.push("Tudo certo — continue monitorando.");
    const response = {
      category,
      insight: tips.join(" "),
    };
    setLocalAgentResponse(response);
    setLocalMemory((prev) => [{ description: desc, amount: amt, category, timestamp: now.toISOString() }, ...prev].slice(0, 20));
    setLocalAgentInput("");
    setLocalAgentAmount("");
  };

  const askLLM = async () => {
    if (!llmUrl) { alert("Informe o endpoint da sua API LLM"); return; }
    setChatLoading(true);
    const system = `Você é Mentor Financeiro Realista para primeiro imóvel no Brasil. Use os números do contexto. Se DTI>30% ou sufoco<0, marque como INVIÁVEL. Sugira aumentar entrada, alongar prazo, reduzir lazer, vender carro, usar FGTS e/ou considerar outras regiões. Tom: direto e didático. Saída: Diagnóstico, Riscos, Ações (Curto/Médio/Longo), Próximos passos.`;
    const context = buildContextSummary();
    const body = {
      model: llmModel,
      messages: [
        { role: "system", content: system },
        { role: "user", content: context },
        { role: "user", content: chatQ || "Explique a viabilidade e proponha 3 planos em 12–18 meses." }
      ]
    };
    try {
      const res = await fetch(llmUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(llmApiKey ? { Authorization: `Bearer ${llmApiKey}` } : {}) },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || JSON.stringify(data);
      setChatMsgs((prev) => [...prev, { role: "user", content: chatQ || "(Pergunta padrão)" }, { role: "assistant", content: text }]);
      setChatQ("");
    } catch (e) {
      setChatMsgs((prev) => [...prev, { role: "assistant", content: `Erro ao consultar LLM: ${e.message}` }]);
    } finally { setChatLoading(false); }
  };

  const generateAppSchematic = async () => {
    if (!llmUrl) { alert("Informe o endpoint da sua API LLM"); return; }
    setSchematicLoading(true);
    const system = `Você é Product Strategist e UX Lead. Gere um esquemático textual claro (hierarquia em Markdown) para um app descrito no briefing, considerando o contexto financeiro informado. Estruture em: Visão geral, Fluxo principal, Telas/Componentes chave, Dados & integrações, Riscos e próximos passos. Seja conciso e prático.`;
    const context = buildContextSummary();
    const briefing = schematicPrompt?.trim() || "Crie o esquemático de um app para planejar o primeiro imóvel usando dados financeiros e recomendações de IA.";
    const body = {
      model: llmModel,
      messages: [
        { role: "system", content: system },
        { role: "user", content: `Contexto financeiro atual:\n${context}` },
        { role: "user", content: `Briefing do app:\n${briefing}` }
      ]
    };
    try {
      const res = await fetch(llmUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(llmApiKey ? { Authorization: `Bearer ${llmApiKey}` } : {}) },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || JSON.stringify(data);
      setSchematicResponse(text);
    } catch (e) {
      setSchematicResponse(`Erro ao gerar esquemático: ${e.message}`);
    } finally {
      setSchematicLoading(false);
    }
  };

  // =====================================
  // UI
  // =====================================
  return (
    <>
      <style>{themeStyles}</style>
      <div className="min-h-screen w-full p-6 transition-colors" data-theme={themeMode} style={themeVars}>
        <div className="max-w-7xl mx-auto" ref={reportRef}>
        <header className="mb-6 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold">Primeiro Imóvel — Realidade Financeira Completa</h1>
            <p className="text-neutral-300 mt-2">SAC/PRICE, Motor Reverso, Sufoco Mensal, IA Consultora, Export CSV/PDF.</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-wrap justify-end gap-2 text-sm">
              {[
                { id: "dark", label: "Dark" },
                { id: "light", label: "Light" },
                { id: "azul", label: "Azul" },
              ].map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setThemeMode(mode.id)}
                  className={`px-3 py-2 rounded-xl border themed-tab ${themeMode === mode.id ? "active" : ""}`}
                  aria-pressed={themeMode === mode.id}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <button onClick={handleExportPDF} className="px-4 py-2 rounded-xl border themed-button accent">Exportar PDF</button>
          </div>
        </header>

        <section className="bg-neutral-900 rounded-2xl p-4 shadow mb-6 themed-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Conta & Perfil</h2>
            {!currentUser && (
              <div className="flex gap-2 text-sm">
                <button className={`px-3 py-1 rounded-xl border themed-tab ${authMode === "login" ? "active" : ""}`} onClick={() => setAuthMode("login")}>Login</button>
                <button className={`px-3 py-1 rounded-xl border themed-tab ${authMode === "register" ? "active" : ""}`} onClick={() => setAuthMode("register")}>Cadastro</button>
              </div>
            )}
          </div>
          {currentUser ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-neutral-300">Logado como <strong>{currentUser.name}</strong> ({currentUser.email})</p>
              {currentUser.lastLogin && <p className="text-xs text-neutral-500">Último acesso: {new Date(currentUser.lastLogin).toLocaleString()}</p>}
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm mb-1">Nome</label>
                  <input value={profileForm.name} onChange={(e) => setProfileForm((prev) => ({ ...prev, name: e.target.value }))} className="w-full rounded px-3 py-2 border themed-input" />
                </div>
                <div>
                  <label className="block text-sm mb-1">Bio / Objetivo</label>
                  <input value={profileForm.bio} onChange={(e) => setProfileForm((prev) => ({ ...prev, bio: e.target.value }))} className="w-full rounded px-3 py-2 border themed-input" placeholder="Ex.: Meta Apê Asa Norte 2026" />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={handleProfileSave} className="px-3 py-2 rounded-xl border themed-button accent">Salvar perfil</button>
                <button onClick={handleLogout} className="px-3 py-2 rounded-xl border themed-button">Sair</button>
              </div>
              {authMessage && <p className="text-xs text-neutral-400">{authMessage}</p>}
            </div>
          ) : (
            <div className="mt-4 grid md:grid-cols-2 gap-3">
              {authMode === "register" && (
                <div>
                  <label className="block text-sm mb-1">Nome</label>
                  <input value={authForm.name} onChange={(e) => handleAuthInput("name", e.target.value)} className={`w-full rounded px-3 py-2 border themed-input ${authErrors.name ? "ring-1 ring-red-500" : ""}`} />
                  {authErrors.name && <p className="text-xs text-red-400 mt-1">{authErrors.name}</p>}
                </div>
              )}
              <div>
                <label className="block text-sm mb-1">E-mail</label>
                <input type="email" value={authForm.email} onChange={(e) => handleAuthInput("email", e.target.value)} className={`w-full rounded px-3 py-2 border themed-input ${authErrors.email ? "ring-1 ring-red-500" : ""}`} />
                {authErrors.email && <p className="text-xs text-red-400 mt-1">{authErrors.email}</p>}
              </div>
              <div>
                <label className="block text-sm mb-1">Senha</label>
                <div className="relative">
                  <input type={showPassword ? "text" : "password"} value={authForm.password} onChange={(e) => handleAuthInput("password", e.target.value)} className={`w-full rounded px-3 py-2 border themed-input pr-10 ${authErrors.password ? "ring-1 ring-red-500" : ""}`} />
                  <button type="button" onClick={() => setShowPassword((prev) => !prev)} className="absolute inset-y-0 right-2 text-xs text-neutral-400 hover:text-neutral-200">{showPassword ? "Ocultar" : "Mostrar"}</button>
                </div>
                {authErrors.password && <p className="text-xs text-red-400 mt-1">{authErrors.password}</p>}
              </div>
              <div className="flex items-end">
                {authMode === "login" ? (
                  <button onClick={handleLogin} className="px-3 py-2 rounded-xl border themed-button accent w-full">Entrar</button>
                ) : (
                  <button onClick={handleRegister} className="px-3 py-2 rounded-xl border themed-button accent w-full">Criar conta</button>
                )}
              </div>
              <div className="col-span-full flex flex-wrap items-center gap-3 text-sm mt-2">
                {authMode === "login" && (
                  <>
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="accent-teal-500" />
                      Lembrar acesso
                    </label>
                    {users.length > 0 && (
                      <div className="flex items-center gap-2">
                        <select value={selectedUserShortcut} onChange={(e) => setSelectedUserShortcut(e.target.value)} className="rounded px-3 py-1 border themed-input text-sm">
                          <option value="">Selecione perfil salvo</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                          ))}
                        </select>
                        <button type="button" onClick={handleQuickLogin} className="px-2 py-1 rounded border themed-button text-xs">Preencher</button>
                      </div>
                    )}
                  </>
                )}
              </div>
              {authMessage && <p className="text-xs text-neutral-400 col-span-full mt-1">{authMessage}</p>}
            </div>
          )}
        </section>

        {!isAuthenticated ? (
          <div className="bg-neutral-900 rounded-2xl p-6 shadow text-center text-sm text-neutral-300">
            Faça login ou crie sua conta para acessar os simuladores completos.
          </div>
        ) : (
          <>

        <div className="flex flex-wrap gap-2 mb-6">
          {[
            { id: "imovel", label: "Plano do Imóvel" },
            { id: "dashboards", label: "Dashboards" },
            { id: "investimento", label: "Investimento / Renda Extra" },
            { id: "organizacao", label: "Organização de Contas" },
            { id: "ia", label: "IA & Automação" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl border themed-tab ${activeTab === tab.id ? "active" : ""}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "imovel" && (
          <>
        {/* Perfil financeiro e descontos */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow mb-6 themed-card">
          <h2 className="text-xl font-semibold mb-3">Seu Perfil Financeiro</h2>
          <div className="grid md:grid-cols-5 gap-3">
            <div><label className="block text-sm mb-1">Renda bruta (R$/mês)</label><input type="number" value={rendaBrutaMensal} onChange={(e) => setRendaBrutaMensal(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div><label className="block text-sm mb-1">Descontos (%)</label><input type="number" value={descontosPct} onChange={(e) => setDescontosPct(Math.max(0, parseFloat(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div className="flex items-end text-sm text-neutral-300">Renda líquida estimada: <strong className="ml-1">{brl(rendaLiquidaEst)}</strong></div>
          </div>
        </section>

        {/* Estilo de vida */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow mb-6 themed-card">
          <h2 className="text-xl font-semibold mb-3">Estilo de Vida Atual</h2>
          <div className="grid md:grid-cols-5 gap-3">
            <div><label className="block text-sm mb-1">Carro (R$)</label><input type="number" value={carro} onChange={(e) => setCarro(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div><label className="block text-sm mb-1">Lazer (R$)</label><input type="number" value={lazer} onChange={(e) => setLazer(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div><label className="block text-sm mb-1">Vida básica (R$)</label><input type="number" value={vidaBasica} onChange={(e) => setVidaBasica(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div><label className="block text-sm mb-1">Streaming (R$)</label><input type="number" value={streaming} onChange={(e) => setStreaming(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div><label className="block text-sm mb-1">Outros (R$)</label><input type="number" value={outros} onChange={(e) => setOutros(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
          </div>
          <p className="text-sm text-neutral-300 mt-2">Total estilo de vida: <strong>{brl(lifestyleTotal)}</strong></p>
        </section>

        {/* Parâmetros do imóvel */}
        <section className="grid md:grid-cols-2 gap-4">
          <div className="bg-neutral-900 rounded-2xl p-4 shadow themed-card">
            <h2 className="text-xl font-semibold mb-3">Imóvel Alvo (Cenário A)</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-sm mb-1">Valor do imóvel: {brl(valorImovelA)}</label><input type="range" min={250000} max={350000} step={5000} value={valorImovelA} onChange={(e) => setValorImovelA(parseInt(e.target.value))} className="w-full" /></div>
              <div><label className="block text-sm mb-1">Entrada (%) — {pct(entradaPctA)}</label><input type="range" min={10} max={50} step={1} value={entradaPctA} onChange={(e) => setEntradaPctA(parseInt(e.target.value))} className="w-full" /></div>
              <div><label className="block text-sm mb-1">Taxa anual (%) — {annualRatePctA.toFixed(2)}%</label><input type="range" min={8} max={14} step={0.1} value={annualRatePctA} onChange={(e) => setAnnualRatePctA(parseFloat(e.target.value))} className="w-full" /></div>
              <div><label className="block text-sm mb-1">Prazo (meses)</label><input type="number" value={monthsA} onChange={(e) => setMonthsA(Math.min(420, Math.max(60, parseInt(e.target.value) || 0)))} className="w-full rounded px-3 py-2 border themed-input" /></div>
              <div><label className="block text-sm mb-1">Método</label><select className="w-full rounded px-3 py-2 border themed-input" value={methodA} onChange={(e) => setMethodA(e.target.value)}><option value="SAC">SAC</option><option value="PRICE">PRICE</option></select></div>
              <div><label className="block text-sm mb-1">Área</label><select className="w-full rounded px-3 py-2 border themed-input" value={areaA} onChange={(e) => onAreaChangeA(e.target.value)}>{Object.keys(areaPresets).map((k) => (<option key={k} value={k}>{k}</option>))}</select></div>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-3">
              <div><label className="block text-sm mb-1">Condomínio (min)</label><input type="number" value={condoMinA} onChange={(e) => setCondoMinA(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
              <div><label className="block text-sm mb-1">Condomínio (max)</label><input type="number" value={condoMaxA} onChange={(e) => setCondoMaxA(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
              <div><label className="block text-sm mb-1">Utilities (R$)</label><input type="number" value={otherBillsA} onChange={(e) => setOtherBillsA(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div><label className="block text-sm mb-1">Amortização extra mensal (R$)</label><input type="number" value={extraMonthlyA} onChange={(e) => setExtraMonthlyA(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
              <div><label className="block text-sm mb-1">Amortização extra anual (R$)</label><input type="number" value={extraAnnualA} onChange={(e) => setExtraAnnualA(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">{[250000, 300000, 350000].map((v) => (<button key={v} onClick={() => setValorImovelA(v)} className="px-3 py-2 rounded-xl border themed-button">Preset {brl(v)}</button>))}</div>
          </div>

          {/* Resumo + KPIs */}
          <div className="bg-neutral-900 rounded-2xl p-4 shadow themed-card">
            <h3 className="text-lg font-semibold mb-2">Resumo & KPIs</h3>
            <ul className="space-y-1 text-sm">
              <li><span className="text-neutral-400">Entrada:</span> <strong>{brl(entradaA)} ({entradaPctA}%)</strong></li>
              <li><span className="text-neutral-400">Custos iniciais (ITBI+Cartório):</span> <strong>{brl(custosIniciaisA)}</strong></li>
              <li><span className="text-neutral-400">1ª parcela:</span> <strong>{brl(primeiraParcelaA)}</strong></li>
              <li><span className="text-neutral-400">DTI (parcela/renda):</span> <strong>{(insightsA.dti * 100).toFixed(1)}%</strong> {insightsA.dti > 0.3 ? "⚠️" : "✅"}</li>
              <li><span className="text-neutral-400">Sufoco mensal:</span> <strong style={{color: sufocoMensal<0?"#ef4444":"#22c55e"}}>{brl(sufocoMensal)}</strong></li>
              <li><span className="text-neutral-400">Salário bruto necessário (motor reverso):</span> <strong>{brl(salarioReverso)}</strong></li>
            </ul>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button onClick={exportResumoCSV} className="px-3 py-2 rounded-xl border themed-button w-full">Exportar Resumo (.csv)</button>
              <button onClick={exportScheduleCSV} className="px-3 py-2 rounded-xl border themed-button w-full">Exportar Cronograma (.csv)</button>
            </div>
          </div>
        </section>

        {/* Gráfico Sufoco Mensal */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card">
          <h3 className="text-lg font-semibold mb-2">Sufoco Mensal — Comprometimento da Renda</h3>
          <div className="w-full h-72">
            <ResponsiveContainer>
              <ComposedChart data={sufocoData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.cardBorder} />
                <XAxis dataKey="nome" stroke={theme.muted} />
                <YAxis stroke={theme.muted} />
                <Tooltip formatter={(v, n) => n === "RendaLiquida" ? brl(Number(v)) : brl(Number(v))} contentStyle={chartTooltipStyle} />
                <Legend />
                <Bar stackId="custo" dataKey="Parcela" name="Parcela Imóvel" />
                <Bar stackId="custo" dataKey="CasaFixa" name="Casa Fixa (condo+IPTU+util)" />
                <Bar stackId="custo" dataKey="Carro" name="Carro" />
                <Bar stackId="custo" dataKey="VidaBasica" name="Vida Básica" />
                <Bar stackId="custo" dataKey="Lazer" name="Lazer/Outros" />
                <Line type="monotone" dataKey="RendaLiquida" name="Renda Líquida" dot={false} />
                <ReferenceLine y={rendaLiquidaEst} stroke={theme.muted} strokeDasharray="4 4" label={{ value: "Renda líquida", position: "top", fill: theme.muted }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Gráficos do financiamento (A) */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card">
          <h3 className="text-lg font-semibold mb-2">Evolução das Parcelas (A) – primeiros 60 meses</h3>
          <div className="w-full h-72">
            <ResponsiveContainer>
              <LineChart data={chartParcelasA} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.cardBorder} />
                <XAxis dataKey="mes" stroke={theme.muted} />
                <YAxis stroke={theme.muted} />
                <Tooltip formatter={(v) => brl(Number(v))} labelFormatter={(l) => `Mês ${l}`} contentStyle={chartTooltipStyle} />
                <Line type="monotone" dataKey="Parcela" dot={false} />
                <Line type="monotone" dataKey="Juros" dot={false} />
                <Line type="monotone" dataKey="Amortizacao" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="w-full h-56 mt-4">
            <ResponsiveContainer>
              <AreaChart data={chartSaldoA} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.cardBorder} />
                <XAxis dataKey="mes" stroke={theme.muted} />
                <YAxis stroke={theme.muted} />
                <Tooltip formatter={(v) => brl(Number(v))} contentStyle={chartTooltipStyle} />
                <Area type="monotone" dataKey="Saldo" name="Saldo Devedor" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Tabela 12 meses */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 overflow-x-auto themed-card">
          <h3 className="text-lg font-semibold mb-2">Cronograma — 12 primeiros meses (A)</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-neutral-400"><th className="py-2">Mês</th><th>Parcela</th><th>Amortização</th><th>Juros</th><th>Saldo Devedor</th></tr>
            </thead>
            <tbody>
              {scheduleA.slice(0, 12).map((r) => (
                <tr key={r.mes} className="border-t border-neutral-800"><td className="py-2">{r.mes}</td><td>{brl(r.parcela)}</td><td>{brl(r.amort)}</td><td>{brl(r.juros)}</td><td>{brl(r.saldo)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        </>
        )}

        {activeTab === "ia" && (
          <>
        {/* Agente Local */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow themed-card">
          <h3 className="text-lg font-semibold mb-1">Agente Local — Coach On-Device</h3>
          <p className="text-sm text-neutral-300 mb-3">Simula o SLM embarcado que classifica transações e gera alertas rápidos sem enviar dados para a nuvem.</p>
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm mb-1">Descrição</label>
              <input value={localAgentInput} onChange={(e) => setLocalAgentInput(e.target.value)} placeholder="Ex.: R$ 50 Outback" className="w-full rounded px-3 py-2 border themed-input" />
            </div>
            <div>
              <label className="block text-sm mb-1">Valor (R$)</label>
              <input type="number" value={localAgentAmount} onChange={(e) => setLocalAgentAmount(e.target.value)} placeholder="50" className="w-full rounded px-3 py-2 border themed-input" />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={runLocalAgent} className="px-3 py-2 rounded-xl border themed-button">Classificar & Alertar</button>
            <button onClick={() => setLocalMemory([])} className="px-3 py-2 rounded-xl border themed-button">Limpar memória local</button>
          </div>
          {localAgentResponse && (
            <div className="mt-3 p-3 rounded-xl border themed-card text-sm">
              <p><strong>Categoria:</strong> {localAgentResponse.category}</p>
              <p><strong>Insight:</strong> {localAgentResponse.insight}</p>
            </div>
          )}
          <div className="mt-4">
            <h4 className="text-sm font-semibold mb-2">Limites personalizados por categoria</h4>
            <div className="grid md:grid-cols-3 gap-3">
              {Object.entries(baselineBudgetTargets).map(([cat, base]) => (
                <div key={cat} className="p-3 rounded-xl border themed-chip text-sm space-y-1">
                  <p className="font-semibold">{cat}</p>
                  <input
                    type="number"
                    min={0}
                    value={customBudgetTargets[cat] ?? ""}
                    onChange={(e) => updateCustomBudget(cat, e.target.value)}
                    placeholder={Math.round(base)}
                    className="w-full rounded px-2 py-1 border themed-input text-sm"
                  />
                  <p className="text-xs text-neutral-500">Base atual: {brl(base)}</p>
                </div>
              ))}
            </div>
            <button onClick={resetCustomBudgets} className="mt-3 px-3 py-2 rounded-xl border themed-button">Resetar personalizações</button>
          </div>
          <div className="mt-4">
            <h4 className="text-sm font-semibold mb-2">Memória recente (on-device)</h4>
            {localMemory.length === 0 ? (
              <p className="text-sm text-neutral-500">Ainda sem registros — o modelo aprende com suas próximas classificações.</p>
            ) : (
              <ul className="text-sm text-neutral-300 space-y-2 max-h-48 overflow-auto pr-2">
                {localMemory.map((entry, idx) => (
                  <li key={idx} className="p-2 rounded-xl border themed-chip">
                    <span className="font-semibold">{entry.category}</span> — {entry.description} ({brl(entry.amount)}) • {new Date(entry.timestamp).toLocaleDateString()}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mt-4">
            <h4 className="text-sm font-semibold mb-2">Próximas contas (10 dias)</h4>
            {upcomingBills.length === 0 ? (
              <p className="text-sm text-neutral-500">Nenhum vencimento nos próximos dias.</p>
            ) : (
              <ul className="text-sm text-neutral-300 space-y-1">
                {upcomingBills.map((bill) => (
                  <li key={bill.id} className="p-2 rounded-xl border themed-chip">
                    {bill.description} — {brl(bill.amount)} • vence em {bill.diffDays === 0 ? "hoje" : `${bill.diffDays}d`}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* IA — Esquemático do App */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card">
          <h3 className="text-lg font-semibold mb-1">IA — Esquemático do App</h3>
          <p className="text-sm text-neutral-300 mb-3">Use o mesmo endpoint/modelo para pedir um blueprint rápido das telas e fluxos. O contexto financeiro atual é enviado automaticamente.</p>
          <textarea
            rows={3}
            value={schematicPrompt}
            onChange={(e) => setSchematicPrompt(e.target.value)}
            placeholder="Descreva o app ou funcionalidade que deseja esquematizar."
            className="w-full rounded px-3 py-2 border themed-input"
          ></textarea>
          <div className="mt-2 flex gap-2">
            <button onClick={generateAppSchematic} disabled={schematicLoading} className="px-3 py-2 rounded-xl border themed-button">
              {schematicLoading ? "Gerando..." : "Gerar esquemático"}
            </button>
            <button onClick={() => setSchematicResponse("")} className="px-3 py-2 rounded-xl border themed-button">Limpar</button>
          </div>
          {schematicResponse && (
            <div className="mt-3 p-3 rounded-xl border themed-card text-sm whitespace-pre-wrap">
              {schematicResponse}
            </div>
          )}
        </section>

        {/* IA — Chat Consultor */}
        <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card">
          <h3 className="text-lg font-semibold mb-2">IA — Mentor Financeiro Realista</h3>
          <div className="grid md:grid-cols-4 gap-3 mb-3">
            <div><label className="block text-sm mb-1">Endpoint LLM</label><input placeholder="https://api.openai.com/v1/chat/completions" value={llmUrl} onChange={(e) => setLlmUrl(e.target.value)} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div><label className="block text-sm mb-1">API Key</label><input type="password" value={llmApiKey} onChange={(e) => setLlmApiKey(e.target.value)} className="w-full rounded px-3 py-2 border themed-input" /></div>
            <div><label className="block text-sm mb-1">Modelo</label><input value={llmModel} onChange={(e) => setLlmModel(e.target.value)} className="w-full rounded px-3 py-2 border themed-input" /></div>
          </div>
          <textarea rows={3} placeholder="Pergunte algo — ex.: Três planos para viabilizar em 12–18 meses sem sair do centro." value={chatQ} onChange={(e) => setChatQ(e.target.value)} className="w-full rounded px-3 py-2 border themed-input"></textarea>
          <div className="mt-2 flex gap-2">
            <button onClick={askLLM} disabled={chatLoading} className="px-3 py-2 rounded-xl border themed-button">{chatLoading ? "Consultando..." : "Enviar"}</button>
            <button onClick={() => setChatMsgs([])} className="px-3 py-2 rounded-xl border themed-button">Limpar</button>
          </div>
          <div className="mt-3 space-y-2 text-sm">
            {chatMsgs.map((m, i) => (
              <div
                key={i}
                className={`p-2 rounded-xl border ${m.role === "user" ? "themed-chip" : "themed-card"}`}
              >
                <strong className="mr-1">{m.role === "user" ? "Você:" : "Assistente:"}</strong>{m.content}
              </div>
            ))}
          </div>
          <p className="text-xs text-neutral-500 mt-2">O contexto numérico do seu cenário é enviado automaticamente no prompt.</p>
        </section>

        <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card space-y-4">
          <div>
            <h3 className="text-lg font-semibold mb-1">Agente Financeiro Pessoal — Arquitetura Híbrida</h3>
            <p className="text-sm text-neutral-300">Fluxo resumido de processamento local versus nuvem:</p>
            <ul className="mt-2 text-sm text-neutral-300 list-disc list-inside space-y-1">
              <li><strong>On-Device (Primário):</strong> capta inputs, cifra e armazena em SQLite/Realm, roda SLM (Phi-3/Gemma/Llama.cpp) para categorização e coach proativo, executa previsões de séries temporais via Core ML / TensorFlow Lite e mantém memória vetorial local.</li>
              <li><strong>Edge Sync Opcional:</strong> sincroniza metadados agregados quando autorizado e consulta APIs públicas (Selic, inflação) sempre com payload cifrado de ponta a ponta.</li>
              <li><strong>Nuvem Assistida:</strong> hospeda modelos maiores e distribui pesos/heurísticas; recebe somente resumos anônimos (perfil, faixa de renda) e nunca dados financeiros crus.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold mb-1 text-base">System Prompt — SLM Local</h4>
            <pre className="text-xs rounded-xl border themed-card p-3 whitespace-pre-wrap">
{`Você é o Agente Financeiro pessoal do usuário.
Regras:
1. Trabalhe somente com o contexto local recebido; nunca envie dados para fora.
2. Classifique transações em UMA categoria: Habitação, Mercado, Lazer/Restaurante, Transporte, Investimentos, Saúde, Outros. Se não souber, responda “Outros (rever)”.
3. Gere alertas ou dicas curtas (máx. 2 frases) usando orçamento, metas e padrões aprendidos.
4. Formato: 
   Categoria: …
   Insight: …
5. Aprenda toda correção de categoria associando o texto bruto à nova categoria.`}
            </pre>
          </div>

          <div>
            <h4 className="font-semibold mb-1 text-base">Estratégia de Memória Local</h4>
            <p className="text-sm text-neutral-300">O agente grava cada interação relevante em banco local criptografado e mantém embeddings 100% on-device.</p>
            <ul className="mt-2 text-sm text-neutral-300 list-disc list-inside space-y-1">
              <li><strong>Banco seguro + embeddings:</strong> metas (“apê na Asa Norte”), correções e padrões viram documentos versionados + vetores (FAISS/SQLite FTS) usando encoder mini.</li>
              <li><strong>RAG pessoal:</strong> cada resposta consulta top-k memórias similares para recuperar preferências e limites antes de rodar o SLM.</li>
              <li><strong>Aprendizado contínuo:</strong> feedbacks atualizam pesos locais (regressão/logit simples) e confiança das categorias; apenas pacotes de modelos genéricos descem da nuvem quando permitido.</li>
            </ul>
          </div>
        </section>
          </>
        )}

        {activeTab === "dashboards" && (
          <>
            <section className="bg-neutral-900 rounded-2xl p-4 shadow themed-card">
              <h2 className="text-xl font-semibold mb-4">Radar Financeiro</h2>
              <div className="grid md:grid-cols-4 gap-3">
                {dashboardCards.map((card) => (
                  <div key={card.title} className="p-3 rounded-xl border themed-chip text-sm">
                    <p className="text-neutral-400">{card.title}</p>
                    <p className="text-2xl font-bold">{card.value}</p>
                    <p className="text-xs text-neutral-500">{card.helper}</p>
                  </div>
                ))}
              </div>
              {currentUser && (
                <p className="text-xs text-neutral-400 mt-3">Perfil: {currentUser.name} — {currentUser.bio || "Defina um objetivo no perfil"}{lastLoginAt && ` • Sessão iniciada às ${new Date(lastLoginAt).toLocaleTimeString()}`}</p>
              )}
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card">
              <h3 className="text-lg font-semibold mb-2">Planejado vs. Contas por mês</h3>
              <div className="w-full h-80">
                <ResponsiveContainer>
                  <LineChart data={dashboardsMonthlyTotals} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.cardBorder} />
                    <XAxis dataKey="month" stroke={theme.muted} />
                    <YAxis stroke={theme.muted} />
                    <Tooltip formatter={(v) => brl(Number(v))} contentStyle={chartTooltipStyle} />
                    <Line type="monotone" dataKey="Planilha" stroke="#34d399" strokeWidth={2} />
                    <Line type="monotone" dataKey="Contas" stroke="#f472b6" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card">
              <h3 className="text-lg font-semibold mb-2">Categorias que mais pesam</h3>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="h-72">
                  <ResponsiveContainer>
                    <BarChart data={categoryPlanTotals.slice(0, 6)} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme.cardBorder} />
                      <XAxis type="number" stroke={theme.muted} />
                      <YAxis type="category" dataKey="category" stroke={theme.muted} width={110} />
                      <Tooltip formatter={(v) => brl(Number(v))} contentStyle={chartTooltipStyle} />
                      <Bar dataKey="total" name="Planejado" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 text-sm text-neutral-300">
                  {categoryPlanTotals.slice(0, 4).map((item) => {
                    const pctShare = spreadsheetTotals.annual > 0 ? ((item.total / spreadsheetTotals.annual) * 100).toFixed(1) : "0";
                    return (
                      <div key={item.category} className="p-3 rounded-xl border themed-chip">
                        <div className="flex justify-between text-xs text-neutral-400">
                          <span>{item.category}</span>
                          <span>{pctShare}% do planejado</span>
                        </div>
                        <div className="h-2 bg-neutral-800 rounded-full mt-2">
                          <div className="h-full rounded-full" style={{ width: `${pctShare}%`, backgroundColor: theme.accent }}></div>
                        </div>
                        <p className="text-sm mt-1">{brl(item.total)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card overflow-x-auto">
              <h3 className="text-lg font-semibold mb-2">Agenda imediata</h3>
              {upcomingBills.length === 0 ? (
                <p className="text-sm text-neutral-500">Sem vencimentos críticos nos próximos 10 dias.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-neutral-400"><th className="py-2">Conta</th><th>Valor</th><th>Vencimento</th><th>Categoria</th></tr>
                  </thead>
                  <tbody>
                    {upcomingBills.map((bill) => (
                      <tr key={bill.id} className="border-t border-neutral-800">
                        <td className="py-2">{bill.description}</td>
                        <td>{brl(bill.amount)}</td>
                        <td>{bill.diffDays === 0 ? "Hoje" : `Em ${bill.diffDays} dia(s)`}</td>
                        <td>{bill.category}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}

        {activeTab === "organizacao" && (
          <>
            <section className="bg-neutral-900 rounded-2xl p-4 shadow themed-card">
              <h2 className="text-xl font-semibold mb-2">Planilha do Mês — Contas & Obrigações</h2>
              <p className="text-sm text-neutral-300 mb-4">Centralize vencimentos e recorrências. O histórico fica salvo localmente (navegador) para que o agente aprenda seus compromissos.</p>
              <div className="grid md:grid-cols-3 gap-3">
                <div><label className="block text-sm mb-1">Descrição</label><input value={newBudgetEntry.description} onChange={(e) => handleNewBudgetEntryChange("description", e.target.value)} className="w-full rounded px-3 py-2 border themed-input" placeholder="Ex.: Seguro carro" /></div>
                <div><label className="block text-sm mb-1">Categoria</label><select value={newBudgetEntry.category} onChange={(e) => handleNewBudgetEntryChange("category", e.target.value)} className="w-full rounded px-3 py-2 border themed-input">{agentCategories.map((cat) => (<option key={cat} value={cat}>{cat}</option>))}</select></div>
                <div><label className="block text-sm mb-1">Valor (R$)</label><input type="number" value={newBudgetEntry.amount} onChange={(e) => handleNewBudgetEntryChange("amount", e.target.value)} className="w-full rounded px-3 py-2 border themed-input" placeholder="350" /></div>
                <div><label className="block text-sm mb-1">Dia vencimento</label><input type="number" min={1} max={31} value={newBudgetEntry.dueDay} onChange={(e) => handleNewBudgetEntryChange("dueDay", e.target.value)} className="w-full rounded px-3 py-2 border themed-input" /></div>
                <div><label className="block text-sm mb-1">Mês inicial</label><input type="number" min={1} max={12} value={newBudgetEntry.startMonth} onChange={(e) => handleNewBudgetEntryChange("startMonth", e.target.value)} className="w-full rounded px-3 py-2 border themed-input" /></div>
                <div><label className="block text-sm mb-1">Recorrência</label><select value={newBudgetEntry.recurrence} onChange={(e) => handleNewBudgetEntryChange("recurrence", e.target.value)} className="w-full rounded px-3 py-2 border themed-input">{Object.keys(recurrenceSteps).map((rec) => (<option key={rec} value={rec}>{rec}</option>))}</select></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={addBudgetEntry} className="px-4 py-2 rounded-xl border themed-button accent">Adicionar à planilha</button>
                <button onClick={() => setBudgetEntries([])} className="px-4 py-2 rounded-xl border themed-button">Limpar tudo</button>
              </div>
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card overflow-auto">
              <h3 className="text-lg font-semibold mb-2">Planilha Mensal Detalhada</h3>
              <p className="text-sm text-neutral-300 mb-3">Use como planilha de orçamento: defina valores para cada categoria em cada mês. O agente local usa esses números para calibrar alertas.</p>
              <div className="overflow-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-neutral-400">
                      <th className="py-2 pr-2">Categoria</th>
                      {monthNames.map((month) => (<th key={month} className="px-2 py-2">{month}</th>))}
                    </tr>
                  </thead>
                  <tbody>
                    {agentCategories.map((cat) => (
                      <tr key={cat} className="border-t border-neutral-800">
                        <td className="py-2 pr-2 font-semibold">{cat}</td>
                        {monthNames.map((_, idx) => (
                          <td key={idx} className="px-2 py-1">
                            <input
                              value={monthlySpreadsheet[cat]?.[idx] ?? ""}
                              onChange={(e) => updateMonthlySpreadsheet(cat, idx, e.target.value)}
                              className="w-full rounded px-2 py-1 border themed-input text-xs"
                              placeholder="0"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="border-t border-neutral-800 font-semibold">
                      <td className="py-2 pr-2">Total por mês</td>
                      {spreadsheetTotals.monthly.map((val, idx) => (
                        <td key={idx} className="px-2 py-1">{brl(val)}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                <span className="px-3 py-2 rounded-xl border themed-chip">Total anual: {brl(spreadsheetTotals.annual)}</span>
                <button onClick={exportMonthlySpreadsheetCSV} className="px-3 py-2 rounded-xl border themed-button accent">Exportar CSV</button>
                <button onClick={resetMonthlySpreadsheet} className="px-3 py-2 rounded-xl border themed-button">Resetar planilha</button>
              </div>
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card overflow-x-auto">
              <h3 className="text-lg font-semibold mb-2">Organização Mensal</h3>
              {monthlyOrganizedEntries.length === 0 ? (
                <p className="text-sm text-neutral-500">Sem lançamentos ainda. Adicione itens na planilha acima.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-neutral-400"><th className="py-2">Dia</th><th>Descrição</th><th>Categoria</th><th>Recorrência</th><th>Valor</th><th>Início</th><th></th></tr>
                  </thead>
                  <tbody>
                    {monthlyOrganizedEntries.map((entry) => (
                      <tr key={entry.id} className="border-t border-neutral-800">
                        <td className="py-2">{entry.dueDay}</td>
                        <td>{entry.description}</td>
                        <td>{entry.category}</td>
                        <td>{entry.recurrence}</td>
                        <td>{brl(entry.amount)}</td>
                        <td>{monthNames[(Math.max(1, entry.startMonth || 1) - 1)]}</td>
                        <td><button onClick={() => removeBudgetEntry(entry.id)} className="text-xs px-2 py-1 rounded border themed-button">Remover</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card overflow-x-auto">
              <h3 className="text-lg font-semibold mb-2">Visão Anual — Calendário de Pagamentos</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-neutral-400"><th className="py-2">Mês</th><th>Total previsto</th><th>Principais contas</th></tr>
                </thead>
                <tbody>
                  {annualPlan.map((row) => (
                    <tr key={row.month} className="border-t border-neutral-800">
                      <td className="py-2">{row.month}</td>
                      <td>{brl(row.total)}</td>
                      <td>
                        {row.items.slice(0, 3).map((item, idx) => (
                          <span key={idx} className="mr-2 text-xs inline-flex px-2 py-1 rounded-xl border themed-chip">{item.description}: {brl(item.amount)}</span>
                        ))}
                        {row.items.length > 3 && <span className="text-xs text-neutral-500">+{row.items.length - 3} outros</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 themed-card">
              <h3 className="text-lg font-semibold mb-2">Distribuição Anual por Categoria</h3>
              {Object.keys(annualCategoryTotals).length === 0 ? (
                <p className="text-sm text-neutral-500">Nenhum dado anual disponível.</p>
              ) : (
                <div className="grid md:grid-cols-3 gap-3">
                  {Object.entries(annualCategoryTotals).map(([category, total]) => (
                    <div key={category} className="p-3 rounded-xl border themed-chip text-sm">
                      <p className="font-semibold">{category}</p>
                      <p className="text-2xl font-bold">{brl(total)}</p>
                      <p className="text-xs text-neutral-500">Somando recorrências ao longo dos 12 meses.</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === "investimento" && (
          <>
            <section className="bg-neutral-900 rounded-2xl p-4 shadow mb-6 themed-card">
              <h2 className="text-xl font-semibold mb-2">Investimento & Renda Extra</h2>
              <p className="text-sm text-neutral-400 mb-4">Simule aportes recorrentes para criar renda passiva que reforça a entrada, amortizações extras ou o colchão de conforto.</p>
              <div className="grid md:grid-cols-5 gap-3">
                <div><label className="block text-sm mb-1">Capital inicial (R$)</label><input type="number" value={invCapitalInicial} onChange={(e) => setInvCapitalInicial(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
                <div><label className="block text-sm mb-1">Aporte mensal (R$)</label><input type="number" value={invAporteMensal} onChange={(e) => setInvAporteMensal(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
                <div><label className="block text-sm mb-1">Rentabilidade anual (%)</label><input type="number" value={invRentabilidadeAnual} onChange={(e) => setInvRentabilidadeAnual(Math.max(0, parseFloat(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
                <div><label className="block text-sm mb-1">Horizonte (meses)</label><input type="number" value={invMeses} onChange={(e) => setInvMeses(Math.max(1, parseInt(e.target.value) || 1))} className="w-full rounded px-3 py-2 border themed-input" /></div>
                <div><label className="block text-sm mb-1">Meta de renda extra (R$/m)</label><input type="number" value={invRendaExtraMeta} onChange={(e) => setInvRendaExtraMeta(Math.max(0, parseInt(e.target.value) || 0))} className="w-full rounded px-3 py-2 border themed-input" /></div>
              </div>
              <div className="grid md:grid-cols-3 gap-3 mt-4 text-sm">
                <div className="p-3 rounded-xl border themed-chip">
                  <p className="text-neutral-400">Patrimônio projetado</p>
                  <p className="text-2xl font-semibold">{brl(patrimonioProjetado)}</p>
                </div>
                <div className="p-3 rounded-xl border themed-chip">
                  <p className="text-neutral-400">Renda mensal potencial*</p>
                  <p className="text-2xl font-semibold">{brl(rendaExtraPotencial)}</p>
                  <p className="text-xs text-neutral-500 mt-1">*Estimando saque equivalente à rentabilidade mensal.</p>
                </div>
                <div className="p-3 rounded-xl border themed-chip">
                  <p className="text-neutral-400">Tempo para meta</p>
                  <p className="text-2xl font-semibold">{investimentoMetaMes ? `${investimentoMetaMes} meses` : "Meta não atingida"}</p>
                </div>
              </div>
              <ul className="mt-4 text-sm text-neutral-300 list-disc list-inside space-y-1">
                {investimentoInsights.map((tip, idx) => (<li key={idx}>{tip}</li>))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={exportResumoCSV} className="px-3 py-2 rounded-xl border themed-button">Exportar Resumo (com investimento)</button>
                <button onClick={exportInvestmentCSV} className="px-3 py-2 rounded-xl border themed-button">Exportar Linha do Tempo (.csv)</button>
              </div>
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow themed-card">
              <h3 className="text-lg font-semibold mb-2">Projeção dos aportes</h3>
              <div className="w-full h-80">
                <ResponsiveContainer>
                  <ComposedChart data={investmentProjection} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.cardBorder} />
                    <XAxis dataKey="mes" stroke={theme.muted} />
                    <YAxis yAxisId="left" stroke={theme.muted} />
                    <YAxis yAxisId="right" orientation="right" stroke={theme.muted} />
                    <Tooltip formatter={(value) => brl(Number(value))} labelFormatter={(label) => `Mês ${label}`} contentStyle={chartTooltipStyle} />
                    <Area yAxisId="left" type="monotone" dataKey="Patrimonio" name="Patrimônio acumulado" />
                    <Bar yAxisId="right" dataKey="RendaExtra" name="Renda extra mensal" barSize={18} />
                    {invRendaExtraMeta > 0 && (
                      <ReferenceLine
                        yAxisId="right"
                        y={invRendaExtraMeta}
                        stroke={theme.accent}
                        strokeDasharray="4 4"
                        label={{ value: `Meta renda extra (${brl(invRendaExtraMeta)})`, position: "insideTopRight", fill: theme.accent }}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-neutral-900 rounded-2xl p-4 shadow mt-6 overflow-x-auto themed-card">
              <h3 className="text-lg font-semibold mb-2">Linha do tempo — 12 primeiros meses</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-neutral-400"><th className="py-2">Mês</th><th>Patrimônio projetado</th><th>Renda extra estimada</th><th>Aporte acumulado</th></tr>
                </thead>
                <tbody>
                  {investmentProjection.slice(0, 12).map((row) => {
                    const aporteAcumulado = Math.round(invCapitalInicial + Math.max(0, invAporteMensal) * row.mes);
                    return (
                      <tr key={row.mes} className="border-t border-neutral-800">
                        <td className="py-2">{row.mes}</td>
                        <td>{brl(row.Patrimonio)}</td>
                        <td>{brl(row.RendaExtra)}</td>
                        <td>{brl(aporteAcumulado)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </>
        )}

        <footer className="mt-10 text-xs text-neutral-500">
          <p>v3.0 — SAC/PRICE, Motor Reverso, Sufoco Mensal, CSV/PDF, IA consultora. Próximos: FGTS periódico e comparador A/B com sufoco.</p>
        </footer>
          </>
        )}
      </div>
      </div>
    </>
  );
}
