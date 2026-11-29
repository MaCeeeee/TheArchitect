/**
 * RequirementsGeneratorModal — UC-REQGEN-001 "Anforderungen aus Regulation-Text"
 * (THE-304 Frontend)
 *
 * Demo-Akt für die Killer-Story:
 *   Architekt pastet einen Gesetzes-Paragraph rein,
 *   System ruft Anthropic Haiku 4.5 auf,
 *   zeigt strukturierte ComplianceRequirements (Title, Priority, LinkedElements, Confidence),
 *   User editiert/entfernt einzelne Items und persistiert mit "Übernehmen".
 *
 * Pattern: LiveMappingModal.tsx (UC-ICM-003.3 — Paste & See).
 * Unterschied: nicht Element-Mappings, sondern actionable Requirements.
 */
import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Sparkles,
  ListChecks,
  ClipboardPaste,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Link2,
  Info,
  ScanSearch,
  Network,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  requirementsAPI,
  regulationsAPI,
  architectureAPI,
  type RequirementCandidate,
  type ChainStats,
} from '../../services/api';
import { useArchitectureStore } from '../../stores/architectureStore';
import { normsAPI } from '../../services/api';
import { ChainCandidateReview } from './ChainCandidateReview';
import type { EditableRequirement } from './requirementCandidateUi';
import { groupCorpusNorms, resolveVersion, type NormGroup, type PickerNorm } from './normPicker';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const SOURCE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'lksg', label: 'LkSG (DE)' },
  { value: 'nis2', label: 'NIS2 (EU)' },
  { value: 'dsgvo', label: 'DSGVO (EU)' },
  { value: 'dora', label: 'DORA (EU)' },
  { value: 'iso27001', label: 'ISO 27001' },
  { value: 'custom', label: 'Custom' },
];

const LANGUAGE_OPTIONS: Array<{ value: 'de' | 'en'; label: string }> = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
];

const SAMPLE_TEXT = `§ 6 LkSG — Präventionsmaßnahmen

Stellt das Unternehmen im Rahmen seiner Risikoanalyse nach § 5 ein Risiko fest, so hat es unverzüglich angemessene Präventionsmaßnahmen gegenüber dem Verursacher zu verankern. Angemessene Präventionsmaßnahmen gegenüber einem unmittelbaren Zulieferer sind insbesondere:
1. die Berücksichtigung menschenrechtlicher und umweltbezogener Erwartungen bei der Auswahl eines unmittelbaren Zulieferers;
2. die vertragliche Zusicherung eines unmittelbaren Zulieferers, dass dieser die vom Unternehmen verlangten Anforderungen einhält;
3. die Durchführung von Schulungen und Weiterbildungen zur Durchsetzung der vertraglichen Zusicherungen;
4. die Vereinbarung angemessener vertraglicher Kontrollmechanismen sowie deren risikobasierte Durchführung.`;

