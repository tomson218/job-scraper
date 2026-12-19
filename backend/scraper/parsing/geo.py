"""Voivodeships: recognised from location text (city, county, voivodeship name – PL/EN).

    voivodeships("Kraków, Kielce")            -> ["malopolskie", "swietokrzyskie"]
    voivodeships("powiat jędrzejowski")       -> ["swietokrzyskie"]
    voivodeships("Warsaw, Mazowieckie, Poland") -> ["mazowieckie"]

The city dictionary holds ~600 of the largest cities and county seats. If one is missing,
add it in config.json:  "extra_cities": {"Nagłowice": "swietokrzyskie"}
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

VOIVODESHIPS = {
    "dolnoslaskie": "dolnośląskie",
    "kujawsko-pomorskie": "kujawsko-pomorskie",
    "lubelskie": "lubelskie",
    "lubuskie": "lubuskie",
    "lodzkie": "łódzkie",
    "malopolskie": "małopolskie",
    "mazowieckie": "mazowieckie",
    "opolskie": "opolskie",
    "podkarpackie": "podkarpackie",
    "podlaskie": "podlaskie",
    "pomorskie": "pomorskie",
    "slaskie": "śląskie",
    "swietokrzyskie": "świętokrzyskie",
    "warminsko-mazurskie": "warmińsko-mazurskie",
    "wielkopolskie": "wielkopolskie",
    "zachodniopomorskie": "zachodniopomorskie",
}

_CITIES = {
    "dolnoslaskie": """Wrocław, Wałbrzych, Legnica, Jelenia Góra, Lubin, Głogów, Świdnica, Bolesławiec, Oleśnica,
        Dzierżoniów, Oława, Zgorzelec, Bielawa, Kłodzko, Polkowice, Jawor, Środa Śląska, Trzebnica, Milicz, Wołów,
        Złotoryja, Lwówek Śląski, Kamienna Góra, Ząbkowice Śląskie, Strzelin, Lubań, Nowa Ruda, Świebodzice,
        Chojnów, Kąty Wrocławskie, Siechnice, Brzeg Dolny, Kowary, Karpacz, Szklarska Poręba, Bogatynia,
        Jelcz-Laskowice, Polanica-Zdrój, Kudowa-Zdrój, Bystrzyca Kłodzka, Góra Śląska, Długołęka, Kobierzyce,
        Żórawina, Czernica, Bielany Wrocławskie""",
    "kujawsko-pomorskie": """Bydgoszcz, Toruń, Włocławek, Grudziądz, Inowrocław, Brodnica, Świecie, Chełmno,
        Nakło nad Notecią, Rypin, Golub-Dobrzyń, Lipno, Aleksandrów Kujawski, Radziejów, Mogilno, Żnin, Tuchola,
        Sępólno Krajeńskie, Wąbrzeźno, Solec Kujawski, Chełmża, Ciechocinek, Kruszwica, Barcin, Białe Błota""",
    "lubelskie": """Lublin, Chełm, Zamość, Biała Podlaska, Puławy, Świdnik, Kraśnik, Łuków, Biłgoraj, Lubartów,
        Łęczna, Tomaszów Lubelski, Hrubieszów, Krasnystaw, Radzyń Podlaski, Międzyrzec Podlaski, Dęblin, Ryki,
        Opole Lubelskie, Janów Lubelski, Włodawa, Parczew, Bełżyce, Poniatowa""",
    "lubuskie": """Zielona Góra, Gorzów Wielkopolski, Nowa Sól, Żary, Żagań, Świebodzin, Międzyrzecz,
        Kostrzyn nad Odrą, Gubin, Słubice, Sulechów, Lubsko, Strzelce Krajeńskie, Krosno Odrzańskie, Wschowa,
        Sulęcin, Drezdenko""",
    "lodzkie": """Łódź, Piotrków Trybunalski, Pabianice, Tomaszów Mazowiecki, Bełchatów, Zgierz, Skierniewice,
        Radomsko, Kutno, Zduńska Wola, Sieradz, Łowicz, Wieluń, Łask, Ozorków, Konstantynów Łódzki,
        Aleksandrów Łódzki, Rawa Mazowiecka, Opoczno, Brzeziny, Wieruszów, Pajęczno, Łęczyca, Poddębice, Głowno,
        Koluszki, Zelów, Stryków, Rzgów""",
    "malopolskie": """Kraków, Tarnów, Nowy Sącz, Oświęcim, Chrzanów, Olkusz, Nowy Targ, Bochnia, Gorlice,
        Zakopane, Skawina, Wieliczka, Andrychów, Trzebinia, Wadowice, Kęty, Myślenice, Libiąż, Brzesko,
        Niepołomice, Limanowa, Dąbrowa Tarnowska, Miechów, Proszowice, Sucha Beskidzka, Krzeszowice, Bukowno,
        Rabka-Zdrój, Mszana Dolna, Zabierzów, Słomniki, Wolbrom, Zielonki, Michałowice, Liszki, Mogilany""",
    "mazowieckie": """Warszawa, Warsaw, Radom, Płock, Siedlce, Pruszków, Legionowo, Ostrołęka, Piaseczno, Otwock,
        Ciechanów, Żyrardów, Sochaczew, Mińsk Mazowiecki, Wołomin, Grodzisk Mazowiecki, Marki, Ząbki, Mława,
        Kobyłka, Nowy Dwór Mazowiecki, Wyszków, Józefów, Ostrów Mazowiecka, Płońsk, Sokołów Podlaski, Garwolin,
        Kozienice, Sulejówek, Łomianki, Gostynin, Zielonka, Pułtusk, Sierpc, Grójec, Konstancin-Jeziorna, Błonie,
        Ożarów Mazowiecki, Raszyn, Nadarzyn, Janki, Lesznowola, Piastów, Milanówek, Białobrzegi, Przysucha,
        Szydłowiec, Lipsko, Zwoleń, Żuromin, Łosice, Węgrów, Maków Mazowiecki, Przasnysz, Warka, Tłuszcz,
        Radzymin, Michałowice Mazowieckie, Stare Babice, Jabłonna, Wieliszew""",
    "opolskie": """Opole, Kędzierzyn-Koźle, Nysa, Brzeg, Kluczbork, Prudnik, Strzelce Opolskie, Krapkowice,
        Namysłów, Głuchołazy, Głubczyce, Olesno, Zdzieszowice""",
    "podkarpackie": """Rzeszów, Przemyśl, Stalowa Wola, Mielec, Tarnobrzeg, Krosno, Dębica, Jarosław, Sanok, Jasło,
        Łańcut, Przeworsk, Ropczyce, Nisko, Leżajsk, Lubaczów, Ustrzyki Dolne, Brzozów, Strzyżów, Kolbuszowa,
        Lesko, Rudnik nad Sanem, Boguchwała, Nowa Dęba, Sędziszów Małopolski, Jasionka, Głogów Małopolski""",
    "podlaskie": """Białystok, Suwałki, Łomża, Augustów, Bielsk Podlaski, Zambrów, Grajewo, Hajnówka, Sokółka,
        Siemiatycze, Kolno, Wysokie Mazowieckie, Mońki, Sejny, Wasilków, Choroszcz""",
    "pomorskie": """Gdańsk, Gdynia, Słupsk, Tczew, Wejherowo, Rumia, Starogard Gdański, Chojnice, Sopot, Malbork,
        Kwidzyn, Lębork, Pruszcz Gdański, Reda, Kościerzyna, Bytów, Człuchów, Kartuzy, Puck, Władysławowo, Ustka,
        Żukowo, Nowy Dwór Gdański, Sztum, Trójmiasto, Tricity""",
    "slaskie": """Katowice, Częstochowa, Sosnowiec, Gliwice, Zabrze, Bielsko-Biała, Bytom, Ruda Śląska, Rybnik,
        Tychy, Dąbrowa Górnicza, Chorzów, Jaworzno, Jastrzębie-Zdrój, Mysłowice, Siemianowice Śląskie, Żory,
        Piekary Śląskie, Tarnowskie Góry, Będzin, Świętochłowice, Zawiercie, Racibórz, Cieszyn, Mikołów,
        Czechowice-Dziedzice, Knurów, Wodzisław Śląski, Czeladź, Myszków, Żywiec, Lubliniec, Łaziska Górne,
        Orzesze, Pszczyna, Rydułtowy, Bieruń, Lędziny, Kłobuck, Radlin, Pszów, Ustroń, Wisła, Skoczów, Sławków,
        Wojkowice, Radzionków, Pyskowice, Siewierz, Ogrodzieniec, Łazy, Blachownia, Gierałtowice""",
    "swietokrzyskie": """Kielce, Ostrowiec Świętokrzyski, Starachowice, Skarżysko-Kamienna, Sandomierz, Końskie,
        Busko-Zdrój, Jędrzejów, Staszów, Pińczów, Włoszczowa, Opatów, Kazimierza Wielka, Chęciny, Sędziszów,
        Małogoszcz, Bodzentyn, Suchedniów, Wąchock, Połaniec, Chmielnik, Daleszyce, Morawica, Piekoszów, Masłów,
        Sitkówka-Nowiny, Kunów, Stąporków, Ożarów, Skalbmierz, Działoszyce, Sobków, Nagłowice, Oksa, Imielno,
        Ćmielów, Zawichost, Koprzywnica, Bałtów, Strawczyn, Zagnańsk, Miedziana Góra""",
    "warminsko-mazurskie": """Olsztyn, Elbląg, Ełk, Ostróda, Iława, Giżycko, Kętrzyn, Szczytno, Bartoszyce,
        Mrągowo, Działdowo, Pisz, Braniewo, Lidzbark Warmiński, Olecko, Nidzica, Węgorzewo, Gołdap,
        Nowe Miasto Lubawskie, Lubawa, Morąg, Orneta, Dobre Miasto, Biskupiec""",
    "wielkopolskie": """Poznań, Kalisz, Konin, Piła, Ostrów Wielkopolski, Gniezno, Leszno, Swarzędz, Luboń,
        Września, Krotoszyn, Śrem, Turek, Środa Wielkopolska, Jarocin, Gostyń, Chodzież, Oborniki, Wągrowiec,
        Złotów, Szamotuły, Kościan, Nowy Tomyśl, Grodzisk Wielkopolski, Rawicz, Międzychód, Czarnków, Trzcianka,
        Słupca, Kępno, Ostrzeszów, Pleszew, Wolsztyn, Mosina, Puszczykowo, Kórnik, Tarnowo Podgórne, Suchy Las,
        Komorniki, Rokietnica, Dopiewo, Buk, Murowana Goślina, Pobiedziska, Kostrzyn, Czerwonak, Przeźmierowo""",
    "zachodniopomorskie": """Szczecin, Koszalin, Stargard, Kołobrzeg, Świnoujście, Szczecinek, Police, Wałcz,
        Białogard, Goleniów, Gryfino, Nowogard, Gryfice, Choszczno, Pyrzyce, Myślibórz, Łobez,
        Drawsko Pomorskie, Świdwin, Sławno, Kamień Pomorski, Darłowo, Barlinek, Złocieniec, Międzyzdroje, Dębno""",
}

# voivodeship / region names (normalised, no Polish characters). Longer ones are checked first.
_REGION_NAMES = {
    "dolnoslaskie": ["dolnoslaskie", "dolnoslaski", "dolny slask", "lower silesian", "lower silesia"],
    "kujawsko-pomorskie": ["kujawsko pomorskie", "kujawsko pomorski", "kuyavian pomeranian", "kuyavia"],
    "lubelskie": ["lubelskie", "lubelski", "lubelszczyzna", "lublin voivodeship", "lublin province"],
    "lubuskie": ["lubuskie", "lubuski", "lubusz"],
    "lodzkie": ["lodzkie", "lodz voivodeship", "lodz province"],
    "malopolskie": ["malopolskie", "malopolska", "lesser poland", "malopolski"],
    "mazowieckie": ["mazowieckie", "mazowsze", "masovian", "masovia", "mazovia"],
    "opolskie": ["opolskie", "opole voivodeship", "opolszczyzna"],
    "podkarpackie": ["podkarpackie", "podkarpacie", "subcarpathian", "subcarpathia"],
    "podlaskie": ["podlaskie", "podlasie", "podlachian"],
    "pomorskie": ["pomorskie", "pomeranian", "pomorze"],
    "slaskie": ["slaskie", "gorny slask", "slask", "silesian", "silesia"],
    "swietokrzyskie": ["swietokrzyskie", "swietokrzyski", "holy cross"],
    "warminsko-mazurskie": ["warminsko mazurskie", "warmian masurian", "warmia", "mazury"],
    "wielkopolskie": ["wielkopolskie", "wielkopolska", "greater poland"],
    "zachodniopomorskie": ["zachodniopomorskie", "west pomeranian", "pomorze zachodnie"],
}

# counties whose names cannot easily be derived from the city name
_POWIAT_OVERRIDES = {
    "buski": "swietokrzyskie", "konecki": "swietokrzyskie", "lodzki": "lodzkie", "zgierski": "lodzkie",
    "tatrzanski": "malopolskie", "zachodni": "", "wschodni": "", "grodzki": "",
    "bierunsko": "slaskie", "bielski": "", "nowotarski": "malopolskie", "sadecki": "malopolskie",
    "kamiennogorski": "dolnoslaskie", "jeleniogorski": "dolnoslaskie", "zielonogorski": "lubuskie",
    "gorzowski": "lubuskie", "sredzki": "", "tomaszowski": "", "ostrowski": "", "nowodworski": "",
    "krosnienski": "", "opolski": "", "brzeski": "", "grodziski": "", "minski": "mazowieckie",
    "skarzyski": "swietokrzyskie", "kazimierski": "swietokrzyskie", "wloszczowski": "swietokrzyskie",
    "radomski": "mazowieckie", "radomszczanski": "lodzkie", "lubelski": "lubelskie", "bialostocki": "podlaskie",
    "tarnowski": "malopolskie", "tarnogorski": "slaskie", "wielicki": "malopolskie", "chrzanowski": "malopolskie",
}


@lru_cache(maxsize=1 << 16)  # the same titles and patterns are compared over and over
def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", (s or "").lower().replace("ł", "l"))
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


@lru_cache(maxsize=1)
def _city_index() -> tuple[dict, list]:
    idx: dict[str, str] = {}
    for voi, txt in _CITIES.items():
        for c in txt.split(","):
            c = c.strip()
            if c:
                idx[norm(c)] = voi
    # English / German variants
    idx.update({"cracow": "malopolskie", "krakau": "malopolskie", "breslau": "dolnoslaskie",
                "danzig": "pomorskie", "posen": "wielkopolskie", "kattowitz": "slaskie"})
    names = sorted(idx, key=len, reverse=True)
    return idx, names


def _extra(cfg_extra: dict | None) -> dict:
    return {norm(k): v for k, v in (cfg_extra or {}).items() if v in VOIVODESHIPS}


def _index(extra_cities: dict | None) -> tuple[dict, list[str]]:
    """(place -> voivodeship, places longest first), with the user's extra cities."""
    idx, names = _city_index()
    extra = _extra(extra_cities)
    if not extra:
        return idx, names
    idx = {**idx, **extra}
    return idx, sorted(idx, key=len, reverse=True)


