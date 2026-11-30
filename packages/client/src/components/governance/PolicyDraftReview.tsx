import { useState, useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  FileCheck, Check, X, Edit3, Loader2, AlertCircle,
  AlertTriangle, Info, Sparkles, ChevronDown, ChevronUp, ArrowRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/authStore';
import { useArchitectureStore } from '../../stores/architectureStore';
import { useComplianceStore } from '../../stores/complianceStore';
import type { PolicyDraft } from '@thearchitect/shared';

const SEVERITY_CONFIG = {
  critical: { icon: AlertCircle, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/30', label: 'Critical' },
  high: { icon: AlertCircle, color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30', label: 'High' },
  medium: { icon: AlertTriangle, color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', label: 'Medium' },
  low: { icon: Info, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/30', label: 'Low' },
};

interface DraftState {
  draft: PolicyDraft;
  status: 'pending' | 'approved' | 'rejected' | 'editing';
}

export function PolicyDraftReview() {
  const navigate = useNavigate();
  const { projectId: routeProjectId } = useParams<{ projectId: string }>();
  const projectId = useArchitectureStore((s) => s.projectId) || routeProjectId;
  const token = useAuthStore((s) => s.token);
  const {
    selectedStandardId,
    pipelineStates,
    policyDrafts,
    isGeneratingPolicies,
    policyGenerationProgress,
    setPolicyDrafts,
    setGeneratingPolicies,
    setPolicyGenerationProgress,
    approvePolicies,
    selectStandard,
    loadPipelineStatus,
  } = useComplianceStore();

  // Auto-select first standard if none selected
  useEffect(() => {
    if (!selectedStandardId && pipelineStates.length > 0) {
      selectStandard(pipelineStates[0].standardId);
    }
  }, [selectedStandardId, pipelineStates, selectStandard]);

  // Ensure pipeline data is loaded
  useEffect(() => {
    if (projectId && pipelineStates.length === 0) {
      loadPipelineStatus(projectId);
    }
  }, [projectId, pipelineStates.length, loadPipelineStatus]);

  const [draftStates, setDraftStates] = useState<DraftState[]>([]);
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(new Set());
  const [isApproving, setIsApproving] = useState(false);

  const toggleExpanded = (i: number) => {
    setExpandedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };
  const expandAll = () => setExpandedIndices(new Set(draftStates.map((_, i) => i)));
  const collapseAll = () => setExpandedIndices(new Set());
  const [savedCount, setSavedCount] = useState(0);
  const [noDraftsFound, setNoDraftsFound] = useState(false);

  // Start policy generation via SSE
  const generatePolicies = useCallback(async () => {
    if (!projectId || !selectedStandardId) {
      toast.error('No project or standard selected');
      return;
    }
    if (!token) {
      toast.error('Not authenticated — please reload the page');
      return;
    }

    setGeneratingPolicies(true);
    setPolicyGenerationProgress('');
    setPolicyDrafts([]);
    setDraftStates([]);
    setNoDraftsFound(false);
    let progressAccum = '';
    let receivedDrafts = false;

    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const response = await fetch(
        `${apiBase}/projects/${projectId}/standards/${selectedStandardId}/generate-policies`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || `Error ${response.status}`);
      }

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.text) {
              progressAccum += parsed.text;
              setPolicyGenerationProgress(progressAccum);
            }
            if (parsed.done && parsed.drafts) {
              receivedDrafts = true;
              const drafts: PolicyDraft[] = parsed.drafts;
              setPolicyDrafts(drafts);
              setDraftStates(drafts.map((d) => ({ draft: d, status: 'pending' })));
              if (drafts.length === 0) {
                setNoDraftsFound(true);
              }
            }
          } catch (e) {
            if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
              throw e;
            }
          }
        }
      }

      // Stream ended without sending any drafts event
      if (!receivedDrafts) {
        setNoDraftsFound(true);
        toast.error('AI returned no policy drafts — the standard may not contain extractable requirements');
      }
    } catch (err) {
      toast.error((err as Error).message || 'Policy generation failed');
    } finally {
      setGeneratingPolicies(false);
    }
  }, [projectId, selectedStandardId, token, setGeneratingPolicies, setPolicyGenerationProgress, setPolicyDrafts]);

  const setDraftStatus = (index: number, status: DraftState['status']) => {
    setDraftStates((prev) => prev.map((d, i) => (i === index ? { ...d, status } : d)));
  };

  const approveAll = () => {
    setDraftStates((prev) => prev.map((d) => d.status === 'pending' ? { ...d, status: 'approved' } : d));
  };

  const rejectAll = () => {
    setDraftStates((prev) => prev.map((d) => d.status === 'pending' ? { ...d, status: 'rejected' } : d));
  };

  const submitApproved = async () => {
    if (!projectId || !selectedStandardId) return;
    const approved = draftStates.filter((d) => d.status === 'approved').map((d) => d.draft);
    if (approved.length === 0) {
      toast.error('No policies approved');
      return;
    }

    setIsApproving(true);
    try {
      const { created, rejectedRules } = await approvePolicies(projectId, selectedStandardId, approved);
      if (rejectedRules.length > 0) {
        const list = rejectedRules.map((r) => `${r.policyName} — rule ${r.index + 1}: ${r.reason}`).join('\n');
        toast.error(`${rejectedRules.length} rule(s) dropped — they could not be evaluated:\n${list}`, { duration: 10000 });
      }
      if (created > 0) {
        toast.success(`${created} policies created`);
        setSavedCount(created);
        setDraftStates([]);
        setPolicyDrafts([]);
      }
    } finally {
      setIsApproving(false);
    }
  };

  const approvedCount = draftStates.filter((d) => d.status === 'approved').length;
  const rejectedCount = draftStates.filter((d) => d.status === 'rejected').length;
  const pendingCount = draftStates.filter((d) => d.status === 'pending').length;

  if (!selectedStandardId) {
    return (
      <div className="p-4 text-center text-gray-500 text-sm">
        Select a standard in the Pipeline tab to generate policies.
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4">
      {/* Success state after saving policies */}
      {savedCount > 0 && draftStates.length === 0 && !isGeneratingPolicies && (
        <div className="bg-[var(--accent-default)]/10 border border-[var(--accent-default)]/30 rounded-lg p-5 text-center space-y-3">
          <div className="flex items-center justify-center gap-2 text-[var(--accent-default)]">
            <Check size={20} />
            <span className="text-base font-semibold">{savedCount} Policies Saved</span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Policies are now active. See what architecture changes are needed to comply.
          </p>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => setSavedCount(0)}
              className="px-4 py-2 text-sm text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded hover:bg-[var(--surface-overlay)] transition"
            >
              Generate More
            </button>
            <button
              onClick={() => navigate(`/project/${projectId}/compliance/elements`)}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#7c3aed] hover:bg-[#6d28d9] rounded transition"
            >
              View Required Changes <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* No Drafts Found */}
      {noDraftsFound && draftStates.length === 0 && !isGeneratingPolicies && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-5 text-center space-y-3">
          <div className="flex items-center justify-center gap-2 text-yellow-400">
            <AlertTriangle size={20} />
            <span className="text-base font-semibold">No Policy Requirements Found</span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            The AI could not extract any evaluable requirements from this standard.
            This can happen if the PDF was not parsed correctly or has too few sections.
          </p>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => { setNoDraftsFound(false); generatePolicies(); }}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#7c3aed] hover:bg-[#6d28d9] rounded transition"
            >
              <Sparkles size={14} /> Try Again
            </button>
          </div>
        </div>
      )}

      {/* Generate Button */}
      {savedCount === 0 && !noDraftsFound && draftStates.length === 0 && !isGeneratingPolicies && (
        <button
          onClick={generatePolicies}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#7c3aed] hover:bg-[#6d28d9] text-white rounded text-sm font-medium transition-colors"
        >
          <Sparkles size={16} />
          Generate Policy Drafts
        </button>
      )}

      {/* Generation Progress */}
      {isGeneratingPolicies && (
        <div className="bg-[#111827] border border-[var(--border-subtle)] rounded p-4">
          <div className="flex items-center gap-2 text-sm text-[#38bdf8] mb-2">
            <Loader2 size={16} className="animate-spin" />
            Analyzing standard sections...
          </div>
          {policyGenerationProgress && (
            <div className="text-xs text-gray-500 max-h-24 overflow-y-auto font-mono">
              {policyGenerationProgress.slice(-200)}
            </div>
          )}
        </div>
      )}

      {/* Draft Cards */}
      {draftStates.length > 0 && (
        <>
          {/* Bulk Actions */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-400">
              {draftStates.length} drafts — {approvedCount} approved, {rejectedCount} rejected, {pendingCount} pending
            </span>
            <div className="flex gap-2">
              <button
                onClick={expandedIndices.size === draftStates.length ? collapseAll : expandAll}
                className="text-xs px-3 py-1.5 rounded bg-slate-500/10 text-slate-300 hover:bg-slate-500/20"
              >
                {expandedIndices.size === draftStates.length ? 'Collapse all' : 'Expand all'}
              </button>
              <button onClick={approveAll} className="text-xs px-3 py-1.5 rounded bg-green-500/10 text-green-400 hover:bg-green-500/20">
                Approve All
              </button>
              <button onClick={rejectAll} className="text-xs px-3 py-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20">
                Reject All
              </button>
            </div>
          </div>

          {/* Draft List */}
          <div className="space-y-3 max-h-[60vh] overflow-y-auto">
            {draftStates.map((ds, i) => {
              // LLM output is unvalidated on the generate path — guard against
              // out-of-domain severity values so one bad draft can't crash the list.
              const sev = SEVERITY_CONFIG[ds.draft.severity] ?? SEVERITY_CONFIG.medium;
              const SevIcon = sev.icon;
              const isExpanded = expandedIndices.has(i);

              return (
                <div
                  key={i}
                  className={`border rounded-lg p-3.5 transition-colors ${
                    ds.status === 'approved'
                      ? 'bg-green-500/5 border-green-500/30'
                      : ds.status === 'rejected'
                      ? 'bg-red-500/5 border-red-500/30 opacity-60'
                      : 'bg-[#111827] border-[var(--border-subtle)]'
                  }`}
                >
                  {/* Header */}
                  <div className="flex items-start gap-2.5">
                    <SevIcon size={18} className={`${sev.color} mt-0.5 shrink-0`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-white truncate">{ds.draft.name}</div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        §{ds.draft.sourceSection} {ds.draft.sourceSectionTitle}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Confidence badge — generation confidence, not related to severity */}
                      <span
                        title="AI generation confidence for this draft"
                        className={`text-xs px-2 py-0.5 rounded ${
                        ds.draft.confidence >= 0.8 ? 'bg-green-500/10 text-green-400'
                        : ds.draft.confidence >= 0.5 ? 'bg-yellow-500/10 text-yellow-400'
                        : 'bg-red-500/10 text-red-400'
                      }`}>
                        {Math.round(ds.draft.confidence * 100)}% conf.
                      </span>
                      {/* Severity badge — classification of future violations (how bad,
                          weighs into the compliance score). NOT enforcement (what happens
                          on violation — approved drafts start as advisory) and NOT a
                          generation error (THE-389, THE-442) */}
                      <span
                        title={`Severity: violations of this policy will be classified as "${sev.label}" — how serious a violation is, weighted in the compliance score. Enforcement (what happens on violation) is a separate setting; approved policies start as advisory. Not a generation error.`}
                        className={`text-xs px-2 py-0.5 rounded ${sev.bg} ${sev.color}`}
                      >
                        Severity: {sev.label}
                      </span>
                    </div>
                  </div>

                  {/* Description */}
                  <p className="text-sm text-gray-400 mt-2 line-clamp-2">{ds.draft.description}</p>

                  {/* Expandable Rules */}
                  <button
                    onClick={() => toggleExpanded(i)}
                    className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-300 mt-2"
                  >
                    {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    {ds.draft.rules.length} rule{ds.draft.rules.length !== 1 ? 's' : ''}
                    {ds.draft.scope.layers.length > 0 && ` · ${ds.draft.scope.layers.join(', ')}`}
                  </button>

                  {isExpanded && (
                    <div className="mt-2 space-y-1.5">
                      {ds.draft.rules.map((rule, ri) => (
                        <div key={ri} className="text-xs bg-[var(--surface-raised)] rounded px-3 py-2 font-mono text-gray-300">
                          <span className="text-[#38bdf8]">{rule.field}</span>
                          {' '}<span className="text-[#7c3aed]">{rule.operator}</span>
                          {' '}<span className="text-green-400">{JSON.stringify(rule.value)}</span>
                          <div className="text-gray-500 mt-0.5 font-sans">{rule.message}</div>
                        </div>
                      ))}
                      {ds.draft.scope.elementTypes.length > 0 && (
                        <div className="text-xs text-gray-500">
                          Scope: {ds.draft.scope.elementTypes.join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  {ds.status === 'pending' && (
                    <div className="flex gap-2 mt-2.5">
                      <button
                        onClick={() => setDraftStatus(i, 'approved')}
                        className="flex items-center gap-1 text-xs px-3 py-1.5 rounded bg-green-500/10 text-green-400 hover:bg-green-500/20"
                      >
                        <Check size={14} /> Approve
                      </button>
                      <button
                        onClick={() => setDraftStatus(i, 'rejected')}
                        className="flex items-center gap-1 text-xs px-3 py-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                      >
                        <X size={14} /> Reject
                      </button>
                    </div>
                  )}
                  {ds.status !== 'pending' && (
                    <button
                      onClick={() => setDraftStatus(i, 'pending')}
                      className="text-xs text-gray-500 hover:text-gray-300 mt-2.5"
                    >
                      Undo
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Submit Approved */}
          {approvedCount > 0 && (
            <button
              onClick={submitApproved}
              disabled={isApproving}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded text-sm font-medium transition-colors"
            >
              {isApproving ? (
                <><Loader2 size={16} className="animate-spin" /> Saving...</>
              ) : (
                <><FileCheck size={16} /> Save {approvedCount} Approved Policies</>
              )}
            </button>
          )}
        </>
      )}
    </div>
  );
}
