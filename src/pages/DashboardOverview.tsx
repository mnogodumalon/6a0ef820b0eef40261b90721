import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichAufgaben } from '@/lib/enrich';
import type { EnrichedAufgaben } from '@/types/enriched';
import type { Kalender } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { useState, useMemo, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { KalenderDialog } from '@/components/dialogs/KalenderDialog';
import { AufgabenDialog } from '@/components/dialogs/AufgabenDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import {
  IconAlertCircle, IconTool, IconRefresh, IconCheck,
  IconPlus, IconPencil, IconTrash, IconCalendar, IconClock,
  IconMapPin, IconListCheck, IconChevronLeft, IconChevronRight,
  IconCircle, IconCircleDot, IconCircleCheck, IconFlag,
} from '@tabler/icons-react';
import {
  startOfWeek, endOfWeek, eachDayOfInterval, format, isSameDay,
  isToday, parseISO, addWeeks, subWeeks, isBefore, isAfter,
} from 'date-fns';
import { de } from 'date-fns/locale';

const APPGROUP_ID = '6a0ef820b0eef40261b90721';
const REPAIR_ENDPOINT = '/claude/build/repair';

// Status config
const STATUS_CONFIG: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  offen: {
    label: 'Offen',
    icon: <IconCircle size={14} className="shrink-0" />,
    color: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  in_bearbeitung: {
    label: 'In Bearbeitung',
    icon: <IconCircleDot size={14} className="shrink-0 text-amber-500" />,
    color: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  erledigt: {
    label: 'Erledigt',
    icon: <IconCircleCheck size={14} className="shrink-0 text-green-500" />,
    color: 'bg-green-50 text-green-700 border-green-200',
  },
};

function getPriorityColor(n: number | undefined): string {
  if (n == null) return 'text-muted-foreground';
  if (n <= 1) return 'text-red-500';
  if (n <= 3) return 'text-orange-500';
  return 'text-muted-foreground';
}

function getKategorieColor(key: string | undefined): string {
  if (key === 'dienstlich') return 'bg-indigo-500';
  return 'bg-emerald-500';
}

export default function DashboardOverview() {
  const {
    kalender, aufgaben, kalenderMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const enrichedAufgaben = enrichAufgaben(aufgaben, { kalenderMap });

  // All hooks before early returns
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<Date>(new Date());
  const [filterStatus, setFilterStatus] = useState<string | null>(null);

  // Kalender Dialog state
  const [kalenderDialogOpen, setKalenderDialogOpen] = useState(false);
  const [editKalender, setEditKalender] = useState<Kalender | null>(null);
  const [deleteKalenderTarget, setDeleteKalenderTarget] = useState<Kalender | null>(null);
  const [newEventDate, setNewEventDate] = useState<Date | null>(null);

  // Aufgaben Dialog state
  const [aufgabenDialogOpen, setAufgabenDialogOpen] = useState(false);
  const [editAufgabe, setEditAufgabe] = useState<EnrichedAufgaben | null>(null);
  const [deleteAufgabeTarget, setDeleteAufgabeTarget] = useState<EnrichedAufgaben | null>(null);

  const today = useMemo(() => new Date(), []);
  const weekStart = useMemo(
    () => startOfWeek(addWeeks(today, weekOffset), { weekStartsOn: 1 }),
    [today, weekOffset]
  );
  const weekEnd = useMemo(() => endOfWeek(weekStart, { weekStartsOn: 1 }), [weekStart]);
  const weekDays = useMemo(() => eachDayOfInterval({ start: weekStart, end: weekEnd }), [weekStart, weekEnd]);

  const eventsForDay = useCallback(
    (day: Date) =>
      kalender.filter(e => {
        if (!e.fields.beginn) return false;
        try { return isSameDay(parseISO(e.fields.beginn), day); } catch { return false; }
      }),
    [kalender]
  );

  const selectedDayEvents = useMemo(() => eventsForDay(selectedDay), [eventsForDay, selectedDay]);

  const filteredAufgaben = useMemo(() => {
    if (!filterStatus) return enrichedAufgaben;
    return enrichedAufgaben.filter(a => a.fields.status?.key === filterStatus);
  }, [enrichedAufgaben, filterStatus]);

  const sortedAufgaben = useMemo(
    () =>
      [...filteredAufgaben].sort((a, b) => {
        const pa = a.fields.prioritaet_nummer ?? 999;
        const pb = b.fields.prioritaet_nummer ?? 999;
        return pa - pb;
      }),
    [filteredAufgaben]
  );

  // Stats
  const offenCount = useMemo(
    () => aufgaben.filter(a => a.fields.status?.key === 'offen').length,
    [aufgaben]
  );
  const inBearbeitungCount = useMemo(
    () => aufgaben.filter(a => a.fields.status?.key === 'in_bearbeitung').length,
    [aufgaben]
  );
  const erledigtCount = useMemo(
    () => aufgaben.filter(a => a.fields.status?.key === 'erledigt').length,
    [aufgaben]
  );
  const upcomingEvents = useMemo(
    () => kalender.filter(e => e.fields.beginn && !isBefore(parseISO(e.fields.beginn), today)).length,
    [kalender, today]
  );

  const overdueAufgaben = useMemo(
    () =>
      aufgaben.filter(a => {
        if (a.fields.status?.key === 'erledigt') return false;
        if (!a.fields.faelligkeitsdatum) return false;
        try { return isBefore(parseISO(a.fields.faelligkeitsdatum), today); } catch { return false; }
      }).length,
    [aufgaben, today]
  );

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  const handleOpenNewEvent = (day: Date) => {
    setNewEventDate(day);
    setEditKalender(null);
    setKalenderDialogOpen(true);
  };

  const handleEditKalender = (e: Kalender) => {
    setEditKalender(e);
    setNewEventDate(null);
    setKalenderDialogOpen(true);
  };

  const handleDeleteKalender = async () => {
    if (!deleteKalenderTarget) return;
    await LivingAppsService.deleteKalenderEntry(deleteKalenderTarget.record_id);
    setDeleteKalenderTarget(null);
    fetchAll();
  };

  const handleOpenNewAufgabe = () => {
    setEditAufgabe(null);
    setAufgabenDialogOpen(true);
  };

  const handleEditAufgabe = (a: EnrichedAufgaben) => {
    setEditAufgabe(a);
    setAufgabenDialogOpen(true);
  };

  const handleDeleteAufgabe = async () => {
    if (!deleteAufgabeTarget) return;
    await LivingAppsService.deleteAufgabenEntry(deleteAufgabeTarget.record_id);
    setDeleteAufgabeTarget(null);
    fetchAll();
  };

  const handleStatusCycle = async (a: EnrichedAufgaben) => {
    const keys = ['offen', 'in_bearbeitung', 'erledigt'];
    const current = a.fields.status?.key ?? 'offen';
    const idx = keys.indexOf(current);
    if (idx === keys.length - 1) return; // already at last status, no further transition
    const next = keys[idx + 1];
    await LivingAppsService.updateAufgabenEntry(a.record_id, { status: next });
    fetchAll();
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Kommende Termine"
          value={String(upcomingEvents)}
          description="ab heute"
          icon={<IconCalendar size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Offen"
          value={String(offenCount)}
          description="Aufgaben"
          icon={<IconCircle size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="In Bearbeitung"
          value={String(inBearbeitungCount)}
          description="Aufgaben"
          icon={<IconCircleDot size={18} className="text-amber-500" />}
        />
        <StatCard
          title={overdueAufgaben > 0 ? `${overdueAufgaben} überfällig` : 'Erledigt'}
          value={overdueAufgaben > 0 ? String(overdueAufgaben) : String(erledigtCount)}
          description={overdueAufgaben > 0 ? 'Aufgaben' : 'Aufgaben gesamt'}
          icon={
            overdueAufgaben > 0
              ? <IconFlag size={18} className="text-red-500" />
              : <IconCircleCheck size={18} className="text-green-500" />
          }
        />
      </div>

      {/* Main split view */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Calendar Panel */}
        <div className="xl:col-span-3 flex flex-col gap-4">
          {/* Week navigation */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div className="flex items-center gap-2 min-w-0">
                <IconCalendar size={16} className="shrink-0 text-primary" />
                <span className="font-semibold text-sm truncate">
                  {format(weekStart, 'd. MMM', { locale: de })} – {format(weekEnd, 'd. MMM yyyy', { locale: de })}
                </span>
                {weekOffset === 0 && (
                  <Badge variant="secondary" className="text-xs shrink-0">Diese Woche</Badge>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setWeekOffset(w => w - 1)}
                >
                  <IconChevronLeft size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => { setWeekOffset(0); setSelectedDay(new Date()); }}
                >
                  Heute
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setWeekOffset(w => w + 1)}
                >
                  <IconChevronRight size={16} />
                </Button>
              </div>
            </div>

            {/* Day columns */}
            <div className="grid grid-cols-7 divide-x divide-border">
              {weekDays.map(day => {
                const dayEvents = eventsForDay(day);
                const isSelected = isSameDay(day, selectedDay);
                const isTodayDay = isToday(day);
                return (
                  <button
                    key={day.toISOString()}
                    className={`p-2 flex flex-col items-center gap-1 min-h-[80px] cursor-pointer transition-colors text-left w-full
                      ${isSelected ? 'bg-primary/10' : 'hover:bg-accent/50'}
                    `}
                    onClick={() => setSelectedDay(day)}
                    onDoubleClick={() => handleOpenNewEvent(day)}
                  >
                    <span className={`text-xs font-medium uppercase tracking-wide
                      ${isTodayDay ? 'text-primary' : 'text-muted-foreground'}
                    `}>
                      {format(day, 'EEE', { locale: de })}
                    </span>
                    <span className={`text-sm font-bold w-7 h-7 flex items-center justify-center rounded-full
                      ${isTodayDay ? 'bg-primary text-primary-foreground' : isSelected ? 'bg-primary/20 text-primary' : 'text-foreground'}
                    `}>
                      {format(day, 'd')}
                    </span>
                    <div className="flex flex-col gap-0.5 w-full">
                      {dayEvents.slice(0, 2).map(ev => (
                        <div
                          key={ev.record_id}
                          className={`w-full h-1.5 rounded-full ${getKategorieColor(ev.fields.kategorie?.key)}`}
                        />
                      ))}
                      {dayEvents.length > 2 && (
                        <span className="text-xs text-muted-foreground text-center">+{dayEvents.length - 2}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected day events */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden flex-1">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-sm truncate">
                  {format(selectedDay, 'EEEE, d. MMMM', { locale: de })}
                  {isToday(selectedDay) && <span className="ml-2 text-primary text-xs font-normal">Heute</span>}
                </span>
              </div>
              <Button
                size="sm"
                className="h-8 shrink-0"
                onClick={() => handleOpenNewEvent(selectedDay)}
              >
                <IconPlus size={14} className="mr-1 shrink-0" />
                <span className="hidden sm:inline">Termin</span>
              </Button>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                <IconCalendar size={32} stroke={1.5} />
                <p className="text-sm">Keine Termine</p>
                <Button variant="ghost" size="sm" className="text-xs" onClick={() => handleOpenNewEvent(selectedDay)}>
                  Termin hinzufügen
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {selectedDayEvents.map(ev => (
                  <div key={ev.record_id} className="px-4 py-3 flex items-start gap-3 group">
                    <div className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${getKategorieColor(ev.fields.kategorie?.key)}`} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{ev.fields.titel ?? '(Kein Titel)'}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                        {ev.fields.beginn && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <IconClock size={11} className="shrink-0" />
                            {format(parseISO(ev.fields.beginn), 'HH:mm')}
                            {ev.fields.ende && <> – {format(parseISO(ev.fields.ende), 'HH:mm')}</>}
                          </span>
                        )}
                        {ev.fields.ort && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                            <IconMapPin size={11} className="shrink-0" />
                            <span className="truncate">{ev.fields.ort}</span>
                          </span>
                        )}
                        {ev.fields.kategorie && (
                          <Badge variant="outline" className="text-xs h-4 px-1.5">
                            {ev.fields.kategorie.label}
                          </Badge>
                        )}
                      </div>
                      {ev.fields.beschreibung && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{ev.fields.beschreibung}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleEditKalender(ev)}
                      >
                        <IconPencil size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 hover:text-destructive"
                        onClick={() => setDeleteKalenderTarget(ev)}
                      >
                        <IconTrash size={14} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Aufgaben Panel */}
        <div className="xl:col-span-2 flex flex-col gap-3">
          <div className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col h-full">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div className="flex items-center gap-2 min-w-0">
                <IconListCheck size={16} className="shrink-0 text-primary" />
                <span className="font-semibold text-sm">Aufgaben</span>
                <Badge variant="secondary" className="text-xs shrink-0">{aufgaben.length}</Badge>
              </div>
              <Button
                size="sm"
                className="h-8 shrink-0"
                onClick={handleOpenNewAufgabe}
              >
                <IconPlus size={14} className="mr-1 shrink-0" />
                <span className="hidden sm:inline">Aufgabe</span>
              </Button>
            </div>

            {/* Status filter tabs */}
            <div className="flex gap-1 px-3 py-2 border-b border-border flex-wrap">
              <button
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors
                  ${filterStatus === null ? 'bg-primary text-primary-foreground' : 'hover:bg-accent text-muted-foreground'}`}
                onClick={() => setFilterStatus(null)}
              >
                Alle
              </button>
              {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                <button
                  key={key}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors
                    ${filterStatus === key ? 'bg-primary text-primary-foreground' : 'hover:bg-accent text-muted-foreground'}`}
                  onClick={() => setFilterStatus(filterStatus === key ? null : key)}
                >
                  {cfg.label}
                </button>
              ))}
            </div>

            {/* Aufgaben list */}
            {sortedAufgaben.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                <IconListCheck size={32} stroke={1.5} />
                <p className="text-sm">Keine Aufgaben</p>
                <Button variant="ghost" size="sm" className="text-xs" onClick={handleOpenNewAufgabe}>
                  Aufgabe hinzufügen
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border overflow-y-auto flex-1">
                {sortedAufgaben.map(a => {
                  const statusKey = a.fields.status?.key ?? 'offen';
                  const statusCfg = STATUS_CONFIG[statusKey] ?? STATUS_CONFIG['offen'];
                  const isOverdue =
                    statusKey !== 'erledigt' &&
                    a.fields.faelligkeitsdatum &&
                    isBefore(parseISO(a.fields.faelligkeitsdatum), today);

                  return (
                    <div key={a.record_id} className="px-4 py-3 flex items-start gap-3">
                      {/* Status toggle button */}
                      <button
                        className={`mt-0.5 shrink-0 flex items-center justify-center w-5 h-5 rounded-full border transition-colors hover:opacity-70 ${statusCfg.color}`}
                        onClick={() => handleStatusCycle(a)}
                        title="Status wechseln"
                      >
                        {statusCfg.icon}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <span className={`text-sm font-medium truncate ${statusKey === 'erledigt' ? 'line-through text-muted-foreground' : ''}`}>
                            {a.fields.aufgabe_titel ?? '(Kein Titel)'}
                          </span>
                          {a.fields.prioritaet_nummer != null && (
                            <span className={`text-xs font-bold shrink-0 ${getPriorityColor(a.fields.prioritaet_nummer)}`}>
                              P{a.fields.prioritaet_nummer}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span className={`text-xs px-1.5 py-0.5 rounded border ${statusCfg.color}`}>
                            {statusCfg.label}
                          </span>
                          {a.fields.faelligkeitsdatum && (
                            <span className={`text-xs flex items-center gap-1 ${isOverdue ? 'text-red-500 font-medium' : 'text-muted-foreground'}`}>
                              <IconClock size={11} className="shrink-0" />
                              {formatDate(a.fields.faelligkeitsdatum)}
                              {isOverdue && ' ⚠'}
                            </span>
                          )}
                          {a.fields.aufgabe_kategorie && (
                            <Badge variant="outline" className="text-xs h-4 px-1.5">
                              {a.fields.aufgabe_kategorie.label}
                            </Badge>
                          )}
                          {a.terminName && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                              <IconCalendar size={11} className="shrink-0" />
                              <span className="truncate">{a.terminName}</span>
                            </span>
                          )}
                        </div>
                        {a.fields.aufgabe_beschreibung && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{a.fields.aufgabe_beschreibung}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleEditAufgabe(a)}
                        >
                          <IconPencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 hover:text-destructive"
                          onClick={() => setDeleteAufgabeTarget(a)}
                        >
                          <IconTrash size={14} />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Kalender Dialog */}
      <KalenderDialog
        open={kalenderDialogOpen}
        onClose={() => { setKalenderDialogOpen(false); setEditKalender(null); setNewEventDate(null); }}
        onSubmit={async (fields) => {
          if (editKalender) {
            await LivingAppsService.updateKalenderEntry(editKalender.record_id, fields);
          } else {
            await LivingAppsService.createKalenderEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={
          editKalender
            ? editKalender.fields
            : newEventDate
            ? {
                beginn: format(newEventDate, "yyyy-MM-dd'T'09:00"),
                ende: format(newEventDate, "yyyy-MM-dd'T'10:00"),
              }
            : undefined
        }
        enablePhotoScan={AI_PHOTO_SCAN['Kalender']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Kalender']}
      />

      {/* Aufgaben Dialog */}
      <AufgabenDialog
        open={aufgabenDialogOpen}
        onClose={() => { setAufgabenDialogOpen(false); setEditAufgabe(null); }}
        onSubmit={async (fields) => {
          if (editAufgabe) {
            await LivingAppsService.updateAufgabenEntry(editAufgabe.record_id, fields);
          } else {
            await LivingAppsService.createAufgabenEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editAufgabe ? editAufgabe.fields : undefined}
        kalenderList={kalender}
        enablePhotoScan={AI_PHOTO_SCAN['Aufgaben']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Aufgaben']}
      />

      {/* Confirm Delete Kalender */}
      <ConfirmDialog
        open={!!deleteKalenderTarget}
        title="Termin löschen"
        description={`„${deleteKalenderTarget?.fields.titel ?? 'Termin'}" wirklich löschen?`}
        onConfirm={handleDeleteKalender}
        onClose={() => setDeleteKalenderTarget(null)}
      />

      {/* Confirm Delete Aufgabe */}
      <ConfirmDialog
        open={!!deleteAufgabeTarget}
        title="Aufgabe löschen"
        description={`„${deleteAufgabeTarget?.fields.aufgabe_titel ?? 'Aufgabe'}" wirklich löschen?`}
        onConfirm={handleDeleteAufgabe}
        onClose={() => setDeleteAufgabeTarget(null)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3 space-y-4">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
        <div className="xl:col-span-2">
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          if (content.startsWith('[DONE]')) { setRepairDone(true); setRepairing(false); }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) setRepairFailed(true);
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte lade die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktiere den Support.</p>}
    </div>
  );
}
