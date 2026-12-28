import { create } from 'zustand';
import { useWhiteboardStore } from '../store';
import { openOnBoard } from '../teaching-tools/launch';

/** The activity a button elsewhere asked for. The lab clears it once it has opened. */
export const useWantedTool = create<{ tool: string | null }>(() => ({ tool: null }));
export function openMathsLab(tool?: string) {
  useWantedTool.setState({ tool: tool ?? null });
  // The bar of a selected ruler or compass would sit on top of the lab.
  const store = useWhiteboardStore.getState();
  store.engine?.setSelectedIds([]);
  if (store.activeOverlayTools.includes('science-lab')) store.toggleOverlayTool('science-lab');
  openOnBoard({ teachingTool: 'maths-lab' });
}
