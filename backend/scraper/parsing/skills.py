"""Technology / skill dictionary: recognition in tags, titles and offer content.

Each entry: canonical name -> variants. Variants marked "=" (e.g. "=R") are matched
ONLY as a whole tag (in plain text they give false hits: "R&D", "Go", "JS").
"""
from __future__ import annotations

import re
from functools import lru_cache

SKILLS: dict[str, list[str]] = {
    # --- data
    "SQL": ["sql"],
    "PostgreSQL": ["postgresql", "postgres", "psql"],
    "MySQL": ["mysql", "mariadb"],
    "MS SQL Server": ["ms sql", "mssql", "sql server", "t-sql", "tsql"],
    "Oracle": ["oracle", "pl/sql", "plsql"],
    "MongoDB": ["mongodb", "mongo", "mongoose"],
    "Redis": ["redis"],
    "Elasticsearch": ["elasticsearch", "elastic search", "opensearch"],
    "Excel": ["excel", "ms excel", "microsoft excel"],
    "VBA": ["vba"],
    "Power BI": ["power bi", "powerbi"],
    "DAX": ["dax"],
    "Power Query": ["power query"],
    "Tableau": ["tableau"],
    "Looker": ["looker", "looker studio"],
    "Qlik": ["qlik", "qlik sense", "qlikview"],
    "Pandas": ["pandas"],
    "NumPy": ["numpy"],
    "Spark": ["spark", "pyspark", "apache spark", "spark sql"],
    "Hadoop": ["hadoop", "hive", "hdfs"],
    "Kafka": ["kafka", "apache kafka"],
    "Airflow": ["airflow", "apache airflow"],
    "dbt": ["dbt"],
    "Snowflake": ["snowflake"],
    "Databricks": ["databricks"],
    "BigQuery": ["bigquery", "big query"],
    "Redshift": ["redshift"],
    "Azure Data Factory": ["azure data factory", "adf", "data factory"],
    "Synapse": ["synapse", "azure synapse"],
    "Microsoft Fabric": ["microsoft fabric", "ms fabric"],
    "SSIS": ["ssis"],
    "SSRS": ["ssrs"],
    "ETL": ["etl", "elt", "etl/elt"],
    "Data Warehouse": ["data warehouse", "dwh", "hurtownia danych", "hurtowni danych", "hurtownie danych"],
    "Data Modeling": ["data modeling", "data modelling", "modelowanie danych"],
    "Statystyka": ["statystyka", "statistics", "statystyki"],
    "Machine Learning": ["machine learning", "uczenie maszynowe", "=ml"],
    "Deep Learning": ["deep learning"],
    "scikit-learn": ["scikit-learn", "sklearn"],
    "TensorFlow": ["tensorflow"],
    "PyTorch": ["pytorch"],
    "NLP": ["nlp"],
    "LLM": ["llm", "llms", "genai", "generative ai"],
    "R": ["=r", "r language", "język r"],
    # --- languages / backend
    "Python": ["python"],
    "Java": ["java"],
    "Scala": ["scala"],
    "C#": ["c#", "csharp"],
    ".NET": [".net", "dotnet", "asp.net", ".net core", "asp.net core"],
    "Entity Framework": ["entity framework", "ef core"],
    "C++": ["c++"],
    "Go": ["golang", "=go"],
    "Rust": ["rust"],
    "PHP": ["php"],
    "Laravel": ["laravel"],
    "Symfony": ["symfony"],
    "Kotlin": ["kotlin"],
    "Swift": ["swift"],
    "Ruby": ["ruby", "ruby on rails", "rails"],
    "Node.js": ["node.js", "nodejs", "=node"],
    "Express": ["express.js", "expressjs", "=express"],
    "NestJS": ["nestjs", "nest.js"],
    "Django": ["django"],
    "Flask": ["flask"],
    "FastAPI": ["fastapi"],
    "Spring": ["spring boot", "spring framework", "=spring"],
    "REST API": ["rest api", "restful", "web api", "=rest"],
    "GraphQL": ["graphql"],
    "Bash": ["bash", "shell scripting"],
    "PowerShell": ["powershell"],
    # --- frontend
    "JavaScript": ["javascript", "=js", "ecmascript", "es6"],
    "TypeScript": ["typescript", "=ts"],
    "React": ["react", "react.js", "reactjs"],
    "Next.js": ["next.js", "nextjs"],
    "Redux": ["redux"],
    "Angular": ["angular"],
    "Vue.js": ["vue", "vue.js", "vuejs", "nuxt"],
    "HTML": ["html", "html5"],
    "CSS": ["css", "css3"],
    "Sass": ["sass", "scss"],
    "Tailwind": ["tailwind", "tailwindcss"],
    "Vite": ["vite"],
    "Webpack": ["webpack"],
    # --- infra / tools
    "Docker": ["docker", "docker compose", "docker-compose"],
    "Kubernetes": ["kubernetes", "k8s", "openshift"],
    "Terraform": ["terraform"],
    "AWS": ["aws", "amazon web services"],
    "Azure": ["azure", "microsoft azure"],
    "GCP": ["gcp", "google cloud"],
    "Linux": ["linux", "unix"],
    "Git": ["git", "github", "gitlab", "bitbucket"],
    "CI/CD": ["ci/cd", "cicd", "jenkins", "github actions", "gitlab ci", "azure devops"],
    "Jira": ["jira", "confluence"],
    "Agile": ["agile", "scrum", "kanban"],
    "Testy automatyczne": ["selenium", "playwright", "cypress", "jest", "pytest", "unit tests", "testy jednostkowe"],
    "SAP": ["sap"],
    # --- construction / other
    "AutoCAD": ["autocad"],
    "Revit": ["revit"],
    "ArchiCAD": ["archicad"],
    "Norma PRO": ["norma pro", "normapro"],
    "Kosztorysowanie": ["kosztorysowanie", "kosztorysy", "kosztorys"],
    "BIM": ["bim"],
}


