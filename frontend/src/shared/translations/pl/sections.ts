// Polish texts – my sections of offers. Key = the English text in the code, value = its Polish version ("|" separates plural forms:
// one|few|many, e.g. "{count} oferta|{count} oferty|{count} ofert").
export const sectionsPl = {
	'My sections': 'Moje sekcje',
	'New section': 'Nowa sekcja',
	'Rename the section': 'Zmień nazwę sekcji',
	'The offers of the section stay in it.': 'Oferty sekcji zostają w niej.',
	'An empty list of offers – add offers to it by selecting them in the list.':
		'Pusta lista ofert – dodasz do niej oferty, zaznaczając je na liście.',
	'Delete the section "{name}"?': 'Usunąć sekcję „{name}”?',
	'Only the list goes – its offers keep their status, star and note.':
		'Znika tylko lista – jej oferty zachowują status, gwiazdkę i notatkę.',
	'Section "{name}" deleted': 'Usunięto sekcję „{name}”',
	'Rename the section "{name}"': 'Zmień nazwę sekcji „{name}”',
	'Delete the section "{name}"': 'Usuń sekcję „{name}”',
	'Section name': 'Nazwa sekcji',
	'e.g. To ask about, Remote shortlist…': 'np. Do dopytania, Zdalne – krótka lista…',
	'In your section': 'W Twojej sekcji',
	'Add to section': 'Dodaj do sekcji',
	'Add to section…': 'Dodaj do sekcji…',
	'+ New section…': '+ Nowa sekcja…',
	'Remove from section': 'Usuń z sekcji',
	'Take the selected offers out of "{name}" (nothing else changes)':
		'Wyjmij zaznaczone oferty z „{name}” (nic innego się nie zmienia)',
	'Added {count} offer to the section|Added {count} offers to the section':
		'Dodano {count} ofertę do sekcji|Dodano {count} oferty do sekcji|Dodano {count} ofert do sekcji',
	'Took {count} offer out of the section|Took {count} offers out of the section':
		'Wyjęto {count} ofertę z sekcji|Wyjęto {count} oferty z sekcji|Wyjęto {count} ofert z sekcji',
	'Added {count} offer to "{name}"|Added {count} offers to "{name}"':
		'Dodano {count} ofertę do „{name}”|Dodano {count} oferty do „{name}”|Dodano {count} ofert do „{name}”',
	'Name your own list of offers – the {count} selected offer goes into it. Its status, star and note stay as they are.|Name your own list of offers – the {count} selected offers go into it. Their status, star and note stay as they are.':
		'Nazwij własną listę ofert – trafi do niej {count} zaznaczona oferta. Jej status, gwiazdka i notatka zostają bez zmian.|Nazwij własną listę ofert – trafią do niej {count} zaznaczone oferty. Ich status, gwiazdki i notatki zostają bez zmian.|Nazwij własną listę ofert – trafi do niej {count} zaznaczonych ofert. Ich status, gwiazdki i notatki zostają bez zmian.',
} as const satisfies Record<string, string>;
