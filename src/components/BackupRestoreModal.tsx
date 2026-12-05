import { useCallback, useState } from 'react';
import { backupService, type BackupPreview, type BackupData, type ImportResult } from '@/services/backup';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { Input } from './ui/Input';
import { Button } from './ui/Button';
import { AlertCircle, CheckCircle, Download, Upload, FileJson, AlertTriangle, MinusCircle, X } from 'lucide-react';

interface BackupRestoreModalProps {
  open: boolean;
  onImportComplete: (result: ImportResult) => void;
}

export function BackupRestoreModal({ open, onImportComplete }: BackupRestoreModalProps) {
  const [data, setData] = useState<BackupData | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFile = useCallback(async (inputFile: File) => {
    setResult(null);
    setError(null);
    setPreview(null);

    try {
      const text = await inputFile.text();
      const parsed = JSON.parse(text) as unknown;
      if (!backupService.isBackupData(parsed)) {
        setError('The selected file is not a valid ClassPay backup.');
        setPreview(null);
        return;
      }
      setData(parsed as BackupData);
      const nextPreview = await backupService.buildBackupPreview(parsed);
      setPreview(nextPreview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the backup file.');
      setPreview(null);
    }
  }, []);

  const handleConfirmImport = useCallback(async () => {
    if (!data) return;
    setImporting(true);
    setError(null);
    setResult(null);
    try {
      const res = await backupService.importAll(data);
      setResult(res);
      onImportComplete(res);
    } catch (err) {
      setResult({ success: false, error: err instanceof Error ? err.message : 'Import failed', counts: null });
      onImportComplete({ success: false, error: err instanceof Error ? err.message : 'Import failed', counts: null });
    } finally {
      setImporting(false);
    }
  }, [data, onImportComplete]);

  const close = useCallback(() => {
    setData(null);
    setPreview(null);
    setResult(null);
    setError(null);
  }, []);

  if (!open) return null;

  const errors = preview?.errors ?? [];
  const warnings = preview?.intraPayloadIssues ?? [];
  const conflicts = preview?.conflicts ?? [];
  const hasConflicts = conflicts.some((c) => c.conflictCount > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Backup and restore"
    >
      <Card className="w-full max-w-2xl">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileJson className="h-5 w-5" />
              {data ? 'Restore Backup' : 'Backup & Restore'}
            </CardTitle>
            <p className="text-sm text-gray-500 mt-1">
              {data
                ? 'Review the backup contents, then confirm the restore.'
                : 'Export the whole application to JSON, or import a backup to restore it.'}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={close}>
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>

        <CardContent className="space-y-6">
          {!data ? (
            <div className="space-y-4">
              {/* Export card */}
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Download className="h-4 w-4" />
                    <span className="font-medium">Export JSON backup</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Downloads the full application state (students, activities, dues, payments,
                    reversals). Use this to restore on another machine or after a cleanup.
                  </p>
                  <Button
                    variant="primary"
                    onClick={async () => {
                      const res = await backupService.exportAll();
                      if (res.error) {
                        setError(res.error?.message ?? 'Failed to export backup.');
                        return;
                      }
                      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
                        type: 'application/json',
                      });
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
                      link.setAttribute('href', url);
                      link.setAttribute('download', `classpay_backup_${date}.json`);
                      link.style.visibility = 'hidden';
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export JSON
                  </Button>
                </CardContent>
              </Card>

              {/* Import card */}
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Upload className="h-4 w-4" />
                    <span className="font-medium">Import JSON backup</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Upload a previously exported backup. Validate, preview conflicts and
                    duplicates, then confirm before any data is written.
                  </p>
                  <Input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void loadFile(file);
                      e.target.value = '';
                    }}
                    label="Choose JSON backup file"
                  />
                  {error && (
                    <p className="text-sm text-red-600" role="alert">
                      <AlertCircle className="h-4 w-4 inline mr-1" />
                      {error}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : preview && errors.length > 0 ? (
            <div className="space-y-4">
              <div
                className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700"
                role="alert"
              >
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
                <span className="text-sm font-medium">The file failed validation.</span>
                <span className="text-xs text-red-600 ml-auto">{errors[0].message}</span>
              </div>
              <p className="text-sm text-gray-600">
                Please fix the issues below before importing.
              </p>
              <div className="space-y-2">
                {errors.map((issue, index) => (
                  <div key={`${issue.category}-${index}`} className="flex gap-2 text-sm">
                    <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0 mt-0.5" />
                    <span>
                      <span className="font-medium">{issue.category}:</span> {issue.message}
                    </span>
                  </div>
                ))}
              </div>
              <Button variant="ghost" onClick={close} className="w-full mt-2">
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
            </div>
          ) : preview ? (
            <div className="space-y-5">
              {/* Counts */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Backup contents</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { label: 'Students', value: preview.counts.students },
                      { label: 'Activities', value: preview.counts.activities },
                      { label: 'Student dues', value: preview.counts.student_dues },
                      { label: 'Payments', value: preview.counts.payments },
                      { label: 'Reversals', value: preview.counts.reversals },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-2">
                        <span className="text-2xl font-bold text-gray-900">{item.value}</span>
                        <span className="text-xs text-gray-500">{item.label}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Conflicts */}
              {hasConflicts && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-amber-700 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    Conflicting records (already exist in the database)
                  </h3>
                  <div className="space-y-2">
                    {conflicts.map((conflict) => (
                      <div key={conflict.collection} className="flex items-center gap-2 text-sm">
                        <MinusCircle className="h-4 w-4 text-amber-500 flex-shrink-0" />
                        <span className="text-amber-800">
                          {conflict.collection}: {conflict.conflictCount} record(s) already exist
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Warnings */}
              {warnings.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-amber-700 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    Warnings
                  </h3>
                  <div className="space-y-2">
                    {warnings.map((issue, index) => (
                      <div key={`${issue.category}-${index}`} className="flex gap-2 text-sm text-amber-800">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        <span>{issue.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Confirm */}
              {(hasConflicts || warnings.length > 0) && (
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  Resolve the conflicts/warnings above before restoring. The restore
                  writes rows in dependency order with a best-effort rollback, but it
                  is not an atomic database transaction.
                </p>
              )}
              <Button
                variant="primary"
                onClick={handleConfirmImport}
                loading={importing}
                disabled={importing || hasConflicts || warnings.length > 0}
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                {importing ? 'Restoring...' : 'Restore backup'}
              </Button>
              <Button variant="ghost" onClick={close}>
                <X className="h-4 w-4 mr-2" />
                Cancel
              </Button>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-3" />
              <p className="text-sm">No issues found. The backup is ready to import.</p>
            </div>
          )}

          {result && (
            <div
              className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
                result.success
                  ? 'bg-green-50 border border-green-200 text-green-700'
                  : 'bg-red-50 border border-red-200 text-red-700'
              }`}
              role="status"
            >
              {result.success ? (
                <CheckCircle className="h-5 w-5 flex-shrink-0" />
              ) : (
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
              )}
              <span>{result.success ? 'Restore complete.' : `Restore failed: ${result.error}`}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
