// Pure calendar and comparison rules extracted without changing calculation semantics.

const COMPARE_MODES = {
    BUSINESS_DAY: 'business_day',
    CALENDAR_DATE: 'calendar_date',
};

const COMPARE_MODE_OPTIONS = [
    {
        key: COMPARE_MODES.BUSINESS_DAY,
        label: 'Día laborable equivalente',
        shortLabel: 'Laborable equivalente',
        description: 'Compara el 1er laborable con el 1er laborable, el 2º con el 2º, etc. Recomendado para ventas.',
    },
    {
        key: COMPARE_MODES.CALENDAR_DATE,
        label: 'Fecha exacta',
        shortLabel: 'Fecha exacta',
        description: 'Compara la misma fecha de calendario. Útil para comprobación contable/fiscal.',
    },
];

function getCompareModeConfig(mode) {
    return COMPARE_MODE_OPTIONS.find((item) => item.key === mode) || COMPARE_MODE_OPTIONS[0];
}


function isValidISODateString(s) {
    if (typeof s !== 'string') return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [yStr, mStr, dStr] = s.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
    if (m < 1 || m > 12) return false;
    if (d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function safeISO(iso, fallbackISO) {
    return isValidISODateString(iso) ? iso : fallbackISO;
}

// Parse ISO "YYYY-MM-DD" as UTC Date (safe). Returns null if invalid.
function safeDateFromISO(iso) {
    if (!isValidISODateString(iso)) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
}


function compareISO(aISO, bISO) {
    const a = safeDateFromISO(aISO);
    const b = safeDateFromISO(bISO);
    if (!a || !b) return null;
    if (a.getTime() === b.getTime()) return 0;
    return a.getTime() < b.getTime() ? -1 : 1;
}


// =========================
// ✅ No laborables (Montilla, Córdoba)
// - Fines de semana: sábado/domingo (también no laborables en tu empresa)
// - Festivos: Andalucía + nacionales (incluye traslados para 2025/2026) + locales Montilla (2025/2026)
// - Semana Santa (Jueves y Viernes Santo) calculado por año
// =========================

// Algoritmo de Pascua (Gregorian) -> Easter Sunday (UTC)
function easterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=Marzo, 4=Abril
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(year, month - 1, day));
}

function addDaysUTC(dateUTC, deltaDays) {
    const d = new Date(dateUTC);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d;
}

function isoUTC(year, month1to12, day) {
    return new Date(Date.UTC(year, month1to12 - 1, day)).toISOString().slice(0, 10);
}

function holidayEntry(year, month1to12, day, name, type = 'Nacional') {
    return {
        date: isoUTC(year, month1to12, day),
        name,
        type,
    };
}

// Calendario laboral aplicado al módulo de facturación.
// Ámbito: Montilla (Córdoba), Andalucía.
// Las fechas locales 2025/2026 están cargadas de forma explícita para evitar que las gráficas
// dependan de heurísticas cuando se compara contra 2025.
function fixedHolidayEntriesForYear(year) {
    if (year === 2025) {
        return [
            holidayEntry(2025, 1, 1, 'Año Nuevo', 'Nacional'),
            holidayEntry(2025, 1, 6, 'Epifanía del Señor', 'Nacional'),
            holidayEntry(2025, 2, 28, 'Día de Andalucía', 'Autonómico'),
            holidayEntry(2025, 5, 1, 'Fiesta del Trabajo', 'Nacional'),
            holidayEntry(2025, 8, 15, 'Asunción de la Virgen', 'Nacional'),
            holidayEntry(2025, 10, 13, 'Traslado Fiesta Nacional de España', 'Nacional'),
            holidayEntry(2025, 11, 1, 'Todos los Santos', 'Nacional'),
            holidayEntry(2025, 12, 6, 'Día de la Constitución Española', 'Nacional'),
            holidayEntry(2025, 12, 8, 'Inmaculada Concepción', 'Nacional'),
            holidayEntry(2025, 12, 25, 'Natividad del Señor', 'Nacional'),
        ];
    }

    if (year === 2026) {
        return [
            holidayEntry(2026, 1, 1, 'Año Nuevo', 'Nacional'),
            holidayEntry(2026, 1, 6, 'Epifanía del Señor', 'Nacional'),
            holidayEntry(2026, 2, 28, 'Día de Andalucía', 'Autonómico'),
            holidayEntry(2026, 5, 1, 'Fiesta del Trabajo', 'Nacional'),
            holidayEntry(2026, 8, 15, 'Asunción de la Virgen', 'Nacional'),
            holidayEntry(2026, 10, 12, 'Fiesta Nacional de España', 'Nacional'),
            holidayEntry(2026, 11, 2, 'Traslado Todos los Santos', 'Nacional'),
            holidayEntry(2026, 12, 7, 'Traslado Constitución Española', 'Nacional'),
            holidayEntry(2026, 12, 8, 'Inmaculada Concepción', 'Nacional'),
            holidayEntry(2026, 12, 25, 'Natividad del Señor', 'Nacional'),
        ];
    }

    // Fallback: festivos fijos sin traslados. Para años nuevos conviene cargarlos oficialmente.
    return [
        holidayEntry(year, 1, 1, 'Año Nuevo', 'Nacional'),
        holidayEntry(year, 1, 6, 'Epifanía del Señor', 'Nacional'),
        holidayEntry(year, 2, 28, 'Día de Andalucía', 'Autonómico'),
        holidayEntry(year, 5, 1, 'Fiesta del Trabajo', 'Nacional'),
        holidayEntry(year, 8, 15, 'Asunción de la Virgen', 'Nacional'),
        holidayEntry(year, 10, 12, 'Fiesta Nacional de España', 'Nacional'),
        holidayEntry(year, 11, 1, 'Todos los Santos', 'Nacional'),
        holidayEntry(year, 12, 6, 'Día de la Constitución Española', 'Nacional'),
        holidayEntry(year, 12, 8, 'Inmaculada Concepción', 'Nacional'),
        holidayEntry(year, 12, 25, 'Natividad del Señor', 'Nacional'),
    ];
}

