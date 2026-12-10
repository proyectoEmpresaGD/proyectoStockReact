import { isReservaActiva, getClienteLabel, normalizeNumber } from './reservasDomain.js';

export function filterReservas(reservas, searchTerm, showOnlyActive) {
    const term = searchTerm.trim().toLowerCase();

    return reservas.filter((reserva) => {
        const activa = isReservaActiva(reserva);

        if (showOnlyActive && !activa) return false;
        if (!term) return true;

        const productosText = Array.isArray(reserva.productos)
            ? reserva.productos
                .map((producto) =>
                    [
                        producto.codprodu,
                        producto.desprodu,
                        producto.lotereservado,
                        producto.stockreservado,
                    ].join(' ')
                )
                .join(' ')
            : '';

        return [
            reserva.idreserva,
            reserva.usuario,
            reserva.codcliente,
            reserva.razclien,
            reserva.descripcion,
            reserva.seriepedventa,
            reserva.npedventa,
            productosText,
        ]
            .join(' ')
            .toLowerCase()
            .includes(term);
    });
}

export function buildReservasRapidas(reservas, searchTerm, showOnlyActive) {
    const term = searchTerm.trim().toLowerCase();

    return reservas
        .flatMap((reserva) => {
            const productos = Array.isArray(reserva.productos) ? reserva.productos : [];
            const activa = isReservaActiva(reserva);

            return productos.map((producto, index) => ({
                id: `${reserva.idreserva}-${producto.codprodu}-${producto.lotereservado}-${index}`,
                idreserva: reserva.idreserva,
                usuario: reserva.usuario || '—',
                codcliente: reserva.codcliente || '—',
                razclien: reserva.razclien || '',
                clienteLabel: getClienteLabel(reserva),
                descripcionReserva: reserva.descripcion || '',
                fechareserva: reserva.fechareserva,
                fechavencimientoreserva: reserva.fechavencimientoreserva,
                seriepedventa: reserva.seriepedventa || '',
                npedventa: reserva.npedventa || '',
                activa,
                codprodu: producto.codprodu || '—',
                desprodu: producto.desprodu || '—',
                lotereservado: producto.lotereservado || '—',
                stockreservado: normalizeNumber(producto.stockreservado),
            }));
        })
        .filter((item) => {
            if (showOnlyActive && !item.activa) return false;
            if (!term) return true;

            const searchableText = [
                item.idreserva,
                item.usuario,
                item.codcliente,
                item.razclien,
                item.descripcionReserva,
                item.codprodu,
                item.desprodu,
                item.lotereservado,
                item.seriepedventa,
                item.npedventa,
            ]
                .join(' ')
                .toLowerCase();

            return searchableText.includes(term);
        });
}

export function buildTejidosReservados(reservas, searchTerm, showOnlyActive) {
    const term = searchTerm.trim().toLowerCase();

    return reservas
        .flatMap((reserva) => {
            const productos = Array.isArray(reserva.productos) ? reserva.productos : [];
            const activa = isReservaActiva(reserva);

            return productos.map((producto, index) => ({
                id: `${reserva.idreserva}-${producto.codprodu}-${producto.lotereservado}-${index}`,
                idreserva: reserva.idreserva,
                activa,
                fechareserva: reserva.fechareserva,
                fechavencimientoreserva: reserva.fechavencimientoreserva,
                codprodu: producto.codprodu || '—',
                desprodu: producto.desprodu || '—',
                lotereservado: producto.lotereservado || '—',
                stockreservado: normalizeNumber(producto.stockreservado),
            }));
        })
        .filter((item) => {
            if (showOnlyActive && !item.activa) return false;
            if (!term) return true;

            return [
                item.idreserva,
                item.codprodu,
                item.desprodu,
                item.lotereservado,
                item.stockreservado,
            ]
                .join(' ')
                .toLowerCase()
                .includes(term);
        })
        .sort((a, b) => {
            const productoCompare = String(a.codprodu).localeCompare(String(b.codprodu), 'es', {
                sensitivity: 'base',
                numeric: true,
            });

            if (productoCompare !== 0) return productoCompare;

            return String(a.lotereservado).localeCompare(String(b.lotereservado), 'es', {
                sensitivity: 'base',
                numeric: true,
            });
        });
}

export function summarizeReservas(reservas) {
    const activas = reservas.filter(isReservaActiva);

    const metrosActivos = activas.reduce((total, reserva) => {
        const productos = Array.isArray(reserva.productos) ? reserva.productos : [];

        return (
            total +
            productos.reduce(
                (subtotal, producto) => subtotal + normalizeNumber(producto.stockreservado),
                0
            )
        );
    }, 0);

    return {
        total: reservas.length,
        activas: activas.length,
        vencidas: reservas.length - activas.length,
        metrosActivos,
    };
}
