/**
 * Reutilizado por navegación móvil y diálogos. No altera el comportamiento
 * de los botones; solo contiene el foco al navegar con Tab.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function getVisibleFocusable(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll(FOCUSABLE)).filter((element) =>
        !element.hasAttribute('disabled') &&
        !element.matches?.(':disabled') &&
        (typeof element.tabIndex !== 'number' || element.tabIndex >= 0) &&
        !element.closest('[hidden], [inert]') &&
        element.ownerDocument?.defaultView?.getComputedStyle(element).visibility !== 'hidden' &&
        element.ownerDocument?.defaultView?.getComputedStyle(element).visibility !== 'collapse' &&
        element.getClientRects().length > 0
    );
}

/** No intercepta Tab entre controles; solo cuando se escapa por un extremo. */
export function keepFocusInside(event, container, activeElement = document.activeElement) {
    if (event.key !== 'Tab' || !container) return;
    const candidates = getVisibleFocusable(container);
    if (!candidates.length) {
        event.preventDefault();
        container.focus?.();
        return;
    }
    const first = candidates[0];
    const last = candidates[candidates.length - 1];
    if (!candidates.includes(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}
