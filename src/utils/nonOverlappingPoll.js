// Periodic read-only refresh. Never queue ticks while a request is pending.
export function startNonOverlappingPoll(task, {
    intervalMs,
    isVisible = () => true,
    schedule = setInterval,
    unschedule = clearInterval,
    onError = () => {},
}) {
    let stopped = false;
    let active = null;
    const tick = async () => {
        if (stopped || active || !isVisible()) return;
        const controller = new AbortController();
        active = controller;
        try {
            await task(controller.signal);
        } catch (error) {
            if (!controller.signal.aborted) onError(error);
        } finally {
            if (active === controller) active = null;
        }
    };
    const timer = schedule(tick, intervalMs);
    return () => {
        stopped = true;
        unschedule(timer);
        active?.abort();
    };
}
