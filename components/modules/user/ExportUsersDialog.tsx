'use client';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import {
  buildCsv,
  buildExportFileName,
  buildPdf,
  buildXlsx,
  DATE_RANGE_PRESETS,
  DEFAULT_USER_EXPORT_FIELDS,
  describeDateRange,
  downloadBlob,
  resolveDateRange,
  USER_EXPORT_FIELD_GROUPS,
  USER_EXPORT_FIELDS,
  type DateRangePreset,
  type UserExportFieldKey,
} from '@/lib/userExport';
import { cn } from '@/lib/utils';
import type { ExportUsersParams } from '@/store/features/user/types';
import { useLazyExportUsersQuery } from '@/store/features/user/userApi';
import { format } from 'date-fns';
import { Download, FileSpreadsheet, FileText, Sheet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

type ExportFormat = 'csv' | 'xlsx' | 'pdf';
type RoleFilter = 'all' | NonNullable<ExportUsersParams['role']>;
type StatusFilter = 'all' | NonNullable<ExportUsersParams['status']>;

const FORMATS: { key: ExportFormat; label: string; hint: string; icon: typeof FileText }[] = [
  { key: 'csv', label: 'CSV', hint: 'Any spreadsheet app', icon: Sheet },
  { key: 'xlsx', label: 'Excel', hint: '.xlsx workbook', icon: FileSpreadsheet },
  { key: 'pdf', label: 'PDF', hint: 'Printable table', icon: FileText },
];

// Field and format choices are remembered between exports on this browser.
const PREFERENCES_KEY = 'user-export-preferences';

const readPreferences = (): { fields?: UserExportFieldKey[]; format?: ExportFormat } => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) ?? '{}');
    const knownKeys = new Set<string>(USER_EXPORT_FIELDS.map((field) => field.key));
    const fields = Array.isArray(saved.fields)
      ? (saved.fields as string[]).filter((key): key is UserExportFieldKey => knownKeys.has(key))
      : undefined;
    const savedFormat = FORMATS.some((item) => item.key === saved.format)
      ? (saved.format as ExportFormat)
      : undefined;
    return { fields: fields?.length ? fields : undefined, format: savedFormat };
  } catch {
    return {};
  }
};

const getErrorMessage = (error: unknown) => {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = (error as { data?: { message?: string } }).data;
    if (data?.message) return data.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Could not export users. Please try again.';
};

interface ExportUsersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The role currently selected in the users table, used as the default. */
  defaultRole?: RoleFilter;
}

