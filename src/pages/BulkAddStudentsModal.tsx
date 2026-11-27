import { useMemo, useState, type ChangeEvent } from 'react';
import { Select, Textarea } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
  Upload,
  ClipboardList,
  CheckCircle,
  XCircle,
  AlertTriangle,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { STUDENT_CLASSIFICATIONS, type Student, type StudentClassification, type CollectionActivity } from '@/types';

export interface BulkImportRow {
  last_name: string;
  first_name: string;
  middle_name: string;
  student_number: string;
  classification: StudentClassification;
  course_year: string;
  notes: string;
}

interface ImportResult {
  success: number;
  failed: number;
  errors: string[];
}

interface BulkAddStudentsModalProps {
  open: boolean;
  onClose: () => void;
  activeActivities: CollectionActivity[];
  existingStudents: Student[];
  onImport: (rows: BulkImportRow[], activityIds: string[], assignToActivities: boolean) => Promise<ImportResult>;
}

const COLUMN_KEYS = [
  { key: 'last_name', labels: ['Last Name', 'Last Name (required)', 'Surname', 'Last Name *'] },
  { key: 'first_name', labels: ['First Name', 'First Name (required)', 'Given Name', 'First Name *'] },
  { key: 'middle_name', labels: ['Middle Name', 'Middle Initial'] },
  { key: 'student_number', labels: ['Student Number', 'Student No', 'Number', 'ID No'] },
  { key: 'classification', labels: ['Classification', 'Class', 'Type'] },
  { key: 'course_year', labels: ['Course / Year', 'Course', 'Program'] },
  { key: 'notes', labels: ['Notes', 'Remarks', 'Notes / Remarks'] },
] as const;

const COLUMN_LABELS: Record<string, string> = {
  last_name: 'Last Name',
  first_name: 'First Name',
  middle_name: 'Middle Name',
  student_number: 'Student Number',
  classification: 'Classification',
  course_year: 'Course / Year',
  notes: 'Notes',
};

function emptyRow(): BulkImportRow {
  return {
    last_name: '',
    first_name: '',
    middle_name: '',
    student_number: '',
    classification: 'irregular',
    course_year: '',
    notes: '',
  };
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        values.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
  }
  values.push(current);
  return values;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ');
}

function matchColumnKey(header: string): typeof COLUMN_KEYS[number]['key'] | null {
  const normalized = normalizeHeader(header);
  for (const column of COLUMN_KEYS) {
    if (column.labels.some((label) => normalizeHeader(label) === normalized)) {
      return column.key;
    }
  }
  return null;
}

function detectMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const key of COLUMN_KEYS.map((c) => c.key)) {
    mapping[key] = 'unused';
  }
  for (const header of headers) {
    const matched = matchColumnKey(header);
    if (matched) {
      mapping[matched] = header.trim();
    }
  }
  return mapping;
}

function normalizeRow(values: string[], mapping: Record<string, string>): BulkImportRow {
  const row: BulkImportRow = emptyRow();
  const fieldKeys: Array<keyof BulkImportRow> = [
    'last_name',
    'first_name',
    'middle_name',
    'student_number',
    'course_year',
    'notes',
  ];
  for (const key of fieldKeys) {
    const source = mapping[key];
    if (source === 'unused') continue;
    const value = values[Number(source)] ?? '';
    if (key === 'classification') {
      const match = STUDENT_CLASSIFICATIONS.find(
        (c) => c.value.toLowerCase() === value.trim().toLowerCase()
      );
      row.classification = match?.value ?? 'irregular';
    } else {
      row[key] = value;
    }
  }
  return row;
}

