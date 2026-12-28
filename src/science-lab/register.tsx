import { lazy, Suspense, type FC } from 'react';
import { FlaskConical } from 'lucide-react';
import { TeachingToolRegistry } from '../teaching-tools/TeachingToolRegistry';

const ScienceLab = lazy(() => import('./ScienceLab').then((module) => ({ default: module.ScienceLab })));
const ScienceLabTool: FC = () => <Suspense fallback={null}><ScienceLab /></Suspense>;

export const registerScienceLab = () => TeachingToolRegistry.register({
  id: 'science-lab', name: 'Science Lab', icon: FlaskConical, category: 'SCIENCE', type: 'overlay-ui',
  description: 'Plants, animals, the body, space, weather, magnets, circuits, light and investigations, from Pre-KG to Grade 5.', component: ScienceLabTool,
});
