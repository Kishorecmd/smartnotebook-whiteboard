import { create } from 'zustand';
import { useWhiteboardStore } from '../store';
import { openOnBoard } from '../teaching-tools/launch';

/** The activity a button elsewhere asked for. The lab clears it once it has opened. */
export const useWantedTool = create<{ tool: string | null }>(() => ({ tool: null }));
export function openMathsLab(tool?: string) {
  useWantedTool.setState({ tool: tool ?? null });
  // The bar of a selected ruler or compass would sit on top of the lab.
  useWhiteboardStore.getState().engine?.setSelectedIds([]);
  openOnBoard({ teachingTool: 'maths-lab' });
}
