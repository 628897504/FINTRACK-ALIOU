import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { FintrackData } from '../types';
import {
  buildUnifiedLedger,
  computeGoalBalance,
  formatDateFR,
  formatGNF,
} from './finance';

export type ReportType =
  | 'daily'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'by_category'
  | 'incomes'
  | 'expenses'
  | 'savings';

export interface GeneratedReport {
  type: ReportType;
  title: string;
  periodLabel: string;
  filenameBase: string;
  summary: { label: string; value: string }[];
  columns: string[];
  rows: (string | number)[][];
}

export function buildReportData(
  data: FintrackData,
  type: ReportType,
  start: string,
  end: string,
  periodLabel: string,
): GeneratedReport {
  const incomes = data.incomes.filter((i) => i.date >= start && i.date <= end);
  const expenses = data.expenses.filter((e) => e.date >= start && e.date <= end);
  const savingTx = data.savingTransactions.filter((t) => t.date >= start && t.date <= end);

  const totalIn = incomes.reduce((a, b) => a + b.amount, 0);
  const totalOut = expenses.reduce((a, b) => a + b.amount, 0);
  const totalSavIn = savingTx.filter((t) => t.type === 'deposit').reduce((a, b) => a + b.amount, 0);
  const totalSavOut = savingTx.filter((t) => t.type === 'withdrawal').reduce((a, b) => a + b.amount, 0);
  const netSav = totalSavIn - totalSavOut;
  const netPeriod = totalIn - totalOut - netSav;

  const baseSlug = `fintrack-rapport-${type}-${start}-${end}`;

  if (type === 'by_category') {
    const map = new Map<string, { count: number; total: number }>();
    for (const exp of expenses) {
      const curr = map.get(exp.category) || { count: 0, total: 0 };
      curr.count += 1;
      curr.total += exp.amount;
      map.set(exp.category, curr);
    }
    const sorted = Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
    return {
      type,
      title: 'Rapport par catégorie de dépenses',
      periodLabel,
      filenameBase: baseSlug,
      summary: [
        { label: 'Total des dépenses', value: formatGNF(totalOut) },
        { label: 'Catégories actives', value: String(sorted.length) },
        { label: 'Nombre d’opérations', value: String(expenses.length) },
      ],
      columns: ['Catégorie', 'Opérations', 'Total (GNF)', 'Part (%)'],
      rows: sorted.map(([cat, info]) => [
        cat,
        info.count,
        info.total,
        totalOut > 0 ? `${((info.total / totalOut) * 100).toFixed(1)} %` : '0 %',
      ]),
    };
  }

  if (type === 'incomes') {
    return {
      type,
      title: 'Rapport détaillé des revenus',
      periodLabel,
      filenameBase: baseSlug,
      summary: [
        { label: 'Total des revenus', value: formatGNF(totalIn) },
        { label: 'Nombre d’encaissements', value: String(incomes.length) },
      ],
      columns: ['Date', 'Source', 'Description', 'Référence', 'Montant (GNF)'],
      rows: [...incomes]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((i) => [formatDateFR(i.date), i.source, i.description, i.reference || '—', i.amount]),
    };
  }

  if (type === 'expenses') {
    return {
      type,
      title: 'Rapport détaillé des dépenses',
      periodLabel,
      filenameBase: baseSlug,
      summary: [
        { label: 'Total des dépenses', value: formatGNF(totalOut) },
        { label: 'Nombre de dépenses', value: String(expenses.length) },
      ],
      columns: ['Date', 'Catégorie', 'Mode de paiement', 'Description', 'Observation', 'Montant (GNF)'],
      rows: [...expenses]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((e) => [
          formatDateFR(e.date),
          e.category,
          e.paymentMethod,
          e.description,
          e.observation || '—',
          e.amount,
        ]),
    };
  }

  if (type === 'savings') {
    const goalMap = new Map(data.savingGoals.map((g) => [g.id, g.name]));
    const totalAllGoals = data.savingGoals.reduce((acc, g) => acc + computeGoalBalance(data, g.id), 0);
    return {
      type,
      title: 'Rapport de l’épargne',
      periodLabel,
      filenameBase: baseSlug,
      summary: [
        { label: 'Versements de la période', value: formatGNF(totalSavIn) },
        { label: 'Retraits de la période', value: formatGNF(totalSavOut) },
        { label: 'Épargne nette période', value: formatGNF(netSav, true) },
        { label: 'Épargne cumulée totale', value: formatGNF(totalAllGoals) },
      ],
      columns: ['Date', 'Objectif', 'Type', 'Description', 'Référence', 'Montant (GNF)'],
      rows: [...savingTx]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((t) => [
          formatDateFR(t.date),
          goalMap.get(t.goalId) || 'Objectif supprimé',
          t.type === 'deposit' ? 'Versement' : 'Retrait',
          t.description,
          t.reference || '—',
          t.type === 'deposit' ? t.amount : -t.amount,
        ]),
    };
  }

  // daily, monthly, quarterly, yearly unified financial report
  const titleMap: Record<'daily' | 'monthly' | 'quarterly' | 'yearly', string> = {
    daily: 'Rapport financier quotidien',
    monthly: 'Rapport financier mensuel',
    quarterly: 'Rapport financier trimestriel',
    yearly: 'Rapport financier annuel',
  };

  const ledger = buildUnifiedLedger(data, incomes, expenses, savingTx);
  const kindLabel = (kind: string) => {
    if (kind === 'income') return 'Revenu';
    if (kind === 'expense') return 'Dépense';
    if (kind === 'saving_deposit') return 'Versement épargne';
    return 'Retrait épargne';
  };

  return {
    type,
    title: titleMap[type],
    periodLabel,
    filenameBase: baseSlug,
    summary: [
      { label: 'Total revenus', value: formatGNF(totalIn) },
      { label: 'Total dépenses', value: formatGNF(totalOut) },
      { label: 'Épargne nette', value: formatGNF(netSav) },
      { label: 'Solde de la période', value: formatGNF(netPeriod, true) },
    ],
    columns: ['Date', 'Type', 'Catégorie / Source', 'Détail', 'Mode / Objectif', 'Montant (GNF)'],
    rows: ledger.map((op) => [
      formatDateFR(op.date),
      kindLabel(op.kind),
      op.categoryOrSource,
      op.title,
      op.paymentMethodOrGoal,
      op.signedAmount,
    ]),
  };
}

