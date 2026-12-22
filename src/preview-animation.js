const SAMPLE_SECONDS = 3;

export function runPreviewAnimation(open, { loop = false, render, onFinish } = {}) {
  let clip;
  let elapsed;
  let duration;
  let frame;
  let previous = performance.now();

  function begin() {
    clip = open();
    elapsed = 0;
    duration = clip.duration ?? (loop ? Infinity : SAMPLE_SECONDS);
    clip.start?.();
    clip.frame?.(0, 0);
  }

  function tick(now) {
    const dt = Math.min(duration - elapsed, Math.max(0, Math.min(0.05, (now - previous) / 1000)));
    previous = now;
    elapsed += dt;
    clip.frame?.(elapsed, dt);
    if (elapsed >= duration) {
      clip.end?.();
      clip = null;
      if (!loop) {
        onFinish?.();
        return;
      }
      begin();
    }
    render(dt);
    frame = requestAnimationFrame(tick);
  }

  begin();
  render(0);
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    clip?.end?.();
    clip = null;
  };
}
