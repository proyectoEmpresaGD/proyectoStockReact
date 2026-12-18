import { useState, useRef, useEffect } from 'react';
import { getProductFilters, filterProductsByCollection } from '../services/productLotLabelsClient';
import { collectionNames, matchCollection, collectionLabels } from './productLabelCollections.mjs';

export function useCollectionLabels(token, enabled, pt) {
    const [names, setNames] = useState([]);
    const [query, setQuery] = useState('');
    const [products, setProducts] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const request = useRef(0);

    function change(value) {
        request.current++;
        setQuery(value);
        setError('');
        setProducts([]);
        setLoading(false);
    }

    useEffect(() => {
        let active = true;
        change('');
        setNames([]);
        const initial = request.current;
        if (enabled && token) {
            getProductFilters({token}).then(data => {
                if (active) setNames(collectionNames(data.collections || []));
            }).catch(() => {
                if (active && request.current === initial) setError(pt ? 'Sugestões indisponíveis. Escreva o nome completo.'
                    : 'Sugerencias no disponibles. Escribe el nombre completo.');
            });
        }
        return () => { active = false; request.current++; };
    }, [enabled, token, pt]);

    async function search() {
        if (!query.trim() || loading) return;
        const id = ++request.current;
        setProducts([]);
        setError('');
        setLoading(true);
        try {
            const options = names.length ? names : collectionNames((await getProductFilters({token})).collections || []);
            if (id !== request.current) return;
            setNames(options);
            const collection = matchCollection(options, query);
            if (!collection) {
                setError(pt ? 'Selecione uma coleção da lista.' : 'Selecciona una colección de la lista.');
                return;
            }
            setQuery(collection.trim());
            const rows = await filterProductsByCollection({collection, token});
            if (id !== request.current) return;
            const labels = collectionLabels(rows, collection);
            setProducts(labels);
            if (!labels.length) setError(pt ? 'Não há produtos para etiquetar nesta coleção. As amostras Quality e Cutting estão excluídas.'
                : 'No hay productos para etiquetar en esta colección. Se excluyen las muestras Quality y Cutting.');
        } catch (reason) {
            if (id !== request.current) return;
            if (reason instanceof TypeError && /fetch|network|load failed/i.test(reason.message)) {
                setError(pt ? 'Sem ligação ao servidor. Verifique a rede e volte a tentar.'
                    : 'No se pudo conectar con el servidor. Comprueba la conexión y vuelve a pulsar Cargar colección.');
                return;
            }
            if (id === request.current) setError(pt ? 'Erro ao carregar a coleção. Tente novamente.'
                : 'Error al cargar la colección. Vuelve a intentarlo.');
        } finally {
            if (id === request.current) setLoading(false);
        }
    }
    return { names, query, change, error, loading, products, search };
}
