# Oferty pracy – scraper + panel

Zbiera oferty z 9 portali do jednej lokalnej bazy i pokazuje je w panelu w przeglądarce.
Wszystko działa u Ciebie na komputerze (baza: `data/oferty.db`), nic nie jest nigdzie wysyłane.

## Start (Windows)

1. Potrzebny jest **Python 3.10+** z [python.org](https://www.python.org/downloads/) – przy instalacji zaznacz **„Add python.exe to PATH”**.
2. Rozpakuj folder w dowolne miejsce i kliknij dwa razy **`start.bat`**.
   Za pierwszym razem zainstaluje biblioteki i przeglądarkę Chromium (1–3 min).
3. Panel otworzy się sam pod adresem **http://127.0.0.1:5055**. Kliknij **Pobierz nowe oferty**.

Okno konsoli musi zostać otwarte, dopóki korzystasz z panelu.

| Plik | Do czego |
|---|---|
| `start.bat` | uruchamia panel |
| `odswiez.bat` | pobiera oferty bez panelu (do Harmonogramu zadań), log w `data/odswiez.log` |
| `diagnostyka.bat` | testuje każdy portal jedną frazą i zapisuje raport do `data/diagnostyka.txt` |

## Portale i jak są pobierane

| Portal | Metoda | Uwagi |
|---|---|---|
| justjoin.it | JSON, z którego korzysta sama strona | szybkie, z widełkami i technologiami |
| nofluffjobs | API wyszukiwarki | zawsze z widełkami; przy blokadzie → przeglądarka |
| pracuj.pl | dane strony (`__NEXT_DATA__`) | ma ochronę antybotową; przy blokadzie → przeglądarka |
| theprotocol.it | dane strony / linki | przy blokadzie → przeglądarka |
| OLX praca | publiczne API OLX | wyszukiwarka OLX jest „luźna”, więc zostają tylko oferty z frazą w tytule |
| LinkedIn | publiczna lista dla niezalogowanych | **bez logowania** na Twoje konto; LinkedIn szybko limituje (HTTP 429) – wtedy pomija i próbuje następnym razem |
| Remotive | oficjalne API | tylko praca zdalna; regulamin pozwala na kilka zapytań dziennie, więc pobiera najwyżej co 6 h i filtruje lokalnie |
| solid.jobs | przeglądarka + linki z listy | filtrowanie po frazach lokalnie |
| inhire.io | przeglądarka + linki z listy | filtrowanie po frazach lokalnie |

Jeśli portal zmieni wygląd albo adresy, adapter przechodzi na zapasową metodę (zbieranie linków do ofert).
Dla solid.jobs i inhire.io adresy list i wzorzec linku zmienisz w **Ustawieniach**, bez ruszania kodu.

## Panel

- **Nowe** – oferty, które pojawiły się od ostatniego kliknięcia „Oznacz jako przejrzane”.
- **Do przejrzenia** – wszystko oprócz odrzuconych i ukrytych.
- Przy ofercie: ☆ ulubiona, 👍 ciekawa, **✓ Aplikowałem**, ✕ odrzuć, ⦸ ukryj, ✎ notatka (np. data wysłania CV, kontakt).
- Ta sama oferta z kilku portali jest oznaczona plakietką „+ portal”.
- Filtry: portal, fraza, poziom (junior/mid/senior – z tytułu lub danych portalu), zdalnie, z widełkami, okres, sortowanie po widełkach.
  Widełki godzinowe/dzienne/roczne są przeliczane na miesiąc (168 h / 21 dni) – oryginał widać po najechaniu.
- **Excel** – pobiera aktualnie przefiltrowaną listę jako `.xlsx` z klikalnymi linkami.

## Ustawienia

W panelu → **Ustawienia** (zapisują się do `config.json`):

- **Frazy** – jedna w linii. Warianty po `|`: pierwszy trafia do wyszukiwarek portali, wszystkie służą do dopasowania. Np. `C#|.NET`, `Node.js|NodeJS|Node`.
- **Pomijaj tytuły zawierające** – np. `senior`, `lead`, `principal`.
- **Stron na frazę** – ile stron wyników pobierać (domyślnie 2). Więcej = dłużej.
- **Pokazuj okno przeglądarki** – włącz, jeśli pracuj.pl albo inny portal pokazuje ekran weryfikacji. Widoczna przeglądarka rzadziej jest blokowana.

Pełne odświeżenie (12 fraz × 9 portali) trwa kilka–kilkanaście minut – skrypt robi przerwy między zapytaniami, żeby nie obciążać portali i nie dostać blokady.

## Automatyczne pobieranie (Harmonogram zadań Windows)

1. Start → wpisz **Harmonogram zadań** → *Utwórz zadanie podstawowe…*
2. Nazwa: `Oferty pracy`, wyzwalacz: **Codziennie**, np. 8:00 (możesz potem dodać drugi o 16:00).
3. Akcja: **Uruchom program** → wskaż `odswiez.bat`, a w polu **Rozpocznij w** wpisz folder aplikacji.
4. Gotowe. Nowe oferty zobaczysz w zakładce **Nowe** po uruchomieniu `start.bat`.

## Gdy coś nie działa

- Uruchom **`diagnostyka.bat`** – pokaże, który portal działa, a który nie, i dlaczego.
- „brak połączenia” → internet / firewall / VPN.
- „HTTP 403/429” lub „ekran weryfikacji” → portal blokuje automaty; włącz *Pokazuj okno przeglądarki* i spróbuj później.
- „PUSTO” przy działającym połączeniu → portal zmienił stronę; wklej zawartość `data/diagnostyka.txt` w rozmowie z Claude – poprawi adapter.
- Reinstalacja bibliotek: usuń folder `.venv` i uruchom `start.bat`.

## Dla programisty

```
scraper/
  sources/        adaptery portali (jeden plik = jeden portal, wspólna klasa Source)
  models.py       model Offer, poziom, widełki, dopasowanie fraz
  db.py           SQLite: oferty, statusy, notatki, historia pobrań
  runner.py       uruchamianie w tle + log postępu
  browser.py      Playwright (tylko gdy potrzebny)
  generic.py      zapasowe metody: linki ze strony, heurystyka JSON
app.py            Flask: panel + API (/api/offers, /api/scrape, /api/config, /api/export.xlsx)
tests/            testy offline: python tests/test_parsers.py
```

Bez instalowania `.bat`: `pip install -r requirements.txt && python -m playwright install chromium && python app.py`.

## Uczciwie o zasadach

Zbierasz publicznie widoczne oferty na własny użytek. Część portali w regulaminie zabrania automatycznego pobierania –
dlatego skrypt działa wolno, bez logowania i bez omijania zabezpieczeń, a danych nie należy publikować dalej.
Remotive wymaga, by przy wykorzystaniu ofert linkować do ich strony – panel zawsze linkuje do oryginału.
