"""Job titles of every category and subcategory in English and Polish – what a picked role searches for.

key -> (English titles, Polish titles). The first title of each language is sent to the job board searches (so a
role is searched in both languages); every title also matches offer titles and puts an offer in that category
(scraper/parsing/categories.py). Polish titles include the feminine form where boards use it.
"""
from __future__ import annotations

Titles = tuple[tuple[str, ...], tuple[str, ...]]

ROLE_NAMES: dict[str, Titles] = {
    "fullstack": (("Fullstack Developer", "Full Stack Developer"), ("Programista Fullstack",)),
    "fullstack.js": (("Fullstack JavaScript Developer",), ("Programista Fullstack JavaScript",)),
    "fullstack.java": (("Fullstack Java Developer",), ("Programista Fullstack Java",)),
    "fullstack.dotnet": (("Fullstack .NET Developer",), ("Programista Fullstack .NET",)),
    "fullstack.php": (("Fullstack PHP Developer",), ("Programista Fullstack PHP",)),
    "fullstack.python": (("Fullstack Python Developer",), ("Programista Fullstack Python",)),
    "mobile": (("Mobile Developer",), ("Programista aplikacji mobilnych",)),
    "mobile.android": (("Android Developer",), ("Programista Android",)),
    "mobile.ios": (("iOS Developer",), ("Programista iOS",)),
    "mobile.flutter": (("Flutter Developer",), ("Programista Flutter",)),
    "mobile.react_native": (("React Native Developer",), ("Programista React Native",)),
    "ai": (("AI Engineer",), ("Specjalista AI", "Specjalista sztucznej inteligencji")),
    "ai.data_science": (("Data Scientist",), ("Analityk Data Science",)),
    "ai.ml": (("Machine Learning Engineer", "ML Engineer"), ("Inżynier uczenia maszynowego",)),
    "ai.llm": (("LLM Engineer", "Generative AI Engineer"), ("Inżynier AI",)),
    "data": (("Data Specialist",), ("Specjalista ds. danych",)),
    "data.engineer": (("Data Engineer",), ("Inżynier danych", "Inżynierka danych")),
    "data.analyst": (("Data Analyst",), ("Analityk danych", "Analityczka danych")),
    "data.bi": (("BI Developer", "BI Analyst", "Business Intelligence Developer"),
                ("Analityk BI", "Specjalista Business Intelligence")),
    "data.database": (("Database Administrator", "SQL Developer", "DBA"),
                      ("Administrator baz danych", "Programista SQL")),
    "data.architect": (("Data Architect",), ("Architekt danych",)),
    "qa": (("QA Engineer", "Software Tester"), ("Tester oprogramowania", "Testerka oprogramowania")),
    "qa.automation": (("Automation Tester", "QA Automation Engineer"), ("Tester automatyzujący",)),
    "qa.performance": (("Performance Tester",), ("Tester wydajności",)),
    "qa.manual": (("Manual Tester",), ("Tester manualny", "Testerka manualna")),
    "devops": (("DevOps Engineer",), ("Inżynier DevOps",)),
    "devops.engineer": (("DevOps Engineer",), ("Inżynier DevOps", "Specjalista DevOps")),
    "devops.cloud": (("Cloud Engineer",), ("Inżynier chmury", "Specjalista ds. chmury")),
    "devops.sre": (("Site Reliability Engineer", "SRE"), ("Inżynier SRE",)),
    "devops.platform": (("Platform Engineer", "Kubernetes Engineer"), ("Inżynier platformy",)),
    "security": (("Security Specialist",), ("Specjalista ds. bezpieczeństwa IT",)),
    "security.pentest": (("Pentester",), ("Pentester",)),
    "security.soc": (("SOC Analyst",), ("Analityk SOC", "Analityk cyberbezpieczeństwa")),
    "security.engineer": (("Security Engineer",), ("Inżynier bezpieczeństwa", "Specjalista cyberbezpieczeństwa")),
    "gamedev": (("Game Developer",), ("Programista gier",)),
    "gamedev.unity": (("Unity Developer",), ("Programista Unity",)),
    "gamedev.unreal": (("Unreal Developer", "Unreal Engine Developer"), ("Programista Unreal",)),
    "gamedev.design": (("Game Designer",), ("Projektant gier",)),
    "erp": (("ERP Consultant",), ("Konsultant ERP",)),
    "erp.sap": (("SAP Consultant",), ("Konsultant SAP",)),
    "erp.dynamics": (("Dynamics 365 Consultant", "Microsoft Dynamics Developer"), ("Konsultant Dynamics 365",)),
    "erp.salesforce": (("Salesforce Developer",), ("Programista Salesforce",)),
    "embedded": (("Embedded Engineer",), ("Inżynier systemów wbudowanych",)),
    "embedded.software": (("Embedded Software Engineer", "Embedded Developer"), ("Programista systemów wbudowanych",)),
    "embedded.plc": (("PLC Programmer", "PLC Engineer"), ("Programista PLC", "Automatyk")),
    "embedded.electronics": (("Electronics Engineer", "Hardware Engineer"), ("Elektronik", "Inżynier elektronik")),
    "frontend": (("Frontend Developer",), ("Programista Frontend",)),
    "frontend.react": (("React Developer",), ("Programista React",)),
    "frontend.angular": (("Angular Developer",), ("Programista Angular",)),
    "frontend.vue": (("Vue Developer", "Vue.js Developer"), ("Programista Vue",)),
    "frontend.js": (("JavaScript Developer", "TypeScript Developer"), ("Programista JavaScript",)),
    "backend": (("Backend Developer",), ("Programista Backend",)),
    "backend.java": (("Java Developer",), ("Programista Java",)),
    "backend.python": (("Python Developer",), ("Programista Python",)),
    "backend.dotnet": ((".NET Developer", "C# Developer"), ("Programista .NET", "Programista C#")),
    "backend.php": (("PHP Developer",), ("Programista PHP",)),
    "backend.node": (("Node.js Developer",), ("Programista Node.js",)),
    "backend.go": (("Golang Developer", "Go Developer"), ("Programista Go",)),
    "backend.ruby": (("Ruby Developer", "Ruby on Rails Developer"), ("Programista Ruby",)),
    "backend.cpp": (("C++ Developer",), ("Programista C++",)),
    "backend.rust": (("Rust Developer",), ("Programista Rust",)),
    "design": (("Designer",), ("Projektant",)),
    "design.ux": (("UX Designer", "UI Designer", "UX/UI Designer"), ("Projektant UX", "Projektantka UX")),
    "design.graphic": (("Graphic Designer",), ("Grafik", "Grafik komputerowy")),
    "analysis": (("Analyst",), ("Analityk",)),
    "analysis.business": (("Business Analyst",), ("Analityk biznesowy", "Analityczka biznesowa")),
    "analysis.system": (("System Analyst",), ("Analityk systemowy", "Analityczka systemowa")),
    "pm": (("Project Manager",), ("Kierownik projektu",)),
    "pm.project": (("Project Manager",), ("Kierownik projektu", "Kierowniczka projektu")),
    "pm.product": (("Product Owner", "Product Manager"), ("Właściciel produktu",)),
    "pm.agile": (("Scrum Master", "Agile Coach"), ("Scrum Master",)),
    "admin": (("IT Specialist",), ("Specjalista IT", "Informatyk")),
    "admin.sysadmin": (("System Administrator",), ("Administrator systemów", "Administrator IT")),
    "admin.network": (("Network Engineer", "Network Administrator"), ("Administrator sieci", "Inżynier sieci")),
    "admin.helpdesk": (("IT Support", "Helpdesk Specialist"), ("Specjalista helpdesk", "Wsparcie IT")),
    "warehouse": (("Warehouse Worker",), ("Magazynier", "Pracownik magazynu")),
    "warehouse.worker": (("Warehouse Worker",), ("Magazynier", "Magazynierka", "Pracownik magazynu")),
    "warehouse.forklift": (("Forklift Operator",), ("Operator wózka widłowego",)),
    "warehouse.logistics": (("Logistics Specialist", "Freight Forwarder"), ("Logistyk", "Spedytor")),
    "warehouse.driver": (("Delivery Driver", "Courier"), ("Kierowca", "Kurier")),
    "production": (("Production Worker",), ("Pracownik produkcji",)),
    "production.worker": (("Production Worker",), ("Pracownik produkcji", "Pracownica produkcji")),
    "production.operator": (("Machine Operator",), ("Operator maszyn", "Operator CNC")),
    "production.quality": (("Quality Controller", "Quality Inspector"), ("Kontroler jakości", "Kontrolerka jakości")),
    "production.maintenance": (("Maintenance Technician",), ("Mechanik utrzymania ruchu", "Elektryk utrzymania ruchu")),
    "office": (("Office Assistant",), ("Pracownik biurowy",)),
    "office.admin": (("Office Assistant", "Administrative Assistant"),
                     ("Asystentka biura", "Pracownik biurowy", "Specjalista ds. administracji")),
    "office.finance": (("Accountant", "Finance Specialist"), ("Księgowa", "Księgowy", "Specjalista ds. finansów")),
    "office.hr": (("HR Specialist", "Recruiter"), ("Specjalista ds. HR", "Rekruter", "Rekruterka")),
    "sales": (("Sales Specialist",), ("Specjalista ds. sprzedaży",)),
    "sales.representative": (("Sales Representative",), ("Przedstawiciel handlowy", "Przedstawicielka handlowa")),
    "sales.account": (("Account Manager", "Key Account Manager"), ("Opiekun klienta kluczowego",)),
    "sales.shop": (("Retail Sales Associate", "Cashier"), ("Sprzedawca", "Sprzedawczyni", "Kasjer")),
    "sales.telesales": (("Telesales Agent",), ("Telemarketer", "Konsultant telefoniczny")),
    "customer": (("Customer Service Specialist",), ("Specjalista ds. obsługi klienta",)),
    "customer.service": (("Customer Service Specialist", "Customer Support"),
                         ("Specjalista ds. obsługi klienta", "Doradca klienta")),
    "customer.call_center": (("Call Center Agent",), ("Konsultant call center", "Konsultantka call center")),
}


def english(key: str) -> tuple[str, ...]:
    return ROLE_NAMES.get(key, ((), ()))[0]


def polish(key: str) -> tuple[str, ...]:
    return ROLE_NAMES.get(key, ((), ()))[1]


def all_titles(key: str) -> tuple[str, ...]:
    """Every title of a role, English first; repeats left out."""
    return tuple(dict.fromkeys((*english(key), *polish(key))))
