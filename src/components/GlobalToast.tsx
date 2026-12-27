import React from 'react';
import { useWhiteboardStore } from '../store/useWhiteboardStore';

export const GlobalToast: React.FC = () => {
  const message = useWhiteboardStore((state) => state.toastMessage);
  const action = useWhiteboardStore((state) => state.toastAction);
  const dismiss = useWhiteboardStore((state) => state.dismissToast);

  if (!message) return null;

  return (
    <div className="wb-toast" role="status">
      <span>{message}</span>
      {action && <button type="button" onClick={() => { dismiss(); action.run(); }}>{action.label}</button>}
    </div>
  );
};