function holyWeekHolidayEntriesForYear(year) {
    const easter = easterSunday(year);
    const maundyThu = addDaysUTC(easter, -3); // Jueves Santo
    const goodFri = addDaysUTC(easter, -2); // Viernes Santo
    return [
        { date: maundyThu.toISOString().slice(0, 10), name: 'Jueves Santo', type: 'Autonómico' },
        { date: goodFri.toISOString().slice(0, 10), name: 'Viernes Santo', type: 'Nacional' },
    ];
}

function montillaLocalHolidayEntriesForYear(year) {
    if (year === 2025) {
        return [
            holidayEntry(2025, 7, 14, 'San Francisco Solano', 'Local Montilla'),
            holidayEntry(2025, 9, 8, 'Fiesta de la Vendimia', 'Local Montilla'),
        ];
    }

    if (year === 2026) {
        return [
            holidayEntry(2026, 7, 14, 'San Francisco Solano', 'Local Montilla'),
            holidayEntry(2026, 9, 7, 'Fiesta de la Vendimia', 'Local Montilla'),
        ];
    }

    return [];
}

function laborCalendarEntriesForYear(year) {
    const byDate = new Map();
    [...fixedHolidayEntriesForYear(year), ...holyWeekHolidayEntriesForYear(year), ...montillaLocalHolidayEntriesForYear(year)]
        .forEach((entry) => {
            if (!entry?.date) return;
            const existing = byDate.get(entry.date);
            if (existing) {
                byDate.set(entry.date, {
                    ...existing,
                    name: `${existing.name} / ${entry.name}`,
                    type: existing.type === entry.type ? existing.type : `${existing.type} + ${entry.type}`,
                });
            } else {
                byDate.set(entry.date, entry);
            }
        });

    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function laborCalendarEntriesForYears(years) {
    return (years || [])
        .flatMap((year) => laborCalendarEntriesForYear(Number(year)))
        .sort((a, b) => a.date.localeCompare(b.date));
}

function buildNonWorkingSetForYears(years) {
    return new Set(laborCalendarEntriesForYears(years).map((entry) => entry.date));
}

function isWeekendUTC(dUTC) {
    const day = dUTC.getUTCDay();
    return day === 0 || day === 6;
}

// ✅ buildDateList hardened: UTC-based, safe for invalid dates, safe for inverted ranges
function buildDateList(fromISO, toISO, { excludeNonWorking = false, nonWorkingSet = null } = {}) {
    const fromD = safeDateFromISO(fromISO);
    const toD = safeDateFromISO(toISO);
    if (!fromD || !toD) return [];
    if (fromD.getTime() > toD.getTime()) return [];

    const out = [];
    const d = new Date(fromD);
    const to = new Date(toD);

    while (d.getTime() <= to.getTime()) {
        const iso = d.toISOString().slice(0, 10);
        const weekend = isWeekendUTC(d);
        const holiday = nonWorkingSet ? nonWorkingSet.has(iso) : false;

        if (!excludeNonWorking || (!weekend && !holiday)) {
            out.push(new Date(d));
        }

        d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
}

function daysBetweenInclusive(fromISO, toISO) {
    const from = safeDateFromISO(fromISO);
    const to = safeDateFromISO(toISO);
    if (!from || !to) return 0;
    const diff = Math.floor((to.getTime() - from.getTime()) / 86400000);
    return diff >= 0 ? diff + 1 : 0;
}

function isoFromUTCDate(dateUTC) {
    return dateUTC instanceof Date && !Number.isNaN(dateUTC.getTime()) ? dateUTC.toISOString().slice(0, 10) : '';
}

function buildComparisonDateLists(fromISO, toISO, compareYear, compareMode, nonWorkingSet) {
    const mode = getCompareModeConfig(compareMode).key;
    const shiftedRange = shiftRangeToYear(fromISO, toISO, Number(compareYear));

    if (mode === COMPARE_MODES.CALENDAR_DATE) {
        return {
            mode,
            currentDates: buildDateList(fromISO, toISO, { excludeNonWorking: false }),
            compareDates: buildDateList(shiftedRange.from, shiftedRange.to, { excludeNonWorking: false }),
            shiftedRange,
        };
    }

    // Modo recomendado para ventas:
    // compara posiciones laborables equivalentes usando el calendario laboral Montilla/Córdoba.
    return {
        mode: COMPARE_MODES.BUSINESS_DAY,
        currentDates: buildDateList(fromISO, toISO, { excludeNonWorking: true, nonWorkingSet }),
        compareDates: buildDateList(shiftedRange.from, shiftedRange.to, { excludeNonWorking: true, nonWorkingSet }),
        shiftedRange,
    };
}


function getLaborCalendarStatsForRange(fromISO, toISO, calendarEntries = []) {
    const dateList = buildDateList(fromISO, toISO, { excludeNonWorking: false });
    const holidayMap = new Map((calendarEntries || []).map((entry) => [entry.date, entry]));
    const holidaysInRange = [];

    let weekendDays = 0;
    let holidayDays = 0;
    let holidayOnWeekend = 0;
    let workingDays = 0;

    for (const d of dateList) {
        const iso = d.toISOString().slice(0, 10);
        const isWeekend = isWeekendUTC(d);
        const holiday = holidayMap.get(iso);

        if (isWeekend) weekendDays += 1;
        if (holiday) {
            holidayDays += 1;
            if (isWeekend) holidayOnWeekend += 1;
            holidaysInRange.push(holiday);
        }

        if (!isWeekend && !holiday) workingDays += 1;
    }

    return {
        calendarDays: dateList.length,
        workingDays,
        weekendDays,
        holidayDays,
        holidayOnWeekend,
        nonWorkingDays: dateList.length - workingDays,
        holidaysInRange,
    };
}


function daysInUTCMonth(year, monthOneBased) {
    return new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate();
}

function shiftISOToYearSafe(iso, year) {
    const d = safeDateFromISO(iso);
    const targetYear = Number(year);
    if (!d || !Number.isFinite(targetYear)) return null;

    const month = d.getUTCMonth() + 1;
    const day = Math.min(d.getUTCDate(), daysInUTCMonth(targetYear, month));

    return new Date(Date.UTC(targetYear, month - 1, day)).toISOString().slice(0, 10);
}

function shiftRangeToYear(fromISO, toISO, year) {
    const targetYear = Number(year);
    if (!Number.isFinite(targetYear)) {
        return { from: `${year}-01-01`, to: `${year}-12-31` };
    }

    // Mantener el salto de año del período original (dic-ene, por ejemplo).
    // Comparar 2026-12/2027-01 con 2025-12/2026-01, no invertir las fechas.
    const originalFromYear = Number(String(fromISO).slice(0, 4));
    const originalToYear = Number(String(toISO).slice(0, 4));
    const targetEndYear = targetYear + (originalToYear - originalFromYear);
    return {
        from: shiftISOToYearSafe(fromISO, targetYear) || `${targetYear}-01-01`,
        to: shiftISOToYearSafe(toISO, targetEndYear) || `${targetEndYear}-12-31`,
    };
}


export {
    COMPARE_MODES,
    COMPARE_MODE_OPTIONS,
    getCompareModeConfig,
    isValidISODateString,
    safeISO,
    safeDateFromISO,
    compareISO,
    laborCalendarEntriesForYear,
    laborCalendarEntriesForYears,
    buildNonWorkingSetForYears,
    buildDateList,
    daysBetweenInclusive,
    isoFromUTCDate,
    buildComparisonDateLists,
    getLaborCalendarStatsForRange,
    shiftRangeToYear
};
