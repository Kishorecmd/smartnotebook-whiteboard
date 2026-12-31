import { Component, type ReactNode } from 'react';

/** If one model can't be drawn, only its picture is lost: the lab and the whiteboard carry on. */
export class ModelGuard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <p className="ml-note" role="alert">This model could not be shown. Press Reset to start it again.</p> : this.props.children; }
}