function isDuplicate(row: BulkImportRow, existingActive: Student[]): boolean {
  const lowerLastName = row.last_name.trim().toLowerCase();
  const lowerFirstName = row.first_name.trim().toLowerCase();

  for (const student of existingActive) {
    const matchesName =
      student.last_name.toLowerCase() === lowerLastName && student.first_name.toLowerCase() === lowerFirstName;
    const matchesNumber =
      row.student_number !== '' &&
      student.student_number !== null &&
      student.student_number.toString() === row.student_number.trim();
    if (matchesName || matchesNumber) return true;
  }
  return false;
}

function validateRow(row: BulkImportRow): string[] {
  const errors: string[] = [];
  if (!row.last_name.trim()) errors.push('Last name is required');
  if (!row.first_name.trim()) errors.push('First name is required');
  return errors;
}

interface ParseResult {
  rows: BulkImportRow[];
  headers: string[];
  mapping: Record<string, string>;
  invalidRows: { row: BulkImportRow; errors: string[] }[];
}

function parseBulkText(text: string): ParseResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    return { rows: [], headers: [], mapping: {}, invalidRows: [] };
  }

  const firstLine = lines[0];
  const firstValues = parseCsvLine(firstLine);
  const headers = firstValues.map((h) => h.trim());
  const mapping = detectMapping(headers);

  const dataLines = lines.slice(1);
  const rows: BulkImportRow[] = [];
  const invalidRows: { row: BulkImportRow; errors: string[] }[] = [];

  for (const line of dataLines) {
    const values = parseCsvLine(line);
    const row = normalizeRow(values, mapping);
    const errors = validateRow(row);
    if (errors.length > 0) {
      invalidRows.push({ row, errors });
    } else {
      rows.push(row);
    }
  }

  return { rows, headers, mapping, invalidRows };
}

