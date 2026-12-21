"""Job categories and subcategories read from the title (scraper/parsing/categories.py)."""
import pytest

from scraper.parsing import categories


@pytest.mark.parametrize("title, expected", [
    ("Python Developer", ("backend", "backend.python")),
    ("Programista Java", ("backend", "backend.java")),
    ("Senior C# Developer", ("backend", "backend.dotnet")),
    (".NET Developer", ("backend", "backend.dotnet")),
    ("Programista C/C++", ("backend", "backend.cpp")),
    ("Backend Developer", ("backend", None)),
    ("JavaScript Developer", ("frontend", "frontend.js")),
    ("Frontend Developer (React)", ("frontend", "frontend.react")),
    ("Fullstack Developer (Node.js + React)", ("fullstack", "fullstack.js")),
    ("React Native Developer", ("mobile", "mobile.react_native")),
    ("Data Engineer (Python)", ("data", "data.engineer")),
    ("Data Engineering Intern", ("data", "data.engineer")),
    ("Analityk danych", ("data", "data.analyst")),
    ("Specjalista ds. raportowania", ("data", "data.analyst")),
    ("BI Developer", ("data", "data.bi")),
    ("Data Scientist", ("ai", "ai.data_science")),
    ("QA Automation Engineer (Python)", ("qa", "qa.automation")),
    ("Tester manualny / QA", ("qa", "qa.manual")),
    ("DevOps Engineer (AWS)", ("devops", "devops.engineer")),
    ("UX/UI Designer", ("design", "design.ux")),
    ("SAP FICO Consultant", ("erp", "erp.sap")),
    ("Automatyk", ("embedded", "embedded.plc")),
    ("Administrator systemów Linux", ("admin", "admin.sysadmin")),
    ("Magazynier", ("warehouse", "warehouse.worker")),
    ("Operator wózka widłowego", ("warehouse", "warehouse.forklift")),
    ("Pracownik produkcji", ("production", "production.worker")),
    ("Księgowa", ("office", "office.finance")),
    ("Przedstawiciel handlowy", ("sales", "sales.representative")),
    ("Konsultant ds. obsługi klienta", ("customer", "customer.service")),
    ("Florysta", ("other", None)),
])
def test_the_title_gives_the_category_and_subcategory(title, expected):
    result = categories.classify(title)

    assert result == expected


def test_a_general_title_takes_the_subcategory_from_the_tags():
    result = categories.classify("Backend Developer", "Python, Django, SQL")

    expected = ("backend", "backend.python")
    assert result == expected


def test_a_word_inside_another_word_does_not_count():
    result = categories.classify("Java Developer")  # "java" is not "javascript"

    expected = ("backend", "backend.java")
    assert result == expected


def test_the_tree_lists_every_category_with_other_last():
    tree = categories.tree()

    result = (tree[0]["key"], tree[-1]["key"], tree[0]["subcategories"][0]["key"])
    expected = ("fullstack", "other", "fullstack.js")
    assert result == expected


def test_keys_in_drops_unknown_keys_and_subcategories_of_a_chosen_category():
    result = categories.keys_in(["backend", "backend.python", "data.bi", "nonsense", "data.bi"])

    expected = ["backend", "data.bi"]
    assert result == expected


@pytest.mark.parametrize("category, subcategory, chosen, expected", [
    ("backend", "backend.python", ["backend"], True),
    ("backend", "backend.python", ["backend.python"], True),
    ("backend", "backend.java", ["backend.python"], False),
    ("other", None, ["other"], True),
    ("other", None, ["backend"], False),
])
def test_matches_a_category_or_a_subcategory(category, subcategory, chosen, expected):
    result = categories.matches(category, subcategory, chosen)

    assert result == expected