export default function RequirementsGeneratorModal({ isOpen, onClose }: Props) {
  const projectId = useArchitectureStore((s) => s.projectId);
  const elements = useArchitectureStore((s) => s.elements);
  const setElements = useArchitectureStore((s) => s.setElements);
  const setConnections = useArchitectureStore((s) => s.setConnections);

  const [text, setText] = useState<string>('');
  const [source, setSource] = useState<string>('lksg');
  const [paragraphNumber, setParagraphNumber] = useState<string>('');
  const [language, setLanguage] = useState<'de' | 'en'>('de');
  const [jurisdiction, setJurisdiction] = useState<string>('DE');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<EditableRequirement[] | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  // ADR-0008 Phase 1: Quoten + Engine der Ketten-Generierung (nur chain-Engine).
  const [chainStats, setChainStats] = useState<ChainStats | null>(null);
  // THE-570: Korpus-Auswahl statt Kopieren-und-Einfuegen.
  const [groups, setGroups] = useState<NormGroup[]>([]);
  const [sections, setSections] = useState<Array<{ eId: string; number: string; heading: string }>>([]);
  const [sectionEId, setSectionEId] = useState<string>('');
  const [normId, setNormId] = useState<string>('');
  const [langHint, setLangHint] = useState<string | null>(null);
  const [isLoadingText, setIsLoadingText] = useState(false);
  const [isPersisting, setIsPersisting] = useState(false);
  const [savedIds, setSavedIds] = useState<string[] | null>(null);  // post-save state → enables projection
  const [savedCount, setSavedCount] = useState(0);
  const [isProjecting, setIsProjecting] = useState(false);

  // THE-570: Korpus-Gesetze laden — Projekt-Normen UND noch nicht
  // referenzierte (ein Endpunkt liefert beides, THE-390 P4b).
  useEffect(() => {
    if (!isOpen || !projectId) return;
    let cancelled = false;
    void normsAPI
      .list(projectId)
      .then((res) => {
        if (cancelled) return;
        const d = res.data as { data?: PickerNorm[]; available?: PickerNorm[] };
        setGroups(groupCorpusNorms([...(d.data ?? []), ...(d.available ?? [])]));
      })
      .catch(() => {
        // Kein Korpus erreichbar → nur „Custom" bleibt nutzbar. Kein Fehler:
        // der Einfuege-Weg funktioniert weiter.
        if (!cancelled) setGroups([]);
      });
    return () => { cancelled = true; };
  }, [isOpen, projectId]);

  // Reset on close
  useEffect(() => {
    if (!isOpen) {
      setText('');
      setSource('lksg');
      setParagraphNumber('');
      setLanguage('de');
      setJurisdiction('DE');
      setIsLoading(false);
      setError(null);
      setPreview(null);
      setDurationMs(null);
      setIsPersisting(false);
      setSavedIds(null);
      setSavedCount(0);
      setIsProjecting(false);
      setSectionEId('');
      setNormId('');
      setLangHint(null);
      setSections([]);
    }
  }, [isOpen]);

  // Auto-detect source → adjust jurisdiction default
  useEffect(() => {
    if (source === 'lksg') setJurisdiction('DE');
    else if (source === 'nis2' || source === 'dsgvo' || source === 'dora') setJurisdiction('EU');
  }, [source]);

  const elementById = useCallback(
    (id: string) => elements.find((el) => el.id === id),
    [elements],
  );

  const handlePreview = useCallback(async () => {
    if (!projectId) {
      setError('No project context');
      return;
    }
    if (text.trim().length < 20) {
      setError('Paste at least 20 characters');
      return;
    }

    setIsLoading(true);
    setError(null);
    setPreview(null);
    const t0 = performance.now();

    try {
      // THE-570: Korpus-Weg schickt den ANKER (normId + sectionEId) — der
      // Server holt den Text selbst und setzt den regulationKey, an dem
      // spaeter der Drift-Check haengt. Der Custom-Weg schickt Text.
      const usingCorpus = Boolean(normId && sectionEId);
      const res = await requirementsAPI.generate(projectId, {
        ...(usingCorpus ? { normId, sectionEId } : { text: text.trim() }),
        source,
        paragraphNumber: paragraphNumber.trim() || 'preview',
        language,
        jurisdiction: jurisdiction.trim() || 'EU',
      });
      const data = res.data?.data;
      const reqs: RequirementCandidate[] = data?.requirements ?? [];
      setChainStats(data?.chainStats ?? null);
      const editable: EditableRequirement[] = reqs.map((r, i) => ({
        ...r,
        _localId: `${Date.now()}-${i}`,
        _selected: true,
      }));
      setPreview(editable);
      setDurationMs(Math.round(performance.now() - t0));
      if (editable.length === 0) {
        toast('No actionable requirements identified', { icon: 'ℹ️' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const axiosErr = err as { response?: { data?: { error?: string } } };
      setError(axiosErr.response?.data?.error || msg);
    } finally {
      setIsLoading(false);
    }
  }, [projectId, text, source, paragraphNumber, language, jurisdiction]);

  // THE-570: Gesetz gewaehlt → Fassung aufloesen (Sprache aus dem Korpus,
  // nicht aus dem Suffix) und dessen Artikel anbieten.
  const selectSource = useCallback(
    async (value: string) => {
      setSource(value);
      setSectionEId('');
      setNormId('');
      setLangHint(null);
      setSections([]);
      setText('');
      if (value === 'custom' || !projectId) return;

      const group = groups.find((g) => g.key === value);
      if (!group) return;
      const version = resolveVersion(group, language);
      if (!version) return;
      setNormId(version.workId);
      if (!version.exact) {
        setLangHint(`Only the ${version.language.toUpperCase()} version exists for this act.`);
      }
      try {
        const res = await normsAPI.list(projectId);
        const d = res.data as { data?: Array<{ identity: { workId: string }; sections?: Array<{ eId: string; number?: string; heading: string }> }>; available?: typeof d.data };
        const all = [...(d.data ?? []), ...(d.available ?? [])];
        // Dieselbe workId kann zweimal vorkommen (App-DB-Fallback mit einzelnen
        // Klauseln vs. vollstaendiges Korpus-Gesetz) — die vollstaendigere
        // Fassung gewinnt, sonst stehen 1 statt 46 Artikeln zur Wahl.
        const norm = all
          .filter((n) => n.identity.workId === version.workId)
          .sort((a, b) => (b.sections?.length ?? 0) - (a.sections?.length ?? 0))[0];
        setSections((norm?.sections ?? []).map((sec) => ({ eId: sec.eId, number: sec.number ?? '', heading: sec.heading })));
      } catch {
        setSections([]);
      }
    },
    [groups, language, projectId],
  );

  // THE-570: Artikel gewaehlt → Volltext als Vorschau laden. Der Nutzer sieht,
  // was verarbeitet wird, statt einer Blackbox zu vertrauen.
  const selectSection = useCallback(
    async (eId: string) => {
      setSectionEId(eId);
      setText('');
      if (!eId || !projectId || !normId) return;
      setIsLoadingText(true);
      try {
        const res = await normsAPI.getSection(projectId, normId, eId);
        const sec = res.data.data;
        setText(sec.text);
        setParagraphNumber(sec.number || sec.heading.slice(0, 60));
      } catch {
        setError('Could not load the article text from the corpus.');
      } finally {
        setIsLoadingText(false);
      }
    },
    [projectId, normId],
  );

  const handleClipboardPaste = useCallback(async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setText(clip);
        toast.success('Pasted from clipboard');
      }
    } catch {
      toast.error('Clipboard access denied');
    }
  }, []);

  const updateField = useCallback(
    <K extends keyof EditableRequirement>(localId: string, field: K, value: EditableRequirement[K]) => {
      setPreview((prev) =>
        prev?.map((r) => (r._localId === localId ? { ...r, [field]: value } : r)) ?? null,
      );
    },
    [],
  );

  const removeOne = useCallback((localId: string) => {
    setPreview((prev) => prev?.filter((r) => r._localId !== localId) ?? null);
  }, []);

  const toggleSelect = useCallback((localId: string) => {
    setPreview((prev) =>
      prev?.map((r) => (r._localId === localId ? { ...r, _selected: !r._selected } : r)) ?? null,
    );
  }, []);

  const toggleSelectAll = useCallback(() => {
    setPreview((prev) => {
      if (!prev) return null;
      const allSelected = prev.every((r) => r._selected);
      return prev.map((r) => ({ ...r, _selected: !allSelected }));
    });
  }, []);

  const handleAccept = useCallback(async () => {
    const chosen = preview?.filter((r) => r._selected) ?? [];
    if (chosen.length === 0 || !projectId) {
      onClose();
      return;
    }

    // Client-side validation before round-trip (only selected ones)
    for (const r of chosen) {
      if (r.title.trim().length < 5) {
        toast.error(`Title too short: "${r.title}"`);
        return;
      }
      if (r.description.trim().length < 5) {
        toast.error(`Description too short for "${r.title}"`);
        return;
      }
    }

    setIsPersisting(true);
    try {
      // Der Gruppenschlüssel der Korpus-Auswahl ist eine ANZEIGE-Konstruktion:
      // der gemeinsame Wortstamm der Sprachfassungen („ai-act"). Als NORMQUELLE
      // gibt es ihn nicht — nur `ai-act-de` und `ai-act-en`. Die Quelle steht
      // in der aufgelösten workId; ohne diese Ableitung antwortet der Server
      // 400 „source must be one of …" (Produktionsfehler 03.08.).
      //
      // Warum es bei NIS2 gutging: dessen Stamm `nis2` IST zufällig eine
      // gültige Quelle. Der Fehler war unsichtbar, bis ein Gesetz gespeichert
      // wurde, das in beiden Sprachfassungen vorliegt.
      const normSource = normId ? normId.replace(/^corpus:/, '') : source;

      // 1) Erzeuge die Regulation in DB (sofern noch nicht persistiert)
      const regRes = await regulationsAPI.create(projectId, {
        source: normSource,
        paragraphNumber: paragraphNumber.trim() || 'live-paste',
        title: `${normSource.toUpperCase()} ${paragraphNumber.trim() || 'Live'}`,
        fullText: text.trim(),
        language,
        jurisdiction: jurisdiction.trim() || (normSource === 'lksg' ? 'DE' : 'EU'),
        sourceUrl: 'user-pasted',
      });
      const regulationId = regRes.data?.data?._id;
      if (!regulationId) {
        throw new Error('Regulation create failed: missing _id in response');
      }

      // 2) Persist only the SELECTED requirements
      const confirmRes = await requirementsAPI.confirm(projectId, {
        regulationId,
        // THE-570: der Anker muss MITGESPEICHERT werden — ohne normId +
        // sectionEId am Requirement findet der Klausel-Drift es spaeter nicht
        // und meldet `skipped`. Generieren mit Anker und Speichern ohne waere
        // eine stille Luecke.
        ...(normId ? { normId } : {}),
        ...(sectionEId ? { sectionEId } : {}),
        sourceParagraph: text.trim().slice(0, 5000),
        requirements: chosen.map((r) => ({
          title: r.title.trim(),
          description: r.description.trim(),
          priority: r.priority,
          linkedElementIds: r.linkedElementIds,
          // Preserve the audit trail through human curation
          extractionConfidence: r.extractionConfidence,
          extractionRationale: r.extractionRationale,
          mappingConfidence: r.mappingConfidence,
          mappingRationale: r.mappingRationale,
          // ADR-0008 Phase 1: Ketten-Material durchreichen — der Server
          // persistiert StR/SysReq und setzt die chain-Refs.
          ...(r.chain ? { chain: r.chain } : {}),
        })),
      });

      const persisted = (confirmRes.data?.data ?? []) as Array<{ _id: string }>;
      toast.success(
        `✓ ${chosen.length} requirement${chosen.length === 1 ? '' : 's'} saved to ${normSource.toUpperCase()} ${paragraphNumber || ''}`,
      );
      // Move to the post-save state instead of closing → offer projection into the model
      setSavedCount(chosen.length);
      setSavedIds(persisted.map((p) => String(p._id)));
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg = axiosErr.response?.data?.error || (err instanceof Error ? err.message : 'persist failed');
      toast.error(`Save failed: ${msg}`);
    } finally {
      setIsPersisting(false);
    }
  }, [preview, projectId, source, paragraphNumber, text, language, jurisdiction, onClose]);

  const handleProjectToModel = useCallback(async () => {
    if (!projectId || !savedIds || savedIds.length === 0) {
      onClose();
      return;
    }
    setIsProjecting(true);
    try {
      const res = await requirementsAPI.projectToModel(projectId, savedIds);
      const s = res.data?.data;
      const total = (s?.requirementsProjected ?? 0) + (s?.constraintsProjected ?? 0);

      // Reload the architecture so the new motivation elements + edges appear live in the 3D graph
      try {
        const [elemRes, connRes] = await Promise.all([
          architectureAPI.getElements(projectId),
          architectureAPI.getConnections(projectId),
        ]);
        setElements(elemRes.data?.data ?? []);
        setConnections(connRes.data?.data ?? []);
      } catch {
        // non-fatal — a page refresh will pick them up
      }

      toast.success(
        `✓ ${total} element${total === 1 ? '' : 's'} added to the motivation layer` +
          (s?.realizationEdges ? ` · ${s.realizationEdges} realization link${s.realizationEdges === 1 ? '' : 's'}` : '') +
          (s?.floatingGaps ? ` · ${s.floatingGaps} open gap${s.floatingGaps === 1 ? '' : 's'}` : ''),
      );
      onClose();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg = axiosErr.response?.data?.error || (err instanceof Error ? err.message : 'projection failed');
      toast.error(`Add to model failed: ${msg}`);
    } finally {
      setIsProjecting(false);
    }
  }, [projectId, savedIds, onClose, setElements, setConnections]);

  if (!isOpen) return null;

  const selectedCount = preview?.filter((r) => r._selected).length ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <ListChecks size={18} className="text-[#7c3aed]" />
            <h2 className="text-sm font-semibold text-white">
              Generate Requirements from Regulation{' '}
              <span className="text-[var(--text-tertiary)]">— UC-REQGEN-001</span>
            </h2>
          </div>
          <button onClick={onClose} className="text-[var(--text-secondary)] hover:text-white" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* Post-save state — offer projection into the architecture model */}
          {savedIds !== null ? (
            <div className="flex flex-col items-center justify-center text-center py-6 px-4 gap-3">
              <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[#7c3aed]/15 border border-[#7c3aed]/40">
                <CheckCircle2 size={24} className="text-[#7c3aed]" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {savedCount} requirement{savedCount === 1 ? '' : 's'} saved
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1 max-w-md leading-relaxed">
                  They are tracked in the compliance backlog. Optionally project them into the
                  architecture model as ArchiMate <span className="text-[#a78bfa]">requirement</span> /
                  <span className="text-[#a78bfa]"> constraint</span> elements on the motivation layer —
                  linked to a regulatory <span className="text-[#a78bfa]">driver</span> and realized by the
                  affected elements. Unmatched obligations appear as visible gaps.
                </p>
              </div>
            </div>
          ) : (
          <>
          {/* Source + Paragraph + Language Row */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[var(--text-tertiary)] mb-1">Source</label>
              <select
                value={source}
                onChange={(e) => void selectSource(e.target.value)}
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--surface-base)] px-2 py-1 text-xs text-white outline-none focus:border-[#7c3aed]"
                disabled={isLoading || !!preview}
              >
                {groups.length > 0 ? (
                  <>
                    <option value="">Select law from corpus…</option>
                    {groups.map((g) => (
                      <option key={g.key} value={g.key}>{g.label}</option>
                    ))}
                    <option value="custom">Custom (paste text)</option>
                  </>
                ) : (
                  SOURCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[var(--text-tertiary)] mb-1">Paragraph</label>
              {sections.length > 0 ? (
                <select
                  value={sectionEId}
                  onChange={(e) => void selectSection(e.target.value)}
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--surface-base)] px-2 py-1 text-xs text-white outline-none focus:border-[#7c3aed]"
                  disabled={isLoading || !!preview}
                  data-testid="section-select"
                >
                  <option value="">Select article…</option>
                  {sections.map((sec) => (
                    <option key={sec.eId} value={sec.eId}>
                      {sec.number ? `${sec.number} — ` : ''}{sec.heading.slice(0, 70)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={paragraphNumber}
                  onChange={(e) => setParagraphNumber(e.target.value)}
                  placeholder="§ 6 / Art. 21"
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--surface-base)] px-2 py-1 text-xs text-white outline-none focus:border-[#7c3aed]"
                  disabled={isLoading || !!preview}
                />
              )}
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[var(--text-tertiary)] mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'de' | 'en')}
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--surface-base)] px-2 py-1 text-xs text-white outline-none focus:border-[#7c3aed]"
                disabled={isLoading || !!preview}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Text-Paste-Area */}
          {!preview && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">
                  {normId ? 'Article text (from corpus — read only)' : 'Paste regulation paragraph'}
                </label>
                <div className="flex items-center gap-2" style={{ display: normId ? 'none' : undefined }}>
                  <button
                    onClick={handleClipboardPaste}
                    className="flex items-center gap-1 text-[10px] text-[var(--accent-text)] hover:text-white transition"
                    disabled={isLoading}
                    type="button"
                  >
                    <ClipboardPaste size={11} />
                    Paste
                  </button>
                  <button
                    onClick={() => setText(SAMPLE_TEXT)}
                    className="text-[10px] text-[var(--text-tertiary)] hover:text-white transition"
                    disabled={isLoading}
                    type="button"
                  >
                    Load demo text
                  </button>
                </div>
              </div>
              <textarea
                value={isLoadingText ? 'Loading article text…' : text}
                onChange={(e) => setText(e.target.value)}
                readOnly={Boolean(normId)}
                data-testid="regulation-text"
                placeholder="Paste the full regulation text here (min. 20, max. 12,000 characters)..."
                rows={8}
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--surface-base)] px-3 py-2 text-xs text-white outline-none focus:border-[#7c3aed] font-mono leading-relaxed"
                disabled={isLoading}
              />
              <div className="flex justify-between text-[10px] text-[var(--text-tertiary)] mt-1">
                <span>{text.length} chars</span>
                {text.length > 12000 && <span className="text-red-400">too long — max. 12,000</span>}
                {/* THE-570: die zwei ehrlichen Hinweise — welche Fassung, und
                    dass eingefuegter Text keinen Drift-Check bekommt. */}
                {langHint && <span className="text-amber-300" data-testid="lang-hint">{langHint}</span>}
                {!normId && text.length > 0 && (
                  <span className="text-amber-300" data-testid="no-anchor-hint">
                    pasted text has no corpus anchor — no drift check later
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="rounded border border-red-500/30 bg-red-500/10 p-2 flex items-start gap-2">
              <AlertCircle size={12} className="text-red-400 mt-0.5 shrink-0" />
              <span className="text-[11px] text-red-300">{error}</span>
            </div>
          )}

          {/* Preview Results */}
          {preview && (
            <ChainCandidateReview
              candidates={preview}
              chainStats={chainStats}
              durationMs={durationMs}
              elementById={elementById}
              onUpdateField={updateField}
              onRemove={removeOne}
              onToggleSelect={toggleSelect}
              onToggleSelectAll={toggleSelectAll}
            />
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--surface-base)] p-4 flex flex-col items-center justify-center gap-2">
              <Loader2 size={20} className="text-[#7c3aed] animate-spin" />
              <span className="text-xs text-[var(--text-secondary)]">Claude is extracting requirements…</span>
              <span className="text-[10px] text-[var(--text-tertiary)]">
                {elements.length > 60 ? '~20–40 seconds' : '~10 seconds'} — Haiku 4.5 analyzes against {elements.length} architecture elements + writes its reasoning
              </span>
            </div>
          )}
          </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-[var(--border-subtle)] bg-[var(--surface-base)]">
          <div className="text-[10px] text-[var(--text-tertiary)]">
            Architecture context: {elements.length} elements in project
          </div>
          <div className="flex items-center gap-2">
            {savedIds !== null ? (
              <>
                <button
                  onClick={onClose}
                  disabled={isProjecting}
                  className="rounded-md border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-white transition disabled:opacity-50"
                >
                  Done
                </button>
                <button
                  onClick={handleProjectToModel}
                  disabled={isProjecting}
                  className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold transition disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(135deg, #7c3aed 0%, #a78bfa 100%)',
                    color: '#fff',
                    boxShadow: '0 0 12px rgba(124,58,237,0.35)',
                  }}
                >
                  {isProjecting ? <Loader2 size={12} className="animate-spin" /> : <Network size={12} />}
                  {isProjecting ? 'Adding…' : 'Add to architecture model'}
                </button>
              </>
            ) : (
            <>
            <button
              onClick={onClose}
              className="rounded-md border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-white transition"
              disabled={isLoading || isPersisting}
            >
              Cancel
            </button>
            {!preview ? (
              <button
                onClick={handlePreview}
                disabled={isLoading || text.trim().length < 20 || text.length > 12000}
                className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold transition disabled:opacity-50"
                style={{
                  background: 'linear-gradient(135deg, #7c3aed 0%, #a78bfa 100%)',
                  color: '#fff',
                  boxShadow: '0 0 12px rgba(124,58,237,0.35)',
                }}
              >
                <Sparkles size={12} />
                {isLoading ? 'Analyzing…' : 'Generate Requirements'}
              </button>
            ) : (
              <>
                <button
                  onClick={() => { setPreview(null); setDurationMs(null); }}
                  disabled={isPersisting}
                  className="text-xs text-[var(--text-tertiary)] hover:text-white transition"
                >
                  Back
                </button>
                <button
                  onClick={handleAccept}
                  disabled={isPersisting || selectedCount === 0}
                  className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold transition disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(135deg, #7c3aed 0%, #a78bfa 100%)',
                    color: '#fff',
                    boxShadow: '0 0 12px rgba(124,58,237,0.35)',
                  }}
                >
                  {isPersisting ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                  {isPersisting
                    ? 'Saving…'
                    : `Save ${selectedCount} requirement${selectedCount === 1 ? '' : 's'}`}
                </button>
              </>
            )}
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
