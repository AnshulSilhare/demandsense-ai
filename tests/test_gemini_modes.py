"""
Checks that every AI answer is really from Gemini when it says "gemini", and says
"rule_based" when it is not. Uses the local fake in fake_gemini.py, never the real API.

Run:  pip install pytest httpx  then  python -m pytest tests
"""

import json
import logging
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]

import fake_gemini  # noqa: E402
import main  # noqa: E402

CONTEXT = {"sku_id": "SKU001", "current_stock": 1500}
FAILURES = {  # case -> (key, model, words expected in the log)
    "no key": ("", "gemini-3.6-flash", None),
    "example key": ("your_gemini_api_key_here", "gemini-3.6-flash", None),
    "bad key": ("wrong-test-value", "gemini-3.6-flash", "API key rejected"),
    "retired model": (fake_gemini.TEST_KEY, "gemini-1.5-flash", "check GEMINI_MODEL"),
    "quota": (fake_gemini.TEST_KEY, "quota", "quota or rate limit"),
    "empty reply": (fake_gemini.TEST_KEY, "empty", "UNEXPECTED_TOOL_CALL"),
}


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:
        yield c


@pytest.fixture(scope="module")
def fake_url():
    server = fake_gemini.start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()


@pytest.fixture
def use(monkeypatch, fake_url, client):
    def set_env(key, model="gemini-3.6-flash"):
        monkeypatch.setenv("GOOGLE_GEMINI_BASE_URL", fake_url)
        monkeypatch.setenv("GEMINI_API_KEY", key)
        monkeypatch.setenv("GEMINI_MODEL", model)
        fake_gemini.requests_seen.clear()
        client.post("/api/agent/reset")
    return set_env


def chat(client, query="Should I reorder SKU001?"):
    return client.post("/api/agent/chat", json={"query": query, "session_context": dict(CONTEXT)}).json()


def warroom(client):
    return client.post("/api/agent/warroom", json={"query": "Review SKU001", "session_context": CONTEXT}).json()


def summary(client, stock):
    return client.get(f"/api/forecast?sku=SKU001&stock={stock}&include_llm=true").json()["llm_report"]


def test_chat_uses_gemini_and_its_tools(client, use):
    use(fake_gemini.TEST_KEY)
    r = chat(client)
    assert r["engine"] == "gemini"
    assert r["answer"] == "FAKE GEMINI answer after calling **check_inventory_status**."
    assert r["tools_called"] == ["check_inventory_status"]
    result = json.loads(r["steps"][1]["result"])
    assert result["sku_id"] == "SKU001" and result["reorder_point_units"] > 0
    declared = fake_gemini.requests_seen[0]["body"]["tools"][0]["functionDeclarations"]
    assert {d["name"] for d in declared} == set(main.tools.get_tool_names())


def test_gemini_is_told_what_arima_does_not_do(client, use):
    use(fake_gemini.TEST_KEY)
    chat(client, "What is SARIMAX?")
    assert fake_gemini.requests_seen
    for request in fake_gemini.requests_seen:       # sent with every step, also after a tool call
        told = json.dumps(request["body"]["systemInstruction"])
        assert "SARIMAX in a question means the ARIMA method" in told
        assert "Never say that ARIMA uses seasonality" in told


def test_chat_remembers_only_its_own_session(client, use):
    use(fake_gemini.TEST_KEY)
    chat(client, "First question about SKU001")
    fake_gemini.requests_seen.clear()
    chat(client, "Second question")
    assert "First question" in json.dumps(fake_gemini.requests_seen[0]["body"])
    fake_gemini.requests_seen.clear()
    client.post("/api/agent/chat", json={"query": "Hello", "session_id": "someone-else"})
    assert "First question" not in json.dumps(fake_gemini.requests_seen[0]["body"])


def test_warroom_all_specialists_and_summary_use_gemini(client, use):
    use(fake_gemini.TEST_KEY)
    r = warroom(client)
    assert r["engine"] == r["synthesis_engine"] == "gemini"
    assert len(r["specialist_reports"]) == 3
    for report in r["specialist_reports"]:
        assert report["engine"] == "gemini"
        assert report["analysis"].startswith("FAKE GEMINI") and report["tools_called"]
        assert report["metrics"]  # calculated figures stay on the card
    assert "FAKE GEMINI step one" in r["synthesis"]


def test_summary_writer_uses_gemini(client, use):
    use(fake_gemini.TEST_KEY)
    r = summary(client, 4001)
    assert r["engine"] == "gemini" and r["executive_summary"].startswith("FAKE GEMINI")
    pdf = client.get("/api/export/brief-pdf?sku=SKU001&stock=4001")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


@pytest.mark.parametrize("case", FAILURES)
def test_rule_based_when_gemini_is_not_used(client, use, caplog, case):
    key, model, reason = FAILURES[case]
    use(key, model)
    with caplog.at_level(logging.ERROR):
        c, w, s = chat(client), warroom(client), summary(client, 5000 + list(FAILURES).index(case))
    assert c["engine"] == "rule_based" and "Order " in c["card"]["title"]
    assert w["engine"] == w["synthesis_engine"] == "rule_based"
    assert {r["engine"] for r in w["specialist_reports"]} == {"rule_based"}
    assert "**Order**: " in w["synthesis"]
    assert s["engine"] == "rule_based"
    if reason:
        # chat, 3 specialists and the summary writer each log why, without the key
        assert caplog.text.count("Gemini not used") == 5 and reason in caplog.text
        assert key not in caplog.text
    else:
        assert not fake_gemini.requests_seen


def test_failed_summary_is_not_kept(client, use):
    use(fake_gemini.TEST_KEY, "quota")
    assert summary(client, 4003)["engine"] == "rule_based"
    use(fake_gemini.TEST_KEY)
    assert summary(client, 4003)["engine"] == "gemini"


def test_brief_and_scenarios_are_labelled_rule_based(client, use):
    use(fake_gemini.TEST_KEY)
    assert client.post("/api/agent/brief").json()["engine"] == "rule_based"
    r = client.post("/api/agent/scenarios", json={"sku_id": "SKU001", "current_stock": 1500}).json()
    assert r["engine"] == "rule_based"