def _cut_names(t: str, pairs, found: list[tuple[int, str]]) -> str:
    """Records every (position, voivodeship) of the names (longest first) and blanks the match out, so
    "Tomaszów Mazowiecki" does not also yield mazowieckie."""
    for name, voi in pairs:
        needle = f" {name} "
        while needle in t:
            pos = t.index(needle)
            found.append((pos, voi))
            t = t[:pos] + " " + "_" * len(name) + " " + t[pos + len(needle):]
    return t


def _cut_counties(t: str, idx: dict, found: list[tuple[int, str]]) -> str:
    """Counties: "powiat jędrzejowski", "pow. kielecki"."""
    for m in re.finditer(r"\bpow(?:iat)?\s+([a-z]+)", t):
        voi = _powiat(m.group(1), idx)
        if voi:
            found.append((m.start(), voi))
        t = t[:m.start()] + "_" * (m.end() - m.start()) + t[m.end():]
    return t


def _region_pairs() -> list[tuple[str, str]]:
    return sorted(((n, v) for v, ns in _REGION_NAMES.items() for n in ns), key=lambda p: -len(p[0]))


def _unique_in_order(found: list[tuple[int, str]]) -> list[str]:
    out: list[str] = []
    for _pos, v in sorted(found):
        if v and v not in out:
            out.append(v)
    return out


