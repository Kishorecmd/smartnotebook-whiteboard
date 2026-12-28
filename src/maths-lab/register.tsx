import { lazy, Suspense, type FC } from 'react';
import { Calculator } from 'lucide-react';
import { TeachingToolRegistry } from '../teaching-tools/TeachingToolRegistry';
import { openMathsLab } from './open';

const MathsLab = lazy(() => import('./MathsLab').then((module) => ({ default: module.MathsLab })));
const MathsLabTool: FC = () => <Suspense fallback={null}><MathsLab /></Suspense>;

export const registerMathsLab = () => TeachingToolRegistry.register({
  id: 'maths-lab', name: 'Maths Lab', icon: Calculator, category: 'MATHEMATICS', type: 'overlay-ui',
  description: 'Counting, ten frames, place value, fractions, money, clock, geometry and graphs, from Pre-KG to Grade 5.', component: MathsLabTool,
});

/** Takes the teacher from a simple tool to the fuller activity in Maths Lab. */
export const LabLink: FC<{ tool: string; children: string }> = ({ tool, children }) => <button type="button" onClick={() => openMathsLab(tool)}
  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-900"><Calculator size={18} aria-hidden="true" />{children}</button>;
