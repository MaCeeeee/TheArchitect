import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Toolbar from './Toolbar';
import Sidebar from './Sidebar';
import BreadcrumbBar from './BreadcrumbBar';
import BPMNImportDialog from './BPMNImportDialog';
import N8nImportDialog from './N8nImportDialog';
import CSVImportDialog from './CSVImportDialog';
import ImportMappingDialog from '../import/ImportMappingDialog';
import Walkthrough from './Walkthrough';
import TeamChat from '../collaboration/TeamChat';
import MFASetup from '../security/MFASetup';
import RedundancyPanel from '../copilot/RedundancyPanel';
import DecisionPatternLibrary from '../patterns/DecisionPatternLibrary';
import CriticalityBreakdownPopover from './CriticalityBreakdownPopover';
import LiveMappingModal from '../compliance/LiveMappingModal';
import RequirementsGeneratorModal from '../compliance/RequirementsGeneratorModal';
import { useUIStore } from '../../stores/uiStore';
import { useArchitectureStore } from '../../stores/architectureStore';
import { useComplianceStore } from '../../stores/complianceStore';

export default function MainLayout() {
  const isSidebarOpen = useUIStore((s) => s.isSidebarOpen);
  const isChatOpen = useUIStore((s) => s.showChat);
  const toggleChat = useUIStore((s) => s.toggleChat);
  const [showBPMNImport, setShowBPMNImport] = useState(false);
  const [showN8nImport, setShowN8nImport] = useState(false);
  const [showCSVImport, setShowCSVImport] = useState(false);
  const [showImportMapping, setShowImportMapping] = useState(false);
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const projectId = useArchitectureStore((s) => s.projectId);
  const [showMFASetup, setShowMFASetup] = useState(false);
  const [showRedundancyPanel, setShowRedundancyPanel] = useState(false);
  const [showPatternLibrary, setShowPatternLibrary] = useState(false);
  const [showLiveMapping, setShowLiveMapping] = useState(false);
  const [showRequirementsGenerator, setShowRequirementsGenerator] = useState(false);
  const navigate = useNavigate();
  const requirementStageEnabled = useComplianceStore((s) => s.requirementStageEnabled);

  // The flag is global in the store, not per project: reset it before loading
  // the new project's value so project A's flag never shows for project B.
  useEffect(() => {
    useComplianceStore.setState({ requirementStageEnabled: false });
    if (projectId) void useComplianceStore.getState().loadRequirementStageAvailability(projectId);
  }, [projectId]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--surface-base)]">
      {/* Sidebar */}
      {isSidebarOpen && <Sidebar />}

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <Toolbar
          onOpenBPMNImport={() => setShowBPMNImport(true)}
          onOpenN8nImport={() => setShowN8nImport(true)}
          onOpenCSVImport={() => setShowCSVImport(true)}
          onOpenImportMapping={projectId ? () => setShowImportMapping(true) : undefined}
          onOpenWalkthrough={() => setShowWalkthrough(true)}
          onOpenRedundancyPanel={projectId ? () => setShowRedundancyPanel(true) : undefined}
          onOpenPatternLibrary={() => setShowPatternLibrary(true)}
          onOpenLiveMapping={projectId ? () => setShowLiveMapping(true) : undefined}
          onOpenRequirementsGenerator={
            projectId
              ? () =>
                  requirementStageEnabled
                    ? navigate(`/project/${projectId}/compliance/requirements`)
                    : setShowRequirementsGenerator(true)
              : undefined
          }
        />
        <BreadcrumbBar />
        <main className="flex-1 relative overflow-hidden">
          <Outlet />
          {/* Collaboration overlays */}
          <TeamChat isOpen={isChatOpen} onClose={toggleChat} />
        </main>
      </div>

      {/* Modals */}
      <BPMNImportDialog isOpen={showBPMNImport} onClose={() => setShowBPMNImport(false)} />
      <N8nImportDialog isOpen={showN8nImport} onClose={() => setShowN8nImport(false)} />
      <CSVImportDialog isOpen={showCSVImport} onClose={() => setShowCSVImport(false)} />
      {projectId && (
        <ImportMappingDialog
          isOpen={showImportMapping}
          onClose={() => setShowImportMapping(false)}
          projectId={projectId}
          onImportComplete={() => setShowImportMapping(false)}
        />
      )}
      <Walkthrough isOpen={showWalkthrough} onClose={() => setShowWalkthrough(false)} />
      <MFASetup isOpen={showMFASetup} onClose={() => setShowMFASetup(false)} />
      <RedundancyPanel
        isOpen={showRedundancyPanel}
        onClose={() => setShowRedundancyPanel(false)}
        projectId={projectId}
      />
      <DecisionPatternLibrary
        isOpen={showPatternLibrary}
        onClose={() => setShowPatternLibrary(false)}
        projectId={projectId}
      />
      <CriticalityBreakdownPopover projectId={projectId} />
      <LiveMappingModal isOpen={showLiveMapping} onClose={() => setShowLiveMapping(false)} />
      <RequirementsGeneratorModal isOpen={showRequirementsGenerator} onClose={() => setShowRequirementsGenerator(false)} />
    </div>
  );
}