def voivodeships(text: str, extra_cities: dict | None = None) -> list[str]:
    """Returns the list of voivodeship slugs in order of appearance (no repeats)."""
    if not text:
        return []
    idx, names = _index(extra_cities)
    found: list[tuple[int, str]] = []
    t = " " + norm(text) + " "
    t = _cut_names(t, [(name, idx[name]) for name in names], found)   # 1) cities
    t = _cut_counties(t, idx, found)                                   # 2) counties
    _cut_names(t, _region_pairs(), found)                              # 3) voivodeship / region names
    return _unique_in_order(found)


def _stem_hits(stem: str, idx: dict) -> set[str]:
    return {v for name, v in idx.items() if name.replace(" ", "").startswith(stem)}


def _powiat(adj: str, idx: dict) -> str:
    if adj in _POWIAT_OVERRIDES:
        return _POWIAT_OVERRIDES[adj]
    stem = re.sub(r"(owski|ewski|inski|ynski|cki|dzki|ski|ny)$", "", adj)
    # "kielecki" -> "kiele" -> "kiel" (Kielce); shorten until there is a unique match
    while len(stem) >= 4:
        hits = _stem_hits(stem, idx)
        if len(hits) == 1:
            return hits.pop()
        if len(hits) > 1:
            return ""
        stem = stem[:-1]
    return ""


