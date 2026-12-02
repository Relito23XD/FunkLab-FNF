import {
  stageIsActive,
  stageIsInteracting,
  STAGE_INTERACTION,
  STAGE_VISIBILITY,
} from "../workspace-host";

/** Secondary animations never compete with a canvas gesture or render offscreen. */
export function startPreviewLoop(
  canvas: HTMLCanvasElement,
  draw: (now: number) => void,
  fps = 24,
) {
  let visible = typeof IntersectionObserver === "undefined";
  let frame: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const active = () =>
    !disposed &&
    visible &&
    !document.hidden &&
    stageIsActive() &&
    !stageIsInteracting();
  const cancel = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    if (timer !== null) clearTimeout(timer);
    frame = null;
    timer = null;
  };
  const schedule = () => {
    if (active() && frame === null && timer === null)
      frame = requestAnimationFrame(tick);
  };
  const tick = (now: number) => {
    frame = null;
    if (!active()) return;
    draw(now);
    timer = setTimeout(
      () => {
        timer = null;
        schedule();
      },
      1000 / Math.max(1, fps),
    );
  };
  const sync = () => {
    cancel();
    schedule();
  };
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver((entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          sync();
        });
  observer?.observe(canvas);
  for (const event of ["visibilitychange", STAGE_VISIBILITY, STAGE_INTERACTION])
    document.addEventListener(event, sync);
  schedule();
  return () => {
    disposed = true;
    cancel();
    observer?.disconnect();
    for (const event of [
      "visibilitychange",
      STAGE_VISIBILITY,
      STAGE_INTERACTION,
    ])
      document.removeEventListener(event, sync);
  };
}
