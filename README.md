# Primeiro Imóvel — PRO (Web App)

Planejador financeiro completo para o **primeiro imóvel**, com:
- Simulação **SAC / PRICE**
- **Motor Reverso** (salário bruto necessário)
- **Sufoco Mensal** (gráfico empilhado + renda líquida)
- **IA consultora** (prompt configurável + endpoint OpenAI compatível)
- **Exportar CSV / PDF**

## 🔧 Rodando localmente

> Pré-requisitos: Node.js 18+

```bash
# Instalar dependências
npm install

# Rodar em desenvolvimento
npm run dev

# Build de produção
npm run build
npm run preview
```

Abra o endereço mostrado (geralmente `http://localhost:5173`).

## 🧠 IA Consultora

Preencha no rodapé do app:
- **Endpoint** (ex.: `https://api.openai.com/v1/chat/completions`)
- **API Key**
- **Modelo** (ex.: `gpt-4o-mini`)

O app envia automaticamente um **JSON do seu cenário** no prompt.

## 📦 Tech Stack
- Vite + React 18
- TailwindCSS
- Recharts (gráficos)
- jsPDF + html2canvas (PDF)

## 📜 Licença
MIT
