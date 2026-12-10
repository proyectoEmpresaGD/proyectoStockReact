// Search only the already authorized navigation tree.
export function normalizeMenuText(value) {
    return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

export function searchMenuSections(sections, query, translate = (text) => text) {
    const terms = normalizeMenuText(query).split(' ').filter(Boolean);
    const matches = (...labels) => {
        const text = normalizeMenuText(labels.flatMap((label) => [label, translate(label)]).join(' '));
        return terms.every((term) => text.includes(term));
    };
    return sections.map((section) => ({
        ...section,
        links: section.links.flatMap((link) => {
            if (!link.subheader) return matches(section.label, link.label) ? [link] : [];
            const sublinks = (link.sublinks || []).filter((child) => matches(section.label, link.label, child.label));
            return sublinks.length ? [{ ...link, sublinks }] : [];
        }),
    })).filter((section) => section.links.length > 0);
}
