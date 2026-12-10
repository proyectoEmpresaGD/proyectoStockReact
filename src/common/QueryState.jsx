import React from 'react';
import { FiAlertCircle, FiRefreshCw } from 'react-icons/fi';
import TranslatedText from '../i18n/TranslatedText.jsx';

export function QueryLoading({ message }) {
    return (
        <div className="cjm-query-state cjm-query-loading" role="status">
            <p className="app-text font-semibold"><TranslatedText>{message}</TranslatedText></p>
            <div className="cjm-query-skeleton" aria-hidden="true">
                {[0, 1, 2].map((row) => <div key={row} className="cjm-query-skeleton-row"><span /><span /></div>)}
            </div>
        </div>
    );
}

export function QueryError({ message, onRetry, busy = false }) {
    return (
        <div className="cjm-query-state cjm-query-error">
            <div role="alert" className="cjm-query-message">
                <FiAlertCircle aria-hidden="true" />
                <span><TranslatedText>{message}</TranslatedText></span>
            </div>
            {onRetry && <button type="button" className="cjm-secondary-button" onClick={onRetry} disabled={busy}>
                <FiRefreshCw aria-hidden="true" /><TranslatedText>Reintentar</TranslatedText>
            </button>}
        </div>
    );
}