export function exportReportToPDF(report: GeneratedReport, ownerEmail: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header bar in FINTRACK dark green
  doc.setFillColor(7, 46, 27);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('FINTRACK – Mon Budget Personnel', 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${report.title}  ·  ${report.periodLabel}`, 14, 19);
  doc.text(`Édité le ${new Date().toLocaleDateString('fr-FR')} · ${ownerEmail}`, pageWidth - 14, 19, {
    align: 'right',
  });

  // Summary strip
  let x = 14;
  const cardW = (pageWidth - 28 - (report.summary.length - 1) * 4) / report.summary.length;
  for (const metric of report.summary) {
    doc.setFillColor(244, 246, 245);
    doc.setDrawColor(218, 226, 221);
    doc.roundedRect(x, 32, cardW, 18, 2, 2, 'FD');
    doc.setTextColor(80, 96, 86);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(metric.label, x + 4, 39);
    doc.setTextColor(17, 28, 22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(metric.value, x + 4, 46);
    x += cardW + 4;
  }

  // Format numeric GNF cells for PDF display
  const formattedRows = report.rows.map((row) =>
    row.map((cell, idx) => {
      const colName = report.columns[idx] || '';
      if (typeof cell === 'number' && colName.includes('GNF')) {
        return formatGNF(cell);
      }
      return String(cell);
    }),
  );

  autoTable(doc, {
    startY: 56,
    head: [report.columns],
    body: formattedRows.length > 0 ? formattedRows : [['Aucune opération enregistrée pour cette période.', ...Array(report.columns.length - 1).fill('')]],
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [24, 36, 29],
    },
    headStyles: {
      fillColor: [11, 77, 44],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 249],
    },
    margin: { left: 14, right: 14 },
  });

  doc.save(`${report.filenameBase}.pdf`);
}

export function exportReportToExcel(report: GeneratedReport, ownerEmail: string): void {
  const wb = XLSX.utils.book_new();

  const summarySheetData = [
    ['FINTRACK – Mon Budget Personnel'],
    ['Rapport', report.title],
    ['Période', report.periodLabel],
    ['Compte', ownerEmail],
    ['Devise', 'Franc guinéen (GNF)'],
    ['Date d’export', new Date().toLocaleString('fr-FR')],
    [],
    ['Indicateur', 'Valeur'],
    ...report.summary.map((s) => [s.label, s.value]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
  wsSummary['!cols'] = [{ wch: 30 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Synthèse');

  const detailSheetData = [report.columns, ...report.rows];
  const wsDetails = XLSX.utils.aoa_to_sheet(detailSheetData);
  wsDetails['!cols'] = report.columns.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Détails');

  XLSX.writeFile(wb, `${report.filenameBase}.xlsx`);
}