_REMOTE = re.compile(r"\b(zdaln\w*|remote|home office|praca z domu|cała polska|cala polska|anywhere|worldwide)\b", re.I)


def looks_like_location(s: str, extra_cities: dict | None = None) -> bool:
    """Whether the text looks like a location (and not e.g. a technology, as happens on solid.jobs)."""
    if not s:
        return False
    if _REMOTE.search(s) or re.search(r"\b(hybryd\w*|hybrid|stacjonarn\w*|on-?site)\b", s, re.I):
        return True
    if norm(s) in ("polska", "poland", "cala polska", "kilka lokalizacji", "wiele lokalizacji"):
        return True
    return bool(voivodeships(s, extra_cities))


def label(slug: str) -> str:
    return VOIVODESHIPS.get(slug, slug)


_NOT_A_PLACE = re.compile(
    r"\b(zdaln\w*|remote|home office|praca z domu|hybryd\w*|hybrid|stacjonarn\w*|on ?site|"
    r"cala polska|polska|poland|pl|kilka lokalizacji|wiele lokalizacji|anywhere|europe|europa|emea|"
    r"praca|work|from|home|z|w|i|or|lub)\b")


def is_abroad(text: str, extra_cities: dict | None = None) -> bool:
    """Whether the location is (only) abroad, e.g. 'Zdalnie, Lisbon' or 'Stockholm Metropolitan Area'.

    Careful: if a voivodeship is recognised or only words like "zdalnie / Polska" remain – it is NOT abroad.
    Unknown Polish places (with Polish characters) are not treated as abroad either.
    """
    if not text or voivodeships(text, extra_cities):
        return False
    if re.search(r"[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]", text):
        return False
    rest = _NOT_A_PLACE.sub(" ", norm(text))
    return bool(re.sub(r"[^a-z]+", "", rest))
