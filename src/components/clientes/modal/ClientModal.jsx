import TranslatedText from '../../../i18n/TranslatedText.jsx';
import LocalizedElement from '../../../i18n/LocalizedElement.jsx';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Tab } from '@headlessui/react';
import {
    FiBookOpen,
    FiClock,
    FiInfo,
    FiMail,
    FiMapPin,
    FiPhone,
    FiShoppingBag,
    FiX,
} from 'react-icons/fi';
import InfoTab from './InfoTab';
import PendingOrdersTab from './PendingOrdersTab';
import PurchasedTab from './PurchasedTab';
import CatalogTab from './CatalogTab';
import '../clientesResponsive.css';
import { keepFocusInside } from '../../../utils/keyboardFocus.js';
import { useLanguage } from '../../../i18n/LanguageContext.jsx';

const SECTIONS = [
    { id: 'info', title: 'Información', subtitle: 'Contacto y datos comerciales', icon: FiInfo },
    { id: 'pending', title: 'Pedidos pendientes', subtitle: 'Artículos por servir', icon: FiClock },
    { id: 'purchased', title: 'Historial de compras', subtitle: 'Productos y facturas', icon: FiShoppingBag },
    { id: 'catalog', title: 'Catálogo', subtitle: 'Comprados y no comprados', icon: FiBookOpen },
];

