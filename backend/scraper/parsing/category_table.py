"""The built-in job categories and their subcategories, with the phrases that recognize them (see categories.py)."""
from __future__ import annotations

from dataclasses import dataclass, field

OTHER = "other"
#: subcategory keys are "<category>.<sub>", e.g. "backend.python"
SEPARATOR = "."


@dataclass(frozen=True)
class Subcategory:
    key: str
    name: str
    #: phrases that alone put an offer in this subcategory
    patterns: tuple[str, ...] = ()
    #: technologies that pick this subcategory once the title is known to be in the category
    tech: tuple[str, ...] = ()


@dataclass(frozen=True)
class Category:
    key: str
    name: str
    #: phrases that put an offer in the category (the subcategory then comes from `tech`)
    patterns: tuple[str, ...]
    subcategories: tuple[Subcategory, ...] = field(default_factory=tuple)


def _sub(category: str, key: str, name: str, patterns: tuple[str, ...] = (), tech: tuple[str, ...] = ()) -> Subcategory:
    return Subcategory(f"{category}{SEPARATOR}{key}", name, patterns, tech)


_JS = ("javascript", "typescript", "js", "ts", "react*", "angular", "vue*", "node*", "next.js", "nextjs")

CATEGORIES: tuple[Category, ...] = (
    Category("fullstack", "Fullstack", ("fullstack", "full stack", "full-stack"), (
        _sub("fullstack", "js", "JavaScript / TypeScript", tech=_JS),
        _sub("fullstack", "java", "Java", tech=("java", "spring", "kotlin")),
        _sub("fullstack", "dotnet", ".NET", tech=(".net", "c#", "asp.net", "dotnet", "blazor")),
        _sub("fullstack", "php", "PHP", tech=("php", "laravel", "symfony")),
        _sub("fullstack", "python", "Python", tech=("python", "django", "flask", "fastapi")),
    )),
    Category("mobile", "Mobile", ("mobile", "aplikacji mobilnych"), (
        _sub("mobile", "android", "Android", ("android",), ("kotlin",)),
        _sub("mobile", "ios", "iOS", ("ios", "swift"), ("swiftui", "objective-c")),
        _sub("mobile", "flutter", "Flutter", ("flutter",), ("dart",)),
        _sub("mobile", "react_native", "React Native", ("react native",)),
    )),
    Category("ai", "AI & Machine Learning", ("ai", "artificial intelligence", "sztucznej inteligencji"), (
        _sub("ai", "data_science", "Data Scientist", ("data scientist", "data science")),
        _sub("ai", "ml", "Machine Learning Engineer", ("machine learning", "ml", "mlops", "deep learning",
                                                       "computer vision")),
        _sub("ai", "llm", "AI / LLM Engineer", ("llm", "genai", "generative ai", "ai engineer", "nlp", "prompt*")),
    )),
    Category("data", "Data & BI", ("data", "dane", "danych", "analytics"), (
        _sub("data", "engineer", "Data Engineer", ("data engineer", "data engineering", "inzynier danych", "etl", "big data",
                                                   "analytics engineer", "data platform", "databricks", "dwh",
                                                   "data warehouse", "hurtowni* danych"), ("spark", "airflow", "dbt")),
        _sub("data", "analyst", "Data Analyst", ("data analyst", "analityk danych", "reporting analyst",
                                                 "analityk raport*", "specjalista ds raport*")),
        _sub("data", "bi", "BI Developer", ("bi", "business intelligence", "power bi", "tableau", "qlik")),
        _sub("data", "database", "Database / SQL", ("database", "dba", "baz* danych", "sql developer",
                                                    "programista sql"), ("sql", "oracle", "postgresql")),
        _sub("data", "architect", "Data Architect", ("data architect", "architekt danych")),
    )),
    Category("qa", "Testing / QA", ("tester*", "qa", "testing", "testow*", "quality assurance"), (
        _sub("qa", "automation", "Automation tester", ("automation", "automatyzacji", "automatyzujac*", "sdet"),
             ("selenium", "playwright", "cypress")),
        _sub("qa", "performance", "Performance tester", ("performance", "wydajnosc*")),
        _sub("qa", "manual", "Manual tester", ("manual*", "manualny")),
    )),
    Category("devops", "DevOps & Cloud", ("devops", "devsecops"), (
        _sub("devops", "engineer", "DevOps engineer", ("devops engineer", "devsecops"),
             ("terraform", "ansible", "ci/cd", "jenkins", "docker")),
        _sub("devops", "cloud", "Cloud engineer", ("cloud", "aws", "azure", "gcp", "chmur*")),
        _sub("devops", "sre", "SRE", ("sre", "site reliability")),
        _sub("devops", "platform", "Platform / Kubernetes", ("platform engineer", "kubernetes", "k8s")),
    )),
    Category("security", "Security", ("security", "cyber*", "bezpieczenstw*"), (
        _sub("security", "pentest", "Pentester", ("pentest*", "penetration", "red team")),
        _sub("security", "soc", "SOC analyst", ("soc", "siem", "blue team")),
        _sub("security", "engineer", "Security engineer", ("security engineer", "cybersecurity engineer")),
    )),
    Category("gamedev", "Gamedev", ("gamedev", "game", "games", "gier", "gry"), (
        _sub("gamedev", "unity", "Unity", ("unity",)),
        _sub("gamedev", "unreal", "Unreal", ("unreal",)),
        _sub("gamedev", "design", "Game designer", ("game designer", "level designer")),
    )),
    Category("erp", "SAP & ERP", ("erp",), (
        _sub("erp", "sap", "SAP", ("sap", "abap", "s/4hana", "s4hana")),
        _sub("erp", "dynamics", "Microsoft Dynamics", ("dynamics", "d365", "business central")),
        _sub("erp", "salesforce", "Salesforce", ("salesforce",)),
    )),
    Category("embedded", "Embedded & Automation", ("embedded",), (
        _sub("embedded", "software", "Embedded software", ("firmware", "mikrokontroler*", "microcontroller*",
                                                           "embedded software", "embedded developer")),
        _sub("embedded", "plc", "PLC / Automation", ("plc", "automatyk*", "scada", "robotyk*")),
        _sub("embedded", "electronics", "Electronics / Hardware", ("elektronik*", "hardware", "fpga")),
    )),
    Category("frontend", "Frontend", ("frontend", "front end", "front-end", "web developer"), (
        _sub("frontend", "react", "React", ("react", "reactjs", "react.js", "next.js", "nextjs")),
        _sub("frontend", "angular", "Angular", ("angular",)),
        _sub("frontend", "vue", "Vue", ("vue", "vue.js", "vuejs", "nuxt")),
        _sub("frontend", "js", "JavaScript / TypeScript", ("javascript", "typescript"), ("js", "ts")),
    )),
    Category("backend", "Backend", ("backend", "back end", "back-end", "software engineer", "software developer",
                                    "inzynier oprogramowania", "developer oprogramowania"), (
        _sub("backend", "java", "Java", ("java", "spring", "kotlin", "scala")),
        _sub("backend", "python", "Python", ("python", "django", "fastapi")),
        _sub("backend", "dotnet", ".NET / C#", (".net", "c#", "asp.net", "dotnet")),
        _sub("backend", "php", "PHP", ("php", "laravel", "symfony", "wordpress")),
        _sub("backend", "node", "Node.js", ("node.js", "nodejs", "node", "nestjs")),
        _sub("backend", "go", "Go", ("golang", "go developer", "go engineer")),
        _sub("backend", "ruby", "Ruby", ("ruby", "rails")),
        _sub("backend", "cpp", "C / C++", ("c++", "c/c++", "cpp")),
        _sub("backend", "rust", "Rust", ("rust",)),
    )),
    Category("design", "UX / UI & Design", ("designer", "projektant*"), (
        _sub("design", "ux", "UX / UI designer", ("ux", "ui", "product designer", "user experience")),
        _sub("design", "graphic", "Graphic designer", ("grafik*", "graphic*")),
    )),
    Category("analysis", "Business & System Analysis", ("analyst", "analityk*"), (
        _sub("analysis", "business", "Business analyst", ("business analyst", "analityk biznesow*")),
        _sub("analysis", "system", "System analyst", ("system analyst", "systems analyst", "analityk systemow*")),
    )),
    Category("pm", "Project & Product Management", ("manager projektu", "kierownik projekt*"), (
        _sub("pm", "project", "Project manager", ("project manager", "kierownik projekt*", "delivery manager",
                                                 "kierownik projektu")),
        _sub("pm", "product", "Product owner / manager", ("product owner", "product manager")),
        _sub("pm", "agile", "Scrum master / Agile coach", ("scrum master", "agile coach", "agile")),
    )),
    Category("admin", "IT admin & Support", ("administrator", "admin", "informatyk", "specjalista it",
                                             "it specialist"), (
        _sub("admin", "sysadmin", "System administrator", ("system administrator", "sysadmin", "administrator system*",
                                                           "linux", "windows server", "administrator it")),
        _sub("admin", "network", "Network engineer", ("network*", "sieci", "sieciow*", "cisco")),
        _sub("admin", "helpdesk", "Helpdesk / IT support", ("helpdesk", "help desk", "service desk", "it support",
                                                            "wsparci* it", "technical support",
                                                            "wsparcia technicznego", "serwisant* it")),
    )),
    Category("warehouse", "Warehouse & Logistics", ("warehouse", "logistics", "logistyk*"), (
        _sub("warehouse", "worker", "Warehouse worker", ("magazyn*", "warehouse worker", "kompletacj*",
                                                         "pakowani*", "picker", "packer")),
        _sub("warehouse", "forklift", "Forklift operator", ("wozk*", "forklift", "operator wozka")),
        _sub("warehouse", "logistics", "Logistics / Forwarding", ("spedytor*", "spedycj*", "logistyk*",
                                                                 "dispatcher", "logistics specialist")),
        _sub("warehouse", "driver", "Driver / Courier", ("kierowca*", "kurier*", "driver", "courier")),
    )),
    Category("production", "Production & Maintenance", ("produkcj*", "production", "manufacturing"), (
        _sub("production", "worker", "Production worker", ("pracownik produkcji", "production worker",
                                                           "operator produkcji", "monter*", "assembler")),
        _sub("production", "operator", "Machine operator", ("operator maszyn*", "operator cnc", "cnc",
                                                            "operator linii", "machine operator")),
        _sub("production", "quality", "Quality control", ("kontroler* jakosci", "quality control",
                                                          "quality inspector", "kontrola jakosci")),
        _sub("production", "maintenance", "Maintenance", ("utrzymania ruchu", "mechanik*", "elektryk*",
                                                          "maintenance")),
    )),
    Category("office", "Office & Finance", ("office", "biuro", "biurow*"), (
        _sub("office", "admin", "Office / Administration", ("pracownik biurowy", "asystent*", "assistant",
                                                            "recepcj*", "receptionist", "sekretar*",
                                                            "administracj*", "office manager")),
        _sub("office", "finance", "Accounting & Finance", ("ksiegow*", "accountant", "accounting", "finans*",
                                                           "financial", "finance", "controller", "kontroling*",
                                                           "payroll")),
        _sub("office", "hr", "HR & Recruitment", ("hr", "rekrut*", "recruit*", "kadr*", "human resources",
                                                  "talent acquisition")),
    )),
    Category("sales", "Sales", ("sales", "sprzedaz*", "handlow*"), (
        _sub("sales", "representative", "Sales representative", ("przedstawiciel*", "sales representative",
                                                                 "business developer", "handlowiec")),
        _sub("sales", "account", "Account manager", ("account manager", "key account", "opiekun klienta")),
        _sub("sales", "shop", "Shop assistant / Cashier", ("sprzedaw*", "kasjer*", "cashier", "shop assistant")),
        _sub("sales", "telesales", "Telesales", ("telemarket*", "telesales", "telesprzedaz*")),
    )),
    Category("customer", "Customer service", ("customer", "klient*"), (
        _sub("customer", "service", "Customer service", ("obslugi klienta", "obsluga klienta", "customer service",
                                                         "customer support", "doradca klienta")),
        _sub("customer", "call_center", "Call center", ("call center", "contact center", "konsultant*",
                                                        "infolini*")),
    )),
)