export function BulkAddStudentsModal({
  open,
  onClose,
  activeActivities,
  existingStudents,
  onImport,
}: BulkAddStudentsModalProps) {
  const [pastedText, setPastedText] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [activeTab, setActiveTab] = useState<'manual' | 'csv'>('manual');

  const activeStudents = useMemo(() => existingStudents.filter((s) => !s.is_archived), [existingStudents]);
  const activityIds = activeActivities.map((a) => a.id);

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      setPastedText(text);
      setActiveTab('csv');
      setImportResult(null);
    };
    reader.readAsText(file);
  };

  const parsed = useMemo(() => parseBulkText(pastedText), [pastedText]);
  const parsedRows = parsed.rows;
  const parsedInvalid = parsed.invalidRows;

  const normalizedRows = useMemo(() => {
    const dups = parsedRows.filter((r) => isDuplicate(r, activeStudents));
    const valid = parsedRows.filter((r) => !isDuplicate(r, activeStudents));
    return { rows: valid, duplicates: dups };
  }, [parsedRows, activeStudents]);

  const handleImport = async () => {
    setImporting(true);
    setImportResult(null);
    try {
      const result = await onImport(normalizedRows.rows, activityIds, true);
      setImportResult(result);
      setPastedText('');
      setImporting(false);
      onClose();
    } catch {
      setImporting(false);
    }
  };

  if (!open) return null;

  const columnOptions = COLUMN_KEYS.map((c) => ({ value: c.key, label: COLUMN_LABELS[c.key] ?? c.key }));

  return (
    <div>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
        <div
          className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Bulk Add Students</h2>
              <p className="text-sm text-gray-500 mt-0.5">
                Paste a list of students or upload a CSV. Each student is validated before import.
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <XCircle className="h-4 w-4 mr-1.5" /> Close
            </Button>
          </div>

          <div className="flex border-b border-gray-200">
            {(['manual', 'csv'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  activeTab === tab
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab === 'manual' ? 'Paste Rows' : 'Upload CSV'}
              </button>
            ))}
          </div>

          <div className="p-6 space-y-5">
            {activeTab === 'manual' ? (
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <ClipboardList className="h-4 w-4" /> Paste rows below
                </label>
                <p className="mt-1 text-xs text-gray-400">
                  Paste rows separated by new lines. Use tabs or commas between cells. Suggested columns:
                  Last Name, First Name, Middle Name, Student Number, Classification, Course / Year, Notes.
                </p>
                <Textarea
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder={'Last Name, First Name, Middle Name'}
                  rows={8}
                  className="font-mono text-sm"
                />
                <div className="flex flex-wrap items-center gap-3 mt-3">
                  <label className="flex items-center gap-1.5 text-sm text-gray-600">
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleFile}
                      className="hidden"
                    />
                    <Upload className="h-4 w-4" /> Upload CSV
                  </label>
                  <Button variant="outline" size="sm">
                    <FileText className="h-4 w-4 mr-1" /> Load a template
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const text = [
                        'Last Name, First Name, Middle Name, Student Number, Classification, Course / Year, Notes',
                        'Reyes, Juan, M., 2024101, Regular, BSIT 3-A, On leave',
                        'Santos, Maria, M., , Irregular, , Transferee',
                      ].join('\n');
                      setPastedText(text);
                      setActiveTab('manual');
                    }}
                  >
                    <RefreshCw className="h-4 w-4 mr-1" /> Sample data
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFile}
                  className="hidden"
                  id="csv-file"
                />
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <label htmlFor="csv-file" className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer">
                    <Upload className="h-4 w-4" /> Choose a CSV file
                  </label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const text = [
                        'Last Name, First Name, Middle Name, Student Number, Classification, Course / Year, Notes',
                        'Reyes, Juan, M., 2024101, Regular, BSIT 3-A, On leave',
                        'Santos, Maria, M., , Irregular, , Transferee',
                      ].join('\n');
                      setPastedText(text);
                      setActiveTab('manual');
                    }}
                  >
                    <FileText className="h-4 w-4 mr-1" /> Insert sample template
                  </Button>
                </div>
                <p className="text-xs text-gray-400 mb-2">
                  The first row is treated as the header. Columns are auto-detected by their names.
                </p>
                <Textarea
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder={'Last Name, First Name, Middle Name'}
                  rows={8}
                  className="font-mono text-sm"
                />
              </div>
            )}

            {pastedText && (
              <>
                <div className="rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-900">Column mapping</h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setMapping(detectMapping(parsed.headers))}
                    >
                      <RefreshCw className="h-3 w-3 mr-1" /> Reset
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {COLUMN_KEYS.map((col) => (
                      <div key={col.key} className="flex flex-col">
                        <label className="text-xs font-medium text-gray-500 mb-1">{COLUMN_LABELS[col.key]}</label>
                        <Select
                          value={mapping[col.key] ?? 'unused'}
                          onChange={(e) =>
                            setMapping((prev) => ({ ...prev, [col.key]: e.target.value }))
                          }
                          options={[
                            { value: 'unused', label: 'Untouched' },
                            ...columnOptions.map((o) => ({ value: o.value, label: o.label })),
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-900">Preview</h3>
                    <span className="text-xs text-gray-500">
                      Showing {normalizedRows.rows.length} valid, {normalizedRows.duplicates.length} duplicates, {parsedInvalid.length} invalid
                    </span>
                  </div>

                  {normalizedRows.duplicates.length > 0 && (
                    <div className="mb-3 flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-sm">
                      <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                      <span>{normalizedRows.duplicates.length} student(s) already exist (ignored).</span>
                    </div>
                  )}

                  {parsedInvalid.length > 0 && (
                    <div className="mb-3 flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                      <XCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                      <span>{parsedInvalid.length} row(s) failed validation.</span>
                    </div>
                  )}

                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-gray-50">
                        <tr className="text-left text-gray-500 uppercase text-xs">
                          <th className="px-3 py-2">Status</th>
                          {Object.entries(mapping)
                            .filter(([, v]) => v !== 'unused')
                            .map(([k]) => <th key={k} className="px-3 py-2">{COLUMN_LABELS[k]}</th>)}
                          <th className="px-3 py-2">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {normalizedRows.rows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                <CheckCircle className="h-3 w-3 mr-1" /> Valid
                              </span>
                            </td>
                            {Object.entries(mapping)
                              .filter(([, v]) => v !== 'unused')
                              .map(([k]) => (
                                <td key={k} className="px-3 py-2 font-mono text-xs text-gray-600">
                                  {row[k as keyof BulkImportRow] || '—'}
                                </td>
                              ))}
                            <td className="px-3 py-2 text-xs text-gray-400">Import</td>
                          </tr>
                        ))}
                        {normalizedRows.duplicates.map((row, idx) => (
                          <tr key={`dup-${idx}`}>
                            <td className="px-3 py-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                                <AlertTriangle className="h-3 w-3 mr-1" /> Duplicate
                              </span>
                            </td>
                            {Object.entries(mapping)
                              .filter(([, v]) => v !== 'unused')
                              .map(([k]) => (
                                <td key={k} className="px-3 py-2 font-mono text-xs text-gray-600">
                                  {row[k as keyof BulkImportRow] || '—'}
                                </td>
                              ))}
                            <td className="px-3 py-2 text-xs text-gray-400">Ignored</td>
                          </tr>
                        ))}
                        {parsedInvalid.map(({ row, errors }, idx) => (
                          <tr key={`inv-${idx}`}>
                            <td className="px-3 py-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                <XCircle className="h-3 w-3 mr-1" /> Invalid
                              </span>
                            </td>
                            {Object.entries(mapping)
                              .filter(([, v]) => v !== 'unused')
                              .map(([k]) => (
                                <td key={k} className="px-3 py-2 font-mono text-xs text-gray-600">
                                  {row[k as keyof BulkImportRow] || '—'}
                                </td>
                              ))}
                            <td className="px-3 py-2 text-xs text-red-600">{errors.join('; ')}</td>
                          </tr>
                        ))}
                        {normalizedRows.rows.length === 0 &&
                          normalizedRows.duplicates.length === 0 &&
                          parsedInvalid.length === 0 && (
                            <tr>
                              <td colSpan={Object.keys(mapping).filter((k) => mapping[k] !== 'unused').length + 2} className="px-3 py-8 text-center text-gray-500">
                                No data rows to import.
                              </td>
                            </tr>
                          )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <div className="text-sm text-gray-600">
                    {normalizedRows.rows.length > 0 && (
                      <span>
                        Ready to import <span className="font-semibold text-gray-900">{normalizedRows.rows.length}</span> student(s).
                      </span>
                    )}
                    {normalizedRows.duplicates.length > 0 && (
                      <span><span className="font-semibold text-amber-600">{normalizedRows.duplicates.length}</span> duplicate(s) ignored.</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={onClose} disabled={importing}>
                      Back
                    </Button>
                    {normalizedRows.rows.length > 0 && !importing && (
                      <Button variant="primary" onClick={handleImport}>
                        Confirm import
                      </Button>
                    )}
                    {importing && <span className="text-sm text-gray-500">Importing…</span>}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {importResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Import complete</h3>
            {importResult.success > 0 && (
              <div className="flex items-center gap-2 text-sm text-green-700 mb-2">
                <CheckCircle className="h-5 w-5 flex-shrink-0" />
                Imported <span className="font-semibold">{importResult.success}</span> student(s).
              </div>
            )}
            {importResult.failed > 0 && (
              <div className="flex items-center gap-2 text-sm text-red-700 mb-2">
                <XCircle className="h-5 w-5 flex-shrink-0" />
                Failed <span className="font-semibold">{importResult.failed}</span> student(s) due to:
              </div>
            )}
            <ul className="text-sm text-gray-600 space-y-1 max-h-40 overflow-y-auto">
              {importResult.errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
            <Button variant="primary" onClick={() => setImportResult(null)} className="mt-4 w-full">
              Close
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
