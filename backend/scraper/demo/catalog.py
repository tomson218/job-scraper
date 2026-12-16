"""Made-up offers for the demo database (README screenshots, the screen recording). Every company is invented."""
from __future__ import annotations

import random

from scraper.common.predicates import is_present
from scraper.parsing.models import Offer

COMPANIES = (
    "Northwind Analytics", "Bluefjord Data", "Kestrel Logistics", "Pinecone Labs", "Amberline Software",
    "Hexacore Systems", "Lumen Retail", "Polar Bytes", "Granite Foods", "Orbitalis", "Silverbirch Bank",
    "Quillwork Studio", "Redwood Insurance", "Mosaic Health", "Brightpath Energy", "Cobalt Mobility",
)
CITIES = ("Kraków", "Warszawa", "Kielce", "Wrocław", "Katowice", "Gdańsk", "Poznań", "Łódź", "Jędrzejów", "Remote")
SOURCES = ("justjoin", "nofluffjobs", "pracuj", "theprotocol", "linkedin", "pracapl", "olx")

#: (title, phrase it was found with, skills, contract keys, monthly PLN range or None)
ROLES = (
    ("Junior Data Analyst", "Data Analyst", ["SQL", "Excel", "Power BI"], ["uop"], (7000, 9500)),
    ("Data Engineer", "Data Engineer", ["Python", "SQL", "Airflow", "Spark"], ["b2b", "uop"], (15000, 22000)),
    ("Mid Data Engineer (Databricks)", "Big Data", ["PySpark", "Databricks", "Azure", "SQL"], ["b2b"], (18000, 25000)),
    ("BI Developer", "BI Developer", ["Power BI", "SQL", "DAX", "SSIS"], ["uop"], (11000, 15000)),
    ("Analityk danych", "Data Analyst", ["SQL", "Excel", "Python"], ["uop"], (8000, 11000)),
    ("Python Developer", "Python Developer", ["Python", "Django", "PostgreSQL", "Docker"], ["b2b", "uop"],
     (14000, 20000)),
    ("Junior Python Developer", "Python Developer", ["Python", "Flask", "SQL", "Git"], ["uop"], (7500, 10000)),
    ("ETL Developer", "ETL Developer", ["SQL", "ETL", "Informatica", "Oracle"], ["uop", "b2b"], (12000, 17000)),
    ("Analytics Engineer", "Analytics Engineer", ["dbt", "SQL", "Snowflake", "Python"], ["b2b"], (16000, 23000)),
    ("Data Scientist", "Data Science", ["Python", "Pandas", "scikit-learn", "SQL"], ["uop"], (13000, 19000)),
    ("Frontend Developer (React)", "React", ["React", "TypeScript", "CSS", "Git"], ["b2b", "uop"], (12000, 18000)),
    ("Fullstack Developer (Node.js + React)", "Fullstack", ["Node.js", "React", "TypeScript", "MongoDB"], ["b2b"],
     (15000, 21000)),
    (".NET Developer", "C#", ["C#", ".NET", "SQL", "Azure"], ["uop"], (12000, 17000)),
    ("Tester manualny / QA", "SQL", ["SQL", "Jira", "Postman"], ["uop", "zlecenie"], (6500, 9000)),
    ("Magazynier – operator wózka", "Excel", ["Excel"], ["uop"], (5200, 6200)),
    ("Pracownik produkcji", "Excel", [], ["uop", "zlecenie"], (4800, 5600)),
    ("Senior Data Architect", "Data Architect", ["Azure", "Kafka", "SQL", "Python"], ["b2b"], (26000, 34000)),
    ("Data Engineering Intern", "Data Engineer", ["Python", "SQL"], ["staz"], None),
)


def is_remote_city(city: str) -> bool:
    return city == "Remote"


def is_lucky(rng: random.Random, chance: float) -> bool:
    return rng.random() < chance


def _salary(pay: tuple[int, int] | None, rng: random.Random) -> dict:
    """Most demo offers state the pay, some do not – like on the real boards."""
    if not (is_present(pay) and is_lucky(rng, 0.8)):
        return {}
    return dict(salary_min=pay[0], salary_max=pay[1], salary_currency="PLN", salary_period="month")


def _offer(n: int, rng: random.Random) -> Offer:
    title, phrase, skills, contracts, pay = ROLES[n % len(ROLES)]
    city = rng.choice(CITIES)
    is_remote = is_remote_city(city) or is_lucky(rng, 0.25)
    return Offer(rng.choice(SOURCES), title, f"https://example.com/demo/offer-{n}", company=rng.choice(COMPANIES),
                 location="Zdalnie" if is_remote_city(city) else city, remote=is_remote, tags=skills,
                 keywords=[phrase], contracts=contracts, employment=["full"] if is_lucky(rng, 0.7) else [],
                 work_mode="remote" if is_remote else rng.choice(("hybrid", "office")), **_salary(pay, rng))


def is_nofluff(offer: Offer) -> bool:
    return offer.source == "nofluffjobs"


def offers(count: int = 90, seed: int = 7) -> list[Offer]:
    """`count` made-up offers, the same every time; the first one is also listed on a second board."""
    rng = random.Random(seed)
    made = [_offer(n, rng) for n in range(count)]
    first = made[0]
    twin = Offer("justjoin" if is_nofluff(first) else "nofluffjobs", first.title,
                 "https://example.com/demo/offer-twin", company=first.company, location=first.location,
                 remote=first.remote, tags=first.tags, keywords=first.keywords, contracts=first.contracts)
    return [*made, twin]


def repost_pair() -> tuple[Offer, Offer]:
    """An ad you rejected weeks ago and the same ad put up again under a new link ("You rejected this before")."""
    common = dict(company="Lumen Retail", location="Kraków", tags=["Power BI", "SQL", "Python", "dbt"],
                  keywords=["Data Analyst"], contracts=["uop", "b2b"], salary_min=17500, salary_max=21000,
                  salary_currency="PLN", salary_period="month")
    return (Offer("pracuj", "Data Analyst – Power BI", "https://example.com/demo/repost-old", **common),
            Offer("theprotocol", "Data Analyst – Power BI", "https://example.com/demo/repost-new", **common))
