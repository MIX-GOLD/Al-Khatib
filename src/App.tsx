import { useEffect, useMemo, useState } from 'react';
import { DesignSidebar } from './components/DesignSidebar';
import { TopBar } from './components/TopBar';
import { TreeCanvas } from './components/TreeCanvas';
import { SEED_FAMILY_TREE } from './data/seedFamily';
import { TREE_THEMES } from './data/themes';
import { FamilyTreeDocument, TreeDesignConfig } from './types/family';
import { updateTreeDesign } from './utils/familyActions';
import { computeTreeLayout } from './utils/treeLayout';

const DESIGN_STORAGE_KEY = 'al_khatib_design_v1';

const VISUAL_DESIGN_KEYS: Array<
  keyof Pick<
    TreeDesignConfig,
    'theme' | 'layoutDirection' | 'cardStyle' | 'connectorStyle' | 'showOrnateBorder'
  >
> = ['theme', 'layoutDirection', 'cardStyle', 'connectorStyle', 'showOrnateBorder'];

function loadInitialDocument(): FamilyTreeDocument {
  try {
    const raw = localStorage.getItem(DESIGN_STORAGE_KEY);
    if (!raw) return SEED_FAMILY_TREE;
    const parsed = JSON.parse(raw) as Partial<TreeDesignConfig>;
    if (!parsed || typeof parsed !== 'object') return SEED_FAMILY_TREE;
    const patch: Partial<TreeDesignConfig> = {};
    for (const key of VISUAL_DESIGN_KEYS) {
      if (parsed[key] !== undefined) {
        (patch as Record<string, unknown>)[key] = parsed[key];
      }
    }
    return updateTreeDesign(SEED_FAMILY_TREE, patch);
  } catch {
    return SEED_FAMILY_TREE;
  }
}

export default function App() {
  const [doc, setDoc] = useState<FamilyTreeDocument>(loadInitialDocument);
  const [selectedMemberId, setSelectedMemberId] = useState<string>(() => doc.rootId);

  useEffect(() => {
    try {
      const visualDesign = {
        theme: doc.design.theme,
        layoutDirection: doc.design.layoutDirection,
        cardStyle: doc.design.cardStyle,
        connectorStyle: doc.design.connectorStyle,
        showOrnateBorder: doc.design.showOrnateBorder,
      };
      localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(visualDesign));
    } catch {
      // Ignore quota errors
    }
  }, [doc.design]);

  const theme = TREE_THEMES[doc.design.theme] || TREE_THEMES.andalusian;
  const layout = useMemo(() => computeTreeLayout(doc), [doc]);

  const handleSelectMember = (id: string, forceSelect = false) => {
    setSelectedMemberId((prev) => (!forceSelect && prev === id ? doc.rootId : id));
  };

  const handleUpdateDesign = (patch: Partial<TreeDesignConfig>) => {
    setDoc((prev) => updateTreeDesign(prev, patch));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      <TopBar />

      <main className="flex flex-1 flex-col-reverse lg:flex-none lg:flex-row lg:h-[calc(100vh-57px)] lg:overflow-hidden">
        <DesignSidebar
          doc={doc}
          onUpdateDesign={handleUpdateDesign}
        />
        <div className="flex flex-none h-[calc(100dvh-57px)] min-h-[480px] lg:flex-1 lg:min-w-0 lg:min-h-0 lg:h-full flex-col">
          <TreeCanvas
            doc={doc}
            layout={layout}
            theme={theme}
            selectedMemberId={selectedMemberId}
            onSelectMember={handleSelectMember}
          />
        </div>
      </main>
    </div>
  );
}
