import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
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

const SAMPLE_TEXT = [
  'Last Name, First Name, Middle Name, Student Number, Classification, Course / Year, Notes',
  'Reyes, Juan, M., 2024101, Regular, BSIT 3-A, On leave',
  'Santos, Maria, M., , Irregular, , Transferee',
].join('\n');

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

function parseDelimitedLine(line: string, delimiter: string): string[] {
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
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      values.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current);
  return values;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ');
}

function matchColumnKey(header: string): (typeof COLUMN_KEYS)[number]['key'] | null {
  const normalized = normalizeHeader(header);
  for (const column of COLUMN_KEYS) {
    if (column.labels.some((label) => normalizeHeader(label) === normalized)) {
      return column.key;
    }
  }
  return null;
}

/**
 * Mapping stores the *column index* (as a string) for each application field,
 * or the literal `unused`. Storing header labels here was the original bug:
 * `Number('Last Name')` is NaN, so every imported row was empty.
 */
function detectMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const key of COLUMN_KEYS.map((c) => c.key)) {
    mapping[key] = 'unused';
  }
  headers.forEach((header, index) => {
    const matched = matchColumnKey(header);
    if (matched) mapping[matched] = String(index);
  });
  return mapping;
}

interface RawParse {
  headers: string[];
  dataLines: string[][];
  delimiter: string;
}

function parseRawText(text: string): RawParse {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '');

  if (lines.length === 0) {
    return { headers: [], dataLines: [], delimiter: ',' };
  }

  const delimiter = lines[0].includes('\t') && !lines[0].includes(',') ? '\t' : ',';
  const headers = parseDelimitedLine(lines[0], delimiter).map((header) => header.trim());
  const dataLines = lines.slice(1).map((line) => parseDelimitedLine(line, delimiter));
  return { headers, dataLines, delimiter };
}

function normalizeRow(values: string[], mapping: Record<string, string>): BulkImportRow {
  const row = emptyRow();
  for (const key of COLUMN_KEYS.map((c) => c.key)) {
    const source = mapping[key];
    if (!source || source === 'unused') continue;

    const index = Number(source);
    if (!Number.isInteger(index) || index < 0) continue;
    const value = (values[index] ?? '').trim();

    if (key === 'classification') {
      const match = STUDENT_CLASSIFICATIONS.find(
        (c) => c.value.toLowerCase() === value.toLowerCase() || c.label.toLowerCase() === value.toLowerCase()
      );
      row.classification = match?.value ?? 'irregular';
    } else {
      (row as unknown as Record<string, string>)[key] = value;
    }
  }
  return row;
}

