// Polish texts – Settings → Search: the roles and skills to search for. Key = the English text in the code, value =
// its Polish version.
export const searchPl = {
	'What to search for': 'Czego szukać',
	'Roles to search for': 'Stanowiska do wyszukania',
	'Searched in English and Polish: {titles}': 'Wyszukiwane po angielsku i po polsku: {titles}',
	'Pick a category or a role – it is searched by its English and Polish job titles':
		'Wybierz kategorię lub stanowisko – będzie wyszukiwane po angielskich i polskich nazwach stanowisk',
	'Chosen roles': 'Wybrane stanowiska',
	'Skills to search for': 'Umiejętności do wyszukania',
	'e.g. React matches React.js and ReactJS too': 'np. React pasuje też do React.js i ReactJS',
	'Add a skill to search for': 'Dodaj umiejętność do wyszukania',
	'Chosen skills': 'Wybrane umiejętności',
	'Own phrases (one per line)': 'Własne frazy (jedna w wierszu)',
} as const satisfies Record<string, string>;
