import { create } from 'zustand';
import { useWhiteboardStore } from '../store';
import { openOnBoard } from '../teaching-tools/launch';

/** The activity a button elsewhere asked for. The lab clears it once it has opened. */
export const useWantedModel = create<{ model: string | null }>(() => ({ model: null }));
export function openScienceLab(model?: string) {
  useWantedModel.setState({ model: model ?? null });
  const store = useWhiteboardStore.getState();
  store.engine?.setSelectedIds([]);
  // The two labs open in the same place, so only one is open at a time.
  if (store.activeOverlayTools.includes('maths-lab')) store.toggleOverlayTool('maths-lab');
  openOnBoard({ teachingTool: 'science-lab' });
}
