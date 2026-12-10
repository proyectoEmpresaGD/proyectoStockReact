import { useLanguage } from '../i18n/LanguageContext.jsx';
import LocalizedElement from '../i18n/LocalizedElement.jsx';
import React, { useId } from 'react';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';

const PaginationControls = ({ currentPage, totalPages, handlePageChange }) => {
    const { t } = useLanguage();
    const selectId = useId();
    const safeTotalPages = Math.max(1, Number.isSafeInteger(Number(totalPages)) ? Number(totalPages) : 1);
    const safeCurrentPage = Math.min(Math.max(1, Number.isSafeInteger(Number(currentPage)) ? Number(currentPage) : 1), safeTotalPages);

    const windowSize = 5;
    const half = Math.floor(windowSize / 2);
    let start = Math.max(1, safeCurrentPage - half);
    let end = Math.min(safeTotalPages, safeCurrentPage + half);

    if (end - start < windowSize - 1) {
        start = Math.max(1, end - windowSize + 1);
        end = Math.min(safeTotalPages, start + windowSize - 1);
    }

    const pageNumbers = [];
    for (let page = start; page <= end; page += 1) pageNumbers.push(page);

    const changePage = (page) => {
        handlePageChange(Math.min(Math.max(1, page), safeTotalPages));
    };

    const arrowClass = 'cjm-icon-button inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40';
    const pageClass = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition';

    if (safeTotalPages <= 1) return null;

    return (
        <LocalizedElement><nav className="cjm-pagination mt-5 flex w-full items-center justify-center gap-2" aria-label="Paginación">
            <LocalizedElement><button
                type="button"
                onClick={() => changePage(safeCurrentPage - 1)}
                disabled={safeCurrentPage === 1}
                className={arrowClass}
                aria-label="Página anterior"
            >
                <FaChevronLeft aria-hidden="true" />
            </button></LocalizedElement>

            <div className="flex min-w-0 flex-1 items-center justify-center sm:hidden">
                <label className="sr-only" htmlFor={selectId}>{t("Página actual")}</label>
                <select
                    id={selectId}
                    value={safeCurrentPage}
                    onChange={(event) => changePage(Number(event.target.value))}
                    className="cjm-input min-h-11 max-w-[190px] rounded-xl px-3 py-2 text-center text-sm font-semibold"
                >
                    {Array.from({ length: safeTotalPages }, (_, index) => index + 1).map((page) => (
                        <option key={page} value={page}>
                            {t('Página {page} de {total}', { page, total: safeTotalPages })}
                        </option>
                    ))}
                </select>
            </div>

            <div className="hidden flex-wrap items-center justify-center gap-1.5 sm:flex">
                {start > 1 && (
                    <>
                        <button
                            type="button"
                            onClick={() => changePage(1)}
                            aria-label={t("Primera página")}
                            className={`${pageClass} border-[var(--cjm-border)] bg-[var(--cjm-surface)] text-[var(--cjm-text)] hover:bg-[var(--cjm-surface-muted)]`}
                        >
                            1
                        </button>
                        {start > 2 && <span className="cjm-muted px-1" aria-hidden="true">…</span>}
                    </>
                )}

                {pageNumbers.map((page) => {
                    const active = page === safeCurrentPage;
                    return (
                        <button
                            type="button"
                            key={page}
                            onClick={() => changePage(page)}
                            aria-label={t('Página {page} de {total}', { page, total: safeTotalPages })}
                            aria-current={active ? 'page' : undefined}
                            className={`${pageClass} ${
                                active
                                    ? 'cjm-pagination-active'
                                    : 'border-[var(--cjm-border)] bg-[var(--cjm-surface)] text-[var(--cjm-text)] hover:bg-[var(--cjm-surface-muted)]'
                            }`}
                        >
                            {page}
                        </button>
                    );
                })}

                {end < safeTotalPages && (
                    <>
                        {end < safeTotalPages - 1 && <span className="cjm-muted px-1" aria-hidden="true">…</span>}
                        <button
                            type="button"
                            onClick={() => changePage(safeTotalPages)}
                            aria-label={t("Última página")}
                            className={`${pageClass} border-[var(--cjm-border)] bg-[var(--cjm-surface)] text-[var(--cjm-text)] hover:bg-[var(--cjm-surface-muted)]`}
                        >
                            {safeTotalPages}
                        </button>
                    </>
                )}
            </div>

            <LocalizedElement><button
                type="button"
                onClick={() => changePage(safeCurrentPage + 1)}
                disabled={safeCurrentPage === safeTotalPages}
                className={arrowClass}
                aria-label="Página siguiente"
            >
                <FaChevronRight aria-hidden="true" />
            </button></LocalizedElement>
        </nav></LocalizedElement>
    );
};

export default PaginationControls;
