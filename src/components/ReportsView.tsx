import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FintrackData } from '../types';
import {
  formatGNF,
  getAvailableYears,
  getDateRangeForPeriod,
  todayISO,
} from '../utils/finance';
import {
  buildReportData,
  exportReportToExcel,
  exportReportToPDF,
  type ReportType,
} from '../utils/reports';

interface ReportsViewProps {
  data: FintrackData;
  ownerEmail: string;
}

const REPORT_TYPES: { id: ReportType; label: string; desc: string }[] = [
  { id: 'daily', label: 'Rapport quotidien', desc: 'Synthèse des opérations d’une journée' },
  { id: 'monthly', label: 'Rapport mensuel', desc: 'Bilan complet d’un mois' },
  { id: 'quarterly', label: 'Rapport trimestriel', desc: 'Analyse par trimestre' },
  { id: 'yearly', label: 'Rapport annuel', desc: 'Exercice financier complet' },
  { id: 'by_category', label: 'Par catégorie', desc: 'Répartition des dépenses' },
  { id: 'incomes', label: 'Rapport des revenus', desc: 'Détail des entrées' },
  { id: 'expenses', label: 'Rapport des dépenses', desc: 'Détail des sorties' },
  { id: 'savings', label: 'Rapport de l’épargne', desc: 'Versements et retraits' },
];

export function ReportsView({ data, ownerEmail }: ReportsViewProps) {
  const availableYears = useMemo(() => getAvailableYears(data), [data]);
  const [reportType, setReportType] = useState<ReportType>('monthly');
  const [refDate, setRefDate] = useState(todayISO());
  const [refQuarter, setRefQuarter] = useState(Math.floor(new Date().getMonth() / 3) + 1);
  const [refYear, setRefYear] = useState(new Date().getFullYear());
  const [customStart, setCustomStart] = useState(`${new Date().getFullYear()}-01-01`);
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [feedback, setFeedback] = useState('');

  const periodMode =
    reportType === 'daily'
      ? 'daily'
      : reportType === 'monthly'
        ? 'monthly'
        : reportType === 'quarterly'
          ? 'quarterly'
          : reportType === 'yearly'
            ? 'yearly'
            : 'custom';

  const range = useMemo(
    () => getDateRangeForPeriod(periodMode, refDate, refQuarter, refYear, customStart, customEnd),
    [periodMode, refDate, refQuarter, refYear, customStart, customEnd],
  );

  const report = useMemo(
    () => buildReportData(data, reportType, range.start, range.end, range.label),
    [data, reportType, range],
  );

  function handlePdf() {
    exportReportToPDF(report, ownerEmail);
    setFeedback('Export PDF généré et téléchargé.');
    setTimeout(() => setFeedback(''), 3000);
  }

  function handleExcel() {
    exportReportToExcel(report, ownerEmail);
    setFeedback('Export Excel (.xlsx) généré et téléchargé.');
    setTimeout(() => setFeedback(''), 3000);
  }

  return (
    <div className="space-y-6">
      {/* Report Type Selector */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {REPORT_TYPES.map((t) => {
          const active = reportType === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportType(t.id)}
              className={`rounded-2xl border p-3.5 text-left transition-colors ${
                active
                  ? 'border-[#0B4D2C] bg-[#072E1B] text-white'
                  : 'border-[#DCE3DF] bg-white text-[#111C16] hover:border-[#0B4D2C]/40 hover:bg-[#FAFBF9]'
              }`}
            >
              <div className="text-sm font-semibold">{t.label}</div>
              <div className={`mt-0.5 text-xs ${active ? 'text-[#C2DACB]' : 'text-[#5B6B62]'}`}>
                {t.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Period & Export Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#DCE3DF] bg-white p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap gap-3">
          {periodMode === 'daily' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4B5D53]">Journée</label>
              <input
                type="date"
                value={refDate}
                onChange={(e) => setRefDate(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
              />
            </div>
          ) : null}

          {periodMode === 'monthly' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4B5D53]">Mois</label>
              <input
                type="month"
                value={refDate.slice(0, 7)}
                onChange={(e) => setRefDate(`${e.target.value}-01`)}
                className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
              />
            </div>
          ) : null}

          {periodMode === 'quarterly' ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#4B5D53]">Trimestre</label>
                <select
                  value={refQuarter}
                  onChange={(e) => setRefQuarter(Number(e.target.value))}
                  className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                >
                  <option value={1}>T1 (Janv. – Mars)</option>
                  <option value={2}>T2 (Avr. – Juin)</option>
                  <option value={3}>T3 (Juil. – Sept.)</option>
                  <option value={4}>T4 (Oct. – Déc.)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#4B5D53]">Année</label>
                <select
                  value={refYear}
                  onChange={(e) => setRefYear(Number(e.target.value))}
                  className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : null}

          {periodMode === 'yearly' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4B5D53]">Année</label>
              <select
                value={refYear}
                onChange={(e) => setRefYear(Number(e.target.value))}
                className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {periodMode === 'custom' ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#4B5D53]">Du</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#4B5D53]">Au</label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                />
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handlePdf}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] whitespace-nowrap sm:flex-none"
          >
            <FileText className="h-4 w-4" />
            Exporter PDF
          </button>
          <button
            type="button"
            onClick={handleExcel}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#0B4D2C] bg-white px-4 py-2 text-sm font-semibold text-[#0B4D2C] hover:bg-[#EBF4EE] whitespace-nowrap sm:flex-none"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Exporter Excel
          </button>
        </div>
      </div>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">
          <Download className="h-4 w-4" />
          {feedback}
        </div>
      ) : null}

      {/* Report Preview */}
      <section className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        <div className="border-b border-[#E7ECE9] p-5">
          <h2 className="text-base font-semibold text-[#111C16]">{report.title}</h2>
          <p className="mt-0.5 text-xs text-[#5B6B62]">
            {report.periodLabel} · Devise : GNF · {report.rows.length} ligne{report.rows.length > 1 ? 's' : ''}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {report.summary.map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-[#E7ECE9] bg-[#F8FAF9] px-3.5 py-3"
              >
                <div className="text-xs text-[#5B6B62]">{s.label}</div>
                <div className="mt-1 font-mono text-sm font-semibold text-[#111C16] tabular-nums">
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E7ECE9] bg-[#F8FAF9] text-xs font-semibold text-[#4B5D53]">
              <tr>
                {report.columns.map((col, idx) => (
                  <th
                    key={col}
                    className={`whitespace-nowrap px-4 py-3 ${
                      col.includes('GNF') || col.includes('%') || idx === report.columns.length - 1
                        ? 'text-right'
                        : ''
                    }`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF]">
              {report.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={report.columns.length}
                    className="px-5 py-10 text-center text-sm text-[#5B6B62]"
                  >
                    Aucune donnée disponible pour ce rapport et cette période.
                  </td>
                </tr>
              ) : (
                report.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#FAFBF9]">
                    {row.map((cell, cIdx) => {
                      const col = report.columns[cIdx] || '';
                      const isMoney = typeof cell === 'number' && col.includes('GNF');
                      const isNumeric = typeof cell === 'number' || col.includes('%');
                      return (
                        <td
                          key={cIdx}
                          className={`whitespace-nowrap px-4 py-2.5 text-xs ${
                            isNumeric ? 'text-right font-mono tabular-nums' : 'text-[#2A3931]'
                          } ${isMoney ? 'font-semibold text-[#111C16]' : ''}`}
                        >
                          {isMoney ? formatGNF(cell as number) : String(cell)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
