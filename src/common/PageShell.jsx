import React from 'react';

function PageShell({ children, maxWidth = 'max-w-6xl', className = '', variant = 'editorial' }) {
    return (
        <div className={`cjm-page cjm-page--${variant}`}>
            <div
                className={`cjm-panel mx-auto w-full ${maxWidth} rounded-3xl p-4 sm:p-6 md:p-8 ${className}`}
            >
                <div className="cjm-editorial-rule" aria-hidden="true" />
                {children}
            </div>
        </div>
    );
}

export default PageShell;