export default function ClientModal({
    modalVisible,
    selectedClientDetails,
    closeModal,
    updateClientBilling,
    initialTab = 'info',
}) {
    const { t } = useLanguage();
    const titleId = useId();
    const dialogRef = useRef(null);
    const closeRef = useRef(null);
    const closeCallback = useRef(closeModal);
    closeCallback.current = closeModal;
    const initialIndex = useMemo(() => {
        const foundIndex = SECTIONS.findIndex((section) => section.id === initialTab);
        return foundIndex === -1 ? 0 : foundIndex;
    }, [initialTab]);
    const [selectedIndex, setSelectedIndex] = useState(initialIndex);
    const contentRef = useRef(null);
    const changeSection = (nextIndex) => {
        setSelectedIndex(nextIndex);
        if (contentRef.current) contentRef.current.scrollTop = 0;
    };

    useEffect(() => {
        if (modalVisible) setSelectedIndex(initialIndex);
    }, [modalVisible, initialIndex, selectedClientDetails?.codclien]);

    useEffect(() => {
        if (!modalVisible) return undefined;
        const previousFocus = document.activeElement;
        const dialog = dialogRef.current;
        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        closeRef.current?.focus();
        const handleKeyDown = (event) => {
            if (event.defaultPrevented) return;
            const otherDialog = document.activeElement?.closest('[role="dialog"], [role="alertdialog"]');
            if (otherDialog && otherDialog !== dialog) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                closeCallback.current();
            } else if (event.key === 'Tab') keepFocusInside(event, dialog);
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = originalOverflow;
            document.removeEventListener('keydown', handleKeyDown);
            const active = document.activeElement;
            if (active === document.body || !active?.isConnected || dialog?.contains(active)) {
                if (previousFocus?.isConnected && !previousFocus.disabled) previousFocus.focus?.();
                else document.getElementById('main-content')?.focus();
            }
        };
    }, [modalVisible]);

    if (!modalVisible) return null;

    const phone = String(selectedClientDetails?.tlfno || '').trim();
    const email = String(selectedClientDetails?.email || '')
        .split(/[,;\s]+/)
        .find((part) => part.includes('@')) || '';
    const address = [
        selectedClientDetails?.direccion,
        selectedClientDetails?.localidad,
        selectedClientDetails?.codprovi,
        selectedClientDetails?.codpais,
    ].filter(Boolean).join(', ');

    return (
        <div className="cjm-modal-backdrop clients-workspace__backdrop" role="presentation"
            onMouseDown={(event) => {
                if (event.currentTarget === event.target) closeModal();
            }}>
            <section className="cjm-modal clients-workspace" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}>
                <header className="clients-workspace__header">
                    <div className="clients-workspace__identity">
                        <div className="clients-workspace__avatar" aria-hidden="true">
                            {String(selectedClientDetails?.razclien || 'C').trim().charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                            <p className="clients-workspace__eyebrow"><TranslatedText>Ficha de cliente</TranslatedText></p>
                            <h2 id={titleId} className="clients-workspace__name">
                                {selectedClientDetails?.razclien || t('Detalle del cliente')}
                            </h2>
                            <p className="clients-workspace__meta">
                                <span><TranslatedText>Código</TranslatedText> {selectedClientDetails?.codclien || '—'}</span>
                                {selectedClientDetails?.localidad && <><span aria-hidden="true">·</span><span>{selectedClientDetails.localidad}</span></>}
                            </p>
                        </div>
                    </div>
                    <LocalizedElement><div className="clients-workspace__actions" aria-label="Acciones de contacto">
                        {phone && (
                            <a href={`tel:${phone}`} className="clients-workspace__action clients-workspace__action--primary" aria-label={t("Llamar")} title={t("Llamar")}>
                                <FiPhone aria-hidden="true"/><span><TranslatedText>Llamar</TranslatedText></span>
                            </a>
                        )}
                        {email && (
                            <a href={`mailto:${email}`} className="clients-workspace__action" aria-label={t("Correo")} title={t("Correo")}>
                                <FiMail aria-hidden="true"/><span><TranslatedText>Correo</TranslatedText></span>
                            </a>
                        )}
                        {address && (
                            <LocalizedElement><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                                target="_blank" rel="noopener noreferrer" className="clients-workspace__action" aria-label="Ver dirección en Google Maps" title="Ver dirección en Google Maps">
                                <FiMapPin aria-hidden="true"/><span><TranslatedText>Mapa</TranslatedText></span>
                            </a></LocalizedElement>
                        )}
                        <LocalizedElement><button type="button" ref={closeRef} onClick={closeModal} className="clients-workspace__close" aria-label="Cerrar la ficha de cliente" title="Cerrar ficha">
                            <FiX aria-hidden="true" size={22}/>
                        </button></LocalizedElement>
                    </div></LocalizedElement>
                </header>

                <Tab.Group as="div" className="clients-workspace__layout" selectedIndex={selectedIndex} onChange={changeSection}>
                    <LocalizedElement><nav className="clients-workspace__nav" aria-label="Secciones de la ficha">
                        <p className="clients-workspace__nav-heading"><TranslatedText>CONSULTAS</TranslatedText></p>
                        <Tab.List className="clients-workspace__tabs">
                            {SECTIONS.map(({ id, title, subtitle, icon: Icon }) => (
                                <Tab key={id} className={({ selected }) =>
                                    `clients-workspace__tab${selected ? ' clients-workspace__tab--active' : ''}`
                                }>
                                    <Icon className="clients-workspace__tab-icon" aria-hidden="true"/>
                                    <span className="clients-workspace__tab-copy">
                                        <span className="clients-workspace__tab-title">{t(title)}</span>
                                        <span className="clients-workspace__tab-caption">{t(subtitle)}</span>
                                    </span>
                                </Tab>
                            ))}
                        </Tab.List>
                        <div className="clients-workspace__aside-foot">
                            <strong>{selectedClientDetails?.codgesti || t('Sin código de gestión')}</strong>
                            <span>{selectedClientDetails?.codtarifa ? `${t('Tarifa')} ${selectedClientDetails.codtarifa}` : t('Tarifa no indicada')}</span>
                        </div>
                    </nav></LocalizedElement>

                    <div className="clients-workspace__main">
                        <div className="clients-workspace__section-bar">
                            <h3>{t(SECTIONS[selectedIndex]?.title)}</h3>
                            <span>{t(SECTIONS[selectedIndex]?.subtitle)}</span>
                        </div>
                        <Tab.Panels ref={contentRef} className="clients-workspace__panels" key={selectedClientDetails?.codclien || 'client'}>
                            <Tab.Panel className="clients-workspace__pane">
                                <InfoTab client={selectedClientDetails}/>
                            </Tab.Panel>
                            <Tab.Panel className="clients-workspace__pane">
                                <PendingOrdersTab client={selectedClientDetails}/>
                            </Tab.Panel>
                            <Tab.Panel className="clients-workspace__pane">
                                <PurchasedTab client={selectedClientDetails} updateClientBilling={updateClientBilling}/>
                            </Tab.Panel>
                            <Tab.Panel className="clients-workspace__pane">
                                <CatalogTab client={selectedClientDetails}/>
                            </Tab.Panel>
                        </Tab.Panels>
                    </div>
                </Tab.Group>
            </section>
        </div>
    );
}
