// Integration-only lifecycle: the original editor stays mounted when parked,
// retaining its project, panel state, history and canvas view between tabs.
export const STAGE_VISIBILITY = "funklab:stages-visibility";
let host: HTMLElement | null = null;
export function setStageHost(value: HTMLElement) {
  host = value;
}
export function stageIsActive() {
  return !!host?.isConnected && !host.hidden;
}