function isDuplicateOfExisting(row: BulkImportRow, existingActive: Student[]): boolean {
  const lowerLastName = row.last_name.trim().toLowerCase();
  const lowerFirstName = row.first_name.trim().toLowerCase();
  const number = row.student_number.trim();

  for (const student of existingActive) {
    const matchesName =
      student.last_name.toLowerCase() === lowerLastName &&
      student.first_name.toLowerCase() === lowerFirstName;
    const matchesNumber =
      number !== '' && student.student_number !== null && student.student_number.toString() === number;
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

interface ParsedRows {
  rows: BulkImportRow[];
  invalidRows: { row: BulkImportRow; errors: string[] }[];
}

function buildRows(raw: RawParse, mapping: Record<string, string>): ParsedRows {
  const rows: BulkImportRow[] = [];
  const invalidRows: { row: BulkImportRow; errors: string[] }[] = [];

  for (const values of raw.dataLines) {
    const row = normalizeRow(values, mapping);
    const errors = validateRow(row);
    if (errors.length > 0) invalidRows.push({ row, errors });
    else rows.push(row);
  }

  return { rows, invalidRows };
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
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'manual' | 'csv'>('manual');
  const [assignToActivities, setAssignToActivities] = useState(true);

  const activeStudents = useMemo(() => existingStudents.filter((s) => !s.is_archived), [existingStudents]);
  const activityIds = activeActivities.map((a) => a.id);
  const raw = useMemo(() => parseRawText(pastedText), [pastedText]);
  const parsed = useMemo(() => buildRows(raw, mapping), [raw, mapping]);

  // Re-detect the mapping whenever the pasted/uploaded text changes.
  useEffect(() => {
    setMapping(detectMapping(raw.headers));
    setImportResult(null);
    setError(null);
  }, [raw.headers]);

  const normalizedRows = useMemo(() => {
    const seenNames = new Set<string>();
    const seenNumbers = new Set<string>();
    const rows: BulkImportRow[] = [];
    const duplicates: BulkImportRow[] = [];

    for (const row of parsed.rows) {
      const nameKey = `${row.last_name.trim().toLowerCase()}|${row.first_name.trim().toLowerCase()}`;
      const numberKey = row.student_number.trim();
      const duplicate =
        isDuplicateOfExisting(row, activeStudents) ||
        seenNames.has(nameKey) ||
        (numberKey !== '' && seenNumbers.has(numberKey));

      if (duplicate) {
        duplicates.push(row);
        continue;
      }

      seenNames.add(nameKey);
      if (numberKey !== '') seenNumbers.add(numberKey);
      rows.push(row);
    }

    return { rows, duplicates };
  }, [parsed.rows, activeStudents]);

  const resetState = () => {
    setPastedText('');
    setMapping({});
    setImportResult(null);
    setError(null);
    setImporting(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPastedText(String(reader.result ?? ''));
      setActiveTab('csv');
      setImportResult(null);
      setError(null);
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleImport = async () => {
    setImporting(true);
    setError(null);
    setImportResult(null);
    try {
      const shouldAssign = assignToActivities && activityIds.length > 0;
      const result = await onImport(normalizedRows.rows, activityIds, shouldAssign);
      setImportResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  if (!open) return null;

  const columnOptions = [
    { value: 'unused', label: 'Unused' },
    ...raw.headers.map((header, index) => ({
      value: String(index),
      label: header || `Column ${index + 1}`,
    })),
  ];

  const mappedEntries = Object.entries(mapping).filter(([, value]) => value !== 'unused');
  const canImport = normalizedRows.rows.length > 0 && !importing && !importResult;

  return (
    <div>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={handleClose}>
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
            <Button variant="ghost" size="sm" onClick={handleClose}>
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
                  <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer">
                    <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
                    <Upload className="h-4 w-4" /> Upload CSV
                  </label>
                  <Button variant="outline" size="sm" onClick={() => setPastedText(SAMPLE_TEXT)}>
                    <FileText className="h-4 w-4 mr-1" /> Load sample template
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setPastedText(SAMPLE_TEXT)}>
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
                  <Button variant="outline" size="sm" onClick={() => setPastedText(SAMPLE_TEXT)}>
                    <FileText className="h-4 w-4 mr-1" /> Insert sample template
                  </Button>
                </div>
                <p className="text-xs text-gray-400 mb-2">
                  The first row is treated as the header. Columns are auto-detected by their names and can be
                  adjusted below.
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
                      onClick={() => setMapping(detectMapping(raw.headers))}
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
                          options={columnOptions}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-900">Preview</h3>
                    <span className="text-xs text-gray-500">
                      Showing {normalizedRows.rows.length} valid, {normalizedRows.duplicates.length} duplicates,{' '}
                      {parsed.invalidRows.length} invalid
                    </span>
                  </div>

                  {normalizedRows.duplicates.length > 0 && (
                    <div className="mb-3 flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-sm">
                      <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                      <span>
                        {normalizedRows.duplicates.length} row(s) are duplicates of existing students or of another
                        row in this file and will be skipped.
                      </span>
                    </div>
                  )}

                  {parsed.invalidRows.length > 0 && (
                    <div className="mb-3 flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                      <XCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                      <span>{parsed.invalidRows.length} row(s) failed validation.</span>
                    </div>
                  )}

                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-gray-50">
                        <tr className="text-left text-gray-500 uppercase text-xs">
                          <th className="px-3 py-2">Status</th>
                          {mappedEntries.map(([key]) => (
                            <th key={key} className="px-3 py-2">{COLUMN_LABELS[key] ?? key}</th>
                          ))}
                          <th className="px-3 py-2">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {normalizedRows.rows.map((row, idx) => (
                          <tr key={`valid-${idx}`}>
                            <td className="px-3 py-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                <CheckCircle className="h-3 w-3 mr-1" /> Valid
                              </span>
                            </td>
                            {mappedEntries.map(([key]) => (
                              <td key={key} className="px-3 py-2 font-mono text-xs text-gray-600">
                                {(row as unknown as Record<string, string>)[key] || '—'}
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
                            {mappedEntries.map(([key]) => (
                              <td key={key} className="px-3 py-2 font-mono text-xs text-gray-600">
                                {(row as unknown as Record<string, string>)[key] || '—'}
                              </td>
                            ))}
                            <td className="px-3 py-2 text-xs text-gray-400">Ignored</td>
                          </tr>
                        ))}
                        {parsed.invalidRows.map(({ row, errors }, idx) => (
                          <tr key={`inv-${idx}`}>
                            <td className="px-3 py-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                <XCircle className="h-3 w-3 mr-1" /> Invalid
                              </span>
                            </td>
                            {mappedEntries.map(([key]) => (
                              <td key={key} className="px-3 py-2 font-mono text-xs text-gray-600">
                                {(row as unknown as Record<string, string>)[key] || '—'}
                              </td>
                            ))}
                            <td className="px-3 py-2 text-xs text-red-600">{errors.join('; ')}</td>
                          </tr>
                        ))}
                        {normalizedRows.rows.length === 0 &&
                          normalizedRows.duplicates.length === 0 &&
                          parsed.invalidRows.length === 0 && (
                            <tr>
                              <td colSpan={mappedEntries.length + 2} className="px-3 py-8 text-center text-gray-500">
                                No data rows to import.
                              </td>
                            </tr>
                          )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm" role="alert">
                    <XCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {importResult ? (
                  <div
                    className={`rounded-lg border p-4 ${
                      importResult.failed > 0
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-green-200 bg-green-50'
                    }`}
                    role="status"
                  >
                    <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                      {importResult.failed > 0 ? (
                        <AlertTriangle className="h-5 w-5 text-amber-600" />
                      ) : (
                        <CheckCircle className="h-5 w-5 text-green-600" />
                      )}
                      Import complete
                    </div>
                    <p className="mt-1 text-sm text-gray-700">
                      Imported <span className="font-semibold">{importResult.success}</span> student(s)
                      {importResult.failed > 0 && (
                        <> and failed <span className="font-semibold">{importResult.failed}</span></>
                      )}
                      .
                    </p>
                    {importResult.errors.length > 0 && (
                      <ul className="mt-2 space-y-1 text-sm text-red-700 max-h-32 overflow-y-auto">
                        {importResult.errors.map((message, index) => (
                          <li key={index}>{message}</li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3 flex justify-end">
                      <Button variant="primary" onClick={handleClose}>
                        Done
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <label className="flex items-start gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        checked={assignToActivities && activityIds.length > 0}
                        disabled={activityIds.length === 0}
                        onChange={(e) => setAssignToActivities(e.target.checked)}
                      />
                      <span>
                        Assign every imported student to the {activeActivities.length} active collection
                        activity(s) using each activity&apos;s default amount.
                        {activityIds.length === 0 && (
                          <span className="block text-xs text-gray-400">
                            There are no active activities to assign right now.
                          </span>
                        )}
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                      <div className="text-sm text-gray-600">
                        {normalizedRows.rows.length > 0 && (
                          <span>
                            Ready to import{' '}
                            <span className="font-semibold text-gray-900">{normalizedRows.rows.length}</span>{' '}
                            student(s).
                          </span>
                        )}
                        {normalizedRows.duplicates.length > 0 && (
                          <span>
                            {' '}
                            <span className="font-semibold text-amber-600">
                              {normalizedRows.duplicates.length}
                            </span>{' '}
                            duplicate(s) ignored.
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button variant="ghost" onClick={handleClose} disabled={importing}>
                          Back
                        </Button>
                        {canImport && (
                          <Button variant="primary" onClick={handleImport}>
                            Confirm import
                          </Button>
                        )}
                        {importing && <span className="text-sm text-gray-500">Importing…</span>}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