const ExportUsersDialog = ({ open, onOpenChange, defaultRole = 'all' }: ExportUsersDialogProps) => {
  const [preset, setPreset] = useState<DateRangePreset>('last30');
  const [customRange, setCustomRange] = useState({ from: '', to: '' });
  const [role, setRole] = useState<RoleFilter>(defaultRole);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [fields, setFields] = useState<UserExportFieldKey[]>(DEFAULT_USER_EXPORT_FIELDS);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('xlsx');
  const [isBuilding, setIsBuilding] = useState(false);
  const [fetchUsers, { isFetching }] = useLazyExportUsersQuery();

  // Each time the dialog opens: follow the table's role filter and restore the
  // admin's last field and format choices.
  useEffect(() => {
    if (!open) return;
    setRole(defaultRole);
    const saved = readPreferences();
    if (saved.fields) setFields(saved.fields);
    if (saved.format) setExportFormat(saved.format);
  }, [open, defaultRole]);

  const range = useMemo(() => resolveDateRange(preset, customRange), [preset, customRange]);
  const today = format(new Date(), 'yyyy-MM-dd');

  const rangeError =
    preset === 'custom' && !customRange.from && !customRange.to
      ? 'Pick a start date, an end date, or both.'
      : range.from && range.to && range.from > range.to
        ? 'The start date must be before the end date.'
        : null;

  const isBusy = isFetching || isBuilding;
  const canExport = fields.length > 0 && !rangeError && !isBusy;

  const toggleField = (key: UserExportFieldKey, checked: boolean) =>
    setFields((current) =>
      checked ? [...new Set([...current, key])] : current.filter((field) => field !== key),
    );

  const handleExport = async () => {
    if (!canExport) return;
    try {
      const response = await fetchUsers({
        fields,
        from: range.from?.toISOString(),
        to: range.to?.toISOString(),
        role: role === 'all' ? undefined : role,
        status: status === 'all' ? undefined : status,
      }).unwrap();
      const result = response.data;

      if (!result.users.length) {
        toast.info(
          `No users registered ${describeDateRange(range).toLowerCase()} match these filters.`,
        );
        return;
      }

      setIsBuilding(true);
      const subtitle = [
        `Registered: ${describeDateRange(range)}`,
        role !== 'all' ? `Role: ${role === 'ADMIN' ? 'Admin' : 'User'}` : null,
        status !== 'all' ? `Status: ${status.charAt(0).toUpperCase()}${status.slice(1)}` : null,
        `${result.exported.toLocaleString()} users`,
        `Exported ${format(new Date(), 'd MMM yyyy, HH:mm')}`,
      ]
        .filter(Boolean)
        .join('  ·  ');

      const blob =
        exportFormat === 'csv'
          ? buildCsv(result.users, fields)
          : exportFormat === 'xlsx'
            ? await buildXlsx(result.users, fields)
            : await buildPdf(result.users, fields, subtitle);

      downloadBlob(blob, buildExportFileName(range, exportFormat));
      window.localStorage.setItem(
        PREFERENCES_KEY,
        JSON.stringify({ fields, format: exportFormat }),
      );

      if (result.truncated) {
        toast.warning(
          `Exported the newest ${result.exported.toLocaleString()} of ${result.total.toLocaleString()} users (limit ${result.maxRows.toLocaleString()} per export). Narrow the date range to get the rest.`,
        );
      } else {
        toast.success(`Exported ${result.exported.toLocaleString()} users.`);
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isBusy && onOpenChange(next)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export registered users</DialogTitle>
          <DialogDescription>
            Choose who to include, which fields to add, and the file format.
          </DialogDescription>
        </DialogHeader>

        {/* ── Date range ──────────────────────────────────────────── */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold">Registered between</h3>
          <div className="grid gap-3 sm:grid-cols-[200px_1fr] sm:items-center">
            <Select value={preset} onValueChange={(value) => setPreset(value as DateRangePreset)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATE_RANGE_PRESETS.map((item) => (
                  <SelectItem key={item.key} value={item.key}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {preset === 'custom' ? (
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  aria-label="From date"
                  value={customRange.from}
                  max={customRange.to || today}
                  onChange={(event) =>
                    setCustomRange((current) => ({ ...current, from: event.target.value }))
                  }
                />
                <span className="text-muted-foreground text-xs">to</span>
                <Input
                  type="date"
                  aria-label="To date"
                  value={customRange.to}
                  min={customRange.from || undefined}
                  max={today}
                  onChange={(event) =>
                    setCustomRange((current) => ({ ...current, to: event.target.value }))
                  }
                />
              </div>
            ) : (
              <p className="text-muted-foreground text-xs">{describeDateRange(range)}</p>
            )}
          </div>
          {rangeError ? (
            <p className="text-destructive text-xs">{rangeError}</p>
          ) : preset === 'custom' ? (
            <p className="text-muted-foreground text-xs">{describeDateRange(range)}</p>
          ) : null}
        </section>

        {/* ── Filters ─────────────────────────────────────────────── */}
        <section className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Role</Label>
            <Select value={role} onValueChange={(value) => setRole(value as RoleFilter)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="USER">User</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Status</Label>
            <Select value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="blocked">Blocked</SelectItem>
                <SelectItem value="deleted">Deleted</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </section>

        {/* ── Fields ──────────────────────────────────────────────── */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Fields{' '}
              <span className="text-muted-foreground text-xs font-normal">
                {fields.length} of {USER_EXPORT_FIELDS.length} selected
              </span>
            </h3>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setFields(USER_EXPORT_FIELDS.map((field) => field.key))}
              >
                Select all
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setFields(DEFAULT_USER_EXPORT_FIELDS)}
              >
                Defaults
              </Button>
              <Button type="button" variant="ghost" size="xs" onClick={() => setFields([])}>
                Clear
              </Button>
            </div>
          </div>

          <div className="border-border-subtle grid gap-4 rounded-lg border p-3 sm:grid-cols-2">
            {USER_EXPORT_FIELD_GROUPS.map((group) => (
              <div key={group} className="space-y-2">
                <p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                  {group}
                </p>
                {USER_EXPORT_FIELDS.filter((field) => field.group === group).map((field) => {
                  const id = `export-field-${field.key}`;
                  return (
                    <div key={field.key} className="flex items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={fields.includes(field.key)}
                        onCheckedChange={(checked) => toggleField(field.key, checked === true)}
                      />
                      <Label htmlFor={id} className="cursor-pointer text-[13px] font-normal">
                        {field.label}
                      </Label>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {fields.length === 0 && (
            <p className="text-destructive text-xs">Select at least one field.</p>
          )}
        </section>

        {/* ── Format ──────────────────────────────────────────────── */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold">Format</h3>
          <div role="radiogroup" aria-label="File format" className="grid grid-cols-3 gap-2">
            {FORMATS.map((item) => {
              const Icon = item.icon;
              const selected = exportFormat === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setExportFormat(item.key)}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors',
                    selected
                      ? 'border-primary bg-primary-soft'
                      : 'border-border-subtle hover:border-border-default',
                  )}
                >
                  <Icon
                    className={cn('size-4', selected ? 'text-primary' : 'text-muted-foreground')}
                  />
                  <span className="text-sm font-medium">{item.label}</span>
                  <span className="text-muted-foreground text-[11px]">{item.hint}</span>
                </button>
              );
            })}
          </div>
          {exportFormat === 'pdf' && (
            <p className="text-muted-foreground text-xs">
              PDF works best for a few thousand users and Latin-script names. Use CSV or Excel for
              large lists or names in other scripts.
            </p>
          )}
        </section>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isBusy}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleExport} disabled={!canExport}>
            {isBusy ? <Spinner className="size-3.5" /> : <Download />}
            {isFetching ? 'Fetching users…' : isBuilding ? 'Building file…' : 'Export'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ExportUsersDialog;