@lru_cache(maxsize=1)
def _compiled():
    text_rx, exact = [], {}
    for canon, variants in SKILLS.items():
        exact[canon.lower()] = canon
        for v in variants:
            if v.startswith("="):
                exact[v[1:]] = canon
                continue
            exact[v] = canon
            pat = r"(?<![a-z0-9#+.])" + re.escape(v) + r"(?![a-z0-9#+]|\.[a-z0-9])"
            text_rx.append((re.compile(pat, re.I), canon))
    return text_rx, exact


@lru_cache(maxsize=1 << 14)
def canonical(tag: str) -> str | None:
    """'reactjs' -> 'React'; unknown tag -> None."""
    _, exact = _compiled()
    t = (tag or "").strip().lower()
    if t in exact:
        return exact[t]
    found = extract(t)
    return found[0] if len(found) == 1 else None


def extract(text: str) -> list[str]:
    """All dictionary skills found in the text (in dictionary order)."""
    return list(_extract(text or ""))


@lru_cache(maxsize=1 << 16)  # offer titles repeat across requests – one regex sweep per distinct title
def _extract(text: str) -> tuple[str, ...]:
    if not text:
        return ()
    rx, _ = _compiled()
    out: list[str] = []
    for r, canon in rx:
        if canon not in out and r.search(text):
            out.append(canon)
    return tuple(out)


def from_tags(tags) -> list[str]:
    out: list[str] = []
    for t in tags or []:
        c = canonical(t)
        if c and c not in out:
            out.append(c)
    return out


def looks_like_tech(line: str) -> bool:
    return bool(line) and len(line) <= 30 and canonical(line) is not None


# ---------------------------------------------------------------- required years of experience
_YEARS_RX = [
    # "min. 3 lata doświadczenia", "3+ lat doświadczenia", "co najmniej 2 lat", "2-3 lata"
    re.compile(r"(?:min(?:imum|\.)?|co najmniej|przynajmniej|od)?\s*(\d{1,2})(?:\s*[-–]\s*\d{1,2})?\s*\+?\s*"
               r"(?:lat[a]?|roku|rok)\b[^.\n]{0,60}?do[śs]wiadcz", re.I),
    re.compile(r"do[śs]wiadczeni\w*[^.\n]{0,40}?(?:min(?:imum|\.)?|co najmniej|od)?\s*(\d{1,2})\s*\+?\s*(?:lat[a]?|roku|rok)\b", re.I),
    re.compile(r"(\d{1,2})\s*\+?\s*(?:[-–]\s*\d{1,2}\s*)?(?:years?|yrs)\b[^.\n]{0,40}?(?:experience|exp\b)", re.I),
    re.compile(r"(?:at least|minimum|min\.)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs)\b", re.I),
]


def _number(m: re.Match) -> int | None:
    try:
        return int(m.group(1))
    except (TypeError, ValueError):
        return None


def is_plausible_years(v: int | None) -> bool:
    return v is not None and 0 < v <= 15


def _years_found(text: str) -> list[int | None]:
    return [_number(m) for rx in _YEARS_RX for m in rx.finditer(text)]


def required_years(text: str) -> float | None:
    """The smallest "X lat doświadczenia" value in the offer text (None = not stated)."""
    vals = [v for v in _years_found(text or "") if is_plausible_years(v)]
    return float(min(vals)) if vals else None
