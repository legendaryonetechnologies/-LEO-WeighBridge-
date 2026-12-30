import React, { useState } from 'react';
import { Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Modal, Button, Field, Select } from '../ui';
import { parseCsvOrExcelFile } from '../../lib/exporters';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  requiredFields: Array<{ key: string; label: string }>;
  onImportRows: (rows: Record<string, string>[]) => { imported: number; skipped: number; errors: string[] };
}

export function CsvImportModal({
  open,
  onClose,
  title,
  requiredFields,
  onImportRows,
}: CsvImportModalProps) {
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      const parsed = await parseCsvOrExcelFile(file);
      if (parsed.length === 0) {
        setError('No data rows found in the uploaded file.');
        return;
      }
      const cols = Object.keys(parsed[0]);
      setRawRows(parsed);
      setHeaders(cols);
      const autoMap: Record<string, string> = {};
      for (const rf of requiredFields) {
        const match = cols.find((c) => c.toLowerCase().replace(/\s|_/g, '') === rf.key.toLowerCase().replace(/\s|_/g, ''))
          ?? cols.find((c) => c.toLowerCase().includes(rf.key.toLowerCase().slice(0, 4)));
        if (match) autoMap[rf.key] = match;
      }
      setMapping(autoMap);
    } catch {
      setError('Failed to parse file. Please upload a valid CSV or Excel (.xlsx) file.');
    }
  };

  const handleCommit = () => {
    const missing = requiredFields.filter((f) => !mapping[f.key]);
    if (missing.length > 0) {
      setError(`Please map required column(s): ${missing.map((m) => m.label).join(', ')}`);
      return;
    }
    const mappedRows = rawRows.map((row) => {
      const out: Record<string, string> = {};
      for (const rf of requiredFields) {
        out[rf.key] = row[mapping[rf.key]] ?? '';
      }
      return out;
    });
    const res = onImportRows(mappedRows);
    setResult(res);
  };

  const resetAndClose = () => {
    setRawRows([]);
    setHeaders([]);
    setMapping({});
    setResult(null);
    setError(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={resetAndClose} title={title} subtitle="Upload CSV or Excel (.xlsx), map columns, preview and validate before import.">
      <div className="space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-[var(--border-color)] rounded-xl p-6 cursor-pointer hover:border-[#f97316] transition-colors bg-[var(--bg-subtle)]/50">
          <Upload className="w-6 h-6 text-[#f97316] mb-2" />
          <span className="text-sm font-semibold text-[var(--text-primary)]">Choose CSV or Excel file</span>
          <span className="text-xs text-[var(--text-muted)] mt-0.5">All validation runs locally in your browser.</span>
          <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFile} className="sr-only" />
        </label>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {headers.length > 0 && !result && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {requiredFields.map((rf) => (
                <Field key={rf.key} label={rf.label} required>
                  <Select
                    value={mapping[rf.key] ?? ''}
                    onChange={(e) => setMapping((m) => ({ ...m, [rf.key]: e.target.value }))}
                  >
                    <option value="">— Select column —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
            <div className="rounded-lg border border-[var(--border-color)] overflow-x-auto">
              <div className="px-3 py-2 bg-[var(--bg-subtle)] text-xs font-semibold">
                Preview ({rawRows.length} row(s) detected — showing first 3)
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-color)]">
                    {headers.slice(0, 6).map((h) => (
                      <th key={h} className="text-left px-3 py-2 font-semibold text-[var(--text-muted)]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rawRows.slice(0, 3).map((r, i) => (
                    <tr key={i} className="border-b border-[var(--border-color)] last:border-0">
                      {headers.slice(0, 6).map((h) => (
                        <td key={h} className="px-3 py-1.5 text-[var(--text-secondary)]">{r[h]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={resetAndClose}>Cancel</Button>
              <Button onClick={handleCommit}>Validate & Import {rawRows.length} Row(s)</Button>
            </div>
          </>
        )}

        {result && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Imported <strong>{result.imported}</strong> record(s), skipped <strong>{result.skipped}</strong> row(s).</span>
            </div>
            {result.errors.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs space-y-1 max-h-40 overflow-y-auto">
                <div className="font-semibold">Row-level messages:</div>
                {result.errors.map((err, i) => (
                  <div key={i}>• {err}</div>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={resetAndClose}>Done</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
